"""Electronic books (PDF, EPUB, FB2): private upload and download."""
import logging
import uuid
import zipfile

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import FileResponse
from starlette.concurrency import run_in_threadpool
from starlette.requests import ClientDisconnect

import db
import storage
from auth import current_user_id
from library import now_iso, owned_book, to_api
from ratelimit import RateLimiter
from schemas import PathId

log = logging.getLogger("files")
router = APIRouter()
uploads = RateLimiter(limit=40, window=60 * 60)
uploading: set[str] = set()
FORMATS = {"application/pdf": "pdf", "application/epub+zip": "epub", "application/x-fictionbook+xml": "fb2"}
MAGIC = {"pdf": b"%PDF-", "epub": b"PK\x03\x04", "fb2": b""}
SERVED_AS = {"pdf": "application/pdf", "epub": "application/epub+zip", "fb2": "application/octet-stream"}
MAX_ENTRIES = 5000
MAX_UNPACKED = 120 * storage.MB
TOO_BIG = f"Файл больше {storage.MAX_PDF_BYTES // storage.MB} МБ"
QUOTA = "Место для книг закончилось. Удалите ненужные файлы"
NOT_A_BOOK = "Нужен файл PDF, EPUB или FB2"
FILE_HEADERS = {
    "Cache-Control": "private, no-store",
    "Content-Security-Policy": "default-src 'none'; sandbox",
}


def used_bytes(conn, user_id: str, except_book: str) -> int:
    return int(conn.execute(
        "SELECT COALESCE(SUM(size), 0) AS n FROM book_files WHERE user_id = %s AND book_id <> %s", (user_id, except_book)
    ).fetchone()["n"])


def _check_quota(user_id: str, book_id: str, size: int) -> None:
    with db.connect() as conn:
        used = used_bytes(conn, user_id, book_id)
    if used + size > storage.PDF_QUOTA_BYTES:
        raise HTTPException(413, QUOTA)
    if not storage.has_room(size):
        raise HTTPException(507, "На сервере закончилось место")


def _attach(user_id: str, book_id: str, key: str, size: int, kind: str) -> str | None:
    """Links the stored file to the book and returns the key of the file it replaced."""
    with db.connect() as conn:
        conn.execute("SELECT 1 FROM users WHERE id = %s FOR UPDATE", (user_id,))
        if not conn.execute("SELECT 1 FROM books WHERE id = %s AND user_id = %s", (book_id, user_id)).fetchone():
            raise HTTPException(404, "Книга не найдена")
        if used_bytes(conn, user_id, book_id) + size > storage.PDF_QUOTA_BYTES:
            raise HTTPException(413, QUOTA)
        old = conn.execute("DELETE FROM book_files WHERE book_id = %s RETURNING path", (book_id,)).fetchone()
        conn.execute(
            "INSERT INTO book_files (book_id, user_id, path, size, format, created_at) VALUES (%s, %s, %s, %s, %s, %s)",
            (book_id, user_id, key, size, kind, now_iso()),
        )
        conn.execute("UPDATE books SET page = NULL, pages = NULL, top_page = NULL WHERE id = %s", (book_id,))
    return old["path"] if old else None


async def _receive(request: Request, temp, magic: bytes) -> int:
    size, head = 0, b""
    with open(temp, "xb") as out:
        async for chunk in request.stream():
            if len(head) < len(magic):
                head += chunk[:len(magic)]
                if not head.startswith(magic[:len(head)]):
                    raise HTTPException(415, NOT_A_BOOK)
            size += len(chunk)
            if size > storage.MAX_PDF_BYTES:
                raise HTTPException(413, TOO_BIG)
            await run_in_threadpool(out.write, chunk)
    if not size or not head.startswith(magic):
        raise HTTPException(415, NOT_A_BOOK)
    return size


