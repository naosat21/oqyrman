"""PDF files of books: private upload and download."""
import logging
import uuid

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
PDF_MAGIC = b"%PDF-"
TOO_BIG = f"PDF больше {storage.MAX_PDF_BYTES // storage.MB} МБ"
QUOTA = "Место для PDF закончилось. Удалите ненужные файлы"
NOT_PDF = "Это не PDF-файл"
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


def _attach(user_id: str, book_id: str, key: str, size: int) -> str | None:
    """Links the stored file to the book and returns the key of the file it replaced."""
    with db.connect() as conn:
        conn.execute("SELECT 1 FROM users WHERE id = %s FOR UPDATE", (user_id,))
        if not conn.execute("SELECT 1 FROM books WHERE id = %s AND user_id = %s", (book_id, user_id)).fetchone():
            raise HTTPException(404, "Книга не найдена")
        if used_bytes(conn, user_id, book_id) + size > storage.PDF_QUOTA_BYTES:
            raise HTTPException(413, QUOTA)
        old = conn.execute("DELETE FROM book_files WHERE book_id = %s RETURNING path", (book_id,)).fetchone()
        conn.execute(
            "INSERT INTO book_files (book_id, user_id, path, size, created_at) VALUES (%s, %s, %s, %s, %s)",
            (book_id, user_id, key, size, now_iso()),
        )
        conn.execute("UPDATE books SET page = NULL, pages = NULL WHERE id = %s", (book_id,))
    return old["path"] if old else None


async def _receive(request: Request, temp) -> int:
    size, head = 0, b""
    with open(temp, "xb") as out:
        async for chunk in request.stream():
            if len(head) < len(PDF_MAGIC):
                head += chunk[:len(PDF_MAGIC)]
                if not head.startswith(PDF_MAGIC[:len(head)]):
                    raise HTTPException(415, NOT_PDF)
            size += len(chunk)
            if size > storage.MAX_PDF_BYTES:
                raise HTTPException(413, TOO_BIG)
            await run_in_threadpool(out.write, chunk)
    if not head.startswith(PDF_MAGIC):
        raise HTTPException(415, NOT_PDF)
    return size


@router.put("/books/{book_id}/file")
async def put_file(book_id: PathId, request: Request, user_id: str = Depends(current_user_id)):
    await run_in_threadpool(owned_book, user_id, book_id)
    if request.headers.get("content-type", "").split(";")[0].strip().lower() != "application/pdf":
        raise HTTPException(415, NOT_PDF)
    retry = uploads.retry_after(user_id)
    if retry:
        raise HTTPException(429, "Слишком много загрузок. Попробуйте позже", headers={"Retry-After": str(retry)})
    if user_id in uploading:
        raise HTTPException(409, "Дождитесь окончания предыдущей загрузки")
    uploads.hit(user_id)
    uploading.add(user_id)
    temp = storage.temp_file(".part")
    key = f"files/{user_id}/{uuid.uuid4()}.pdf"
    try:
        declared = request.headers.get("content-length", "0")
        await run_in_threadpool(_check_quota, user_id, book_id, int(declared) if declared.isdigit() else 0)
        size = await _receive(request, temp)
        await run_in_threadpool(storage.adopt, temp, key)
        try:
            old = await run_in_threadpool(_attach, user_id, book_id, key, size)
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
    return FileResponse(path, media_type="application/pdf", filename="book.pdf", headers=FILE_HEADERS)


@router.delete("/books/{book_id}/file", status_code=204)
def delete_file(book_id: PathId, user_id: str = Depends(current_user_id)):
    owned_book(user_id, book_id)
    with db.connect() as conn:
        old = conn.execute(
            "DELETE FROM book_files WHERE book_id = %s AND user_id = %s RETURNING path", (book_id, user_id)
        ).fetchone()
        conn.execute("UPDATE books SET page = NULL, pages = NULL WHERE id = %s", (book_id,))
    if not old:
        raise HTTPException(404, "Нет такого файла")
    discard(old["path"])