def _check_content(path, kind: str) -> None:
    """Looks at the structure only: nothing is unpacked or parsed on the server."""
    if kind == "epub":
        try:
            with zipfile.ZipFile(path) as archive:
                entries = archive.infolist()
        except (zipfile.BadZipFile, ValueError, NotImplementedError, OSError, UnicodeDecodeError):
            raise HTTPException(415, NOT_A_BOOK) from None
        if len(entries) > MAX_ENTRIES or sum(e.file_size for e in entries) > MAX_UNPACKED:
            raise HTTPException(413, "Книга слишком велика после распаковки")
        if not any(e.filename == "META-INF/container.xml" for e in entries):
            raise HTTPException(415, NOT_A_BOOK)
    if kind == "fb2":
        with open(path, "rb") as f:
            head = f.read(8192).removeprefix(b"\xef\xbb\xbf").lstrip()
        if not head.startswith((b"<?xml", b"<FictionBook")) or b"<FictionBook" not in head:
            raise HTTPException(415, NOT_A_BOOK)


@router.put("/books/{book_id}/file")
async def put_file(book_id: PathId, request: Request, user_id: str = Depends(current_user_id)):
    await run_in_threadpool(owned_book, user_id, book_id)
    kind = FORMATS.get(request.headers.get("content-type", "").split(";")[0].strip().lower())
    if not kind:
        raise HTTPException(415, NOT_A_BOOK)
    retry = uploads.retry_after(user_id)
    if retry:
        raise HTTPException(429, "Слишком много загрузок. Попробуйте позже", headers={"Retry-After": str(retry)})
    if user_id in uploading:
        raise HTTPException(409, "Дождитесь окончания предыдущей загрузки")
    uploads.hit(user_id)
    uploading.add(user_id)
    temp = storage.temp_file(".part")
    key = f"files/{user_id}/{uuid.uuid4()}.{kind}"
    try:
        declared = request.headers.get("content-length", "0")
        await run_in_threadpool(_check_quota, user_id, book_id, int(declared) if declared.isdigit() else 0)
        size = await _receive(request, temp, MAGIC[kind])
        await run_in_threadpool(_check_content, temp, kind)
        await run_in_threadpool(storage.adopt, temp, key)
        try:
            old = await run_in_threadpool(_attach, user_id, book_id, key, size, kind)
        except Exception:
            await run_in_threadpool(storage.delete, key)
            raise
    except ClientDisconnect:
        raise HTTPException(400, "Загрузка прервана") from None
    finally:
        uploading.discard(user_id)
        temp.unlink(missing_ok=True)
    if old:
        await run_in_threadpool(discard, old)
    return to_api(await run_in_threadpool(db.get_book, user_id, book_id))


def discard(key: str) -> None:
    """The database no longer points at the file, so a failure here must not fail the request."""
    try:
        storage.delete(key)
    except OSError:
        log.warning("could not remove stored file %s", key)


@router.get("/books/{book_id}/file")
def get_file(book_id: PathId, user_id: str = Depends(current_user_id)):
    book = owned_book(user_id, book_id)
    path = storage.path_of(book["file"]["path"]) if book["file"] else None
    if path is None or not path.is_file():
        raise HTTPException(404, "Нет такого файла")
    kind = book["file"]["format"]
    return FileResponse(path, media_type=SERVED_AS[kind], filename=f"book.{kind}", headers=FILE_HEADERS)


@router.delete("/books/{book_id}/file", status_code=204)
def delete_file(book_id: PathId, user_id: str = Depends(current_user_id)):
    owned_book(user_id, book_id)
    with db.connect() as conn:
        old = conn.execute(
            "DELETE FROM book_files WHERE book_id = %s AND user_id = %s RETURNING path", (book_id, user_id)
        ).fetchone()
        conn.execute("UPDATE books SET page = NULL, pages = NULL, top_page = NULL WHERE id = %s", (book_id,))
    if not old:
        raise HTTPException(404, "Нет такого файла")
    discard(old["path"])
