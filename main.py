import io
import logging
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path

from urllib.parse import urlsplit

from fastapi import Depends, FastAPI, Form, HTTPException, Request, Response, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from PIL import Image, ImageOps

import auth
import clubs
import db
import push
import storage
from auth import current_user_id
from hall import hall, router as hall_router
from schemas import UUID_PATTERN, BookPatch, Kind, Layout, NoteIn, NotePatch, PathId, ShelfIn

MAX_UPLOAD_BYTES = 10 * 1024 * 1024
MAX_MULTIPART_BYTES = MAX_UPLOAD_BYTES + 256 * 1024
MAX_JSON_BYTES = 256 * 1024
UNSAFE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}
PRIVATE_PREFIXES = ("/books", "/shelves", "/notes", "/auth", "/hall", "/clubs", "/push")
log = logging.getLogger("app")
MAX_SIDE = 800
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}
Image.MAX_IMAGE_PIXELS = 40_000_000

db.init_db()

@asynccontextmanager
async def lifespan(_: FastAPI):
    await hall.start()
    await push.notifier.start()
    yield
    await push.notifier.stop()
    await hall.stop()
    db.close_db()

app = FastAPI(title="Oqyrman", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)

GOOGLE = "https://accounts.google.com"
OPENCV = "https://docs.opencv.org https://cdn.jsdelivr.net"
PAGE_CSP = "; ".join([
    "default-src 'self'",
    f"script-src 'self' {GOOGLE}/gsi/client",
    f"style-src 'self' 'unsafe-inline' {GOOGLE}/gsi/style",
    "img-src 'self' blob: data: https://*.googleusercontent.com",
    "media-src 'self' blob:",
    f"connect-src 'self' {GOOGLE}/gsi/",
    f"frame-src {GOOGLE}/gsi/",
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
])
WORKER_CSP = f"default-src 'none'; script-src 'self' {OPENCV} 'unsafe-eval' 'wasm-unsafe-eval'; connect-src {OPENCV}"
SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "same-origin",
    "X-Frame-Options": "DENY",
    "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
    "Permissions-Policy": "camera=(self), microphone=(), geolocation=(), payment=()",
}

FIELD_NAMES = {
    "email": "Email", "password": "Пароль", "name": "Имя", "title": "Название", "author": "Автор",
    "text": "Текст", "page": "Страница", "scale": "Размер", "facing": "Сторона", "kind": "Тип",
    "character": "Персонаж", "ids": "Порядок", "shelves": "Полки", "books": "Книги", "shelf_id": "Полка", "image": "Фото", "type": "Тип", "book_id": "Книга", "note_id": "Заметка", "current": "Текущий пароль", "new": "Новый пароль", "token": "Ссылка", "lang": "Язык", "code": "Приглашение", "endpoint": "Подписка", "p256dh": "Ключ", "keys": "Ключ", "reminder_minute": "Время напоминания", "notify_clubs": "Уведомления клубов", "tz_offset": "Часовой пояс", "id": "Идентификатор", "status": "Статус", "shelf_style": "Оформление полок",
}
ERROR_TEXT = {
    "missing": "обязательное поле",
    "string_too_long": "слишком длинное значение",
    "string_too_short": "слишком короткое значение",
    "string_pattern_mismatch": "неверный формат",
    "literal_error": "недопустимое значение",
    "extra_forbidden": "лишнее поле",
    "greater_than_equal": "слишком маленькое значение",
    "less_than_equal": "слишком большое значение",
    "too_long": "слишком много элементов",
    "multiple_of": "недопустимое значение",
}

class BodyLimit:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] not in UNSAFE_METHODS:
            return await self.app(scope, receive, send)
        headers = dict(scope["headers"])
        multipart = headers.get(b"content-type", b"").startswith(b"multipart/form-data")
        limit = MAX_MULTIPART_BYTES if multipart else MAX_JSON_BYTES
        declared = headers.get(b"content-length")
        if declared is not None and (not declared.isdigit() or int(declared) > limit):
            return await self._reject(send)
        state = {"seen": 0, "started": False, "rejected": False}

        async def limited():
            message = await receive()
            if message["type"] == "http.request":
                state["seen"] += len(message.get("body", b""))
                if state["seen"] > limit:
                    if not state["started"]:
                        state["rejected"] = True
                        await self._reject(send)
                    return {"type": "http.disconnect"}
            return message

        async def guarded(message):
            if state["rejected"]:
                return
            state["started"] = state["started"] or message["type"] == "http.response.start"
            await send(message)

        await self.app(scope, limited, guarded)

    @staticmethod
    async def _reject(send):
        body = '{"detail":"Слишком большой запрос"}'.encode()
        await send({"type": "http.response.start", "status": 413, "headers": [
            (b"content-type", b"application/json; charset=utf-8"), (b"content-length", str(len(body)).encode()),
            (b"connection", b"close"),
        ]})
        await send({"type": "http.response.body", "body": body})

def same_origin(request: Request) -> bool:
    origin = request.headers.get("origin")
    if origin:
        hosts = {request.headers.get("host"), request.headers.get("x-forwarded-host")}
        return urlsplit(origin).netloc in hosts
    return request.headers.get("sec-fetch-site", "same-origin") in ("same-origin", "none")

@app.exception_handler(Exception)
async def unexpected_error(request: Request, exc: Exception):
    log.exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse({"detail": "Ошибка сервера"}, status_code=500)

@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, exc: RequestValidationError):
    errors = []
    for err in exc.errors():
        field = next((str(p) for p in reversed(err["loc"]) if isinstance(p, str) and p not in ("body", "query", "path")), "")
        if err["type"] == "value_error":
            text = str(err.get("ctx", {}).get("error", err["msg"]))
        else:
            text = ERROR_TEXT.get(err["type"], "неверное значение")
        errors.append({"field": field, "message": text})
    first = errors[0] if errors else {"field": "", "message": "неверный запрос"}
    label = FIELD_NAMES.get(first["field"], first["field"])
    detail = f"{label}: {first['message']}" if label else first["message"]
    return JSONResponse({"detail": detail[:1].upper() + detail[1:], "errors": errors}, status_code=422)

@app.middleware("http")
async def security_headers(request: Request, call_next):
    if request.method in UNSAFE_METHODS and not same_origin(request):
        response = JSONResponse({"detail": "Запрос со стороннего сайта отклонён"}, status_code=403)
    else:
        response = await call_next(request)
    for key, value in SECURITY_HEADERS.items():
        response.headers.setdefault(key, value)
    csp = WORKER_CSP if request.url.path == "/cv-worker.js" else PAGE_CSP
    response.headers.setdefault("Content-Security-Policy", csp)
    if request.headers.get("x-forwarded-proto") == "https":
        response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    if request.url.path.startswith(PRIVATE_PREFIXES):
        response.headers.setdefault("Cache-Control", "no-store")
    return response

app.add_middleware(BodyLimit)
app.include_router(auth.router)
app.include_router(hall_router)
app.include_router(clubs.router)
app.include_router(push.router)

def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")

def to_api(book: dict) -> dict:
    return {
        **{k: book[k] for k in ("id", "shelf_id", "title", "author", "status", "scale", "facing", "created_at", "notes_count")},
        "images": {
            kind: {"url": storage.get_image_url(img["image_path"]), "width": img["width"], "height": img["height"]}
            for kind, img in book["images"].items()
        },
    }

def owned_book(user_id: str, book_id: str) -> dict:
    book = db.get_book(user_id, book_id)
    if not book:
        raise HTTPException(404, "Книга не найдена")
    return book

async def store_upload(upload: UploadFile, user_id: str, book_id: PathId, kind: str) -> dict:
    raw = await upload.read(MAX_UPLOAD_BYTES + 1)
    if len(raw) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, "Файл больше 10 МБ")
    try:
        img = Image.open(io.BytesIO(raw))
        if img.format not in ALLOWED_FORMATS:
            raise ValueError
        img = ImageOps.exif_transpose(img)
        img.thumbnail((MAX_SIDE, MAX_SIDE))
        img = img.convert("RGB")
    except Exception:
        raise HTTPException(415, "Нужен файл изображения (JPEG, PNG или WebP)") from None
    buf = io.BytesIO()
    img.save(buf, "WEBP", quality=85)

    image_id = str(uuid.uuid4())
    record = {
        "id": image_id,
        "book_id": book_id,
        "user_id": user_id,
        "kind": kind,
        "image_path": f"books/{user_id}/{image_id}.webp",
        "width": img.width,
        "height": img.height,
        "created_at": now_iso(),
    }
    storage.save_image(record["image_path"], buf.getvalue())
    return record

@app.get("/uploads/{key:path}")
def get_upload(key: str, user_id: str = Depends(current_user_id)):
    data = storage.load_image(key) if db.image_owned(user_id, key) else None
    if data is None:
        raise HTTPException(404, "Нет такого файла")
    return Response(data, media_type="image/webp", headers={"Cache-Control": "private, max-age=31536000, immutable"})

@app.post("/books", status_code=201)
async def create_book(
    image: UploadFile,
    kind: Kind = Form(..., alias="type"),
    shelf_id: str | None = Form(None, pattern=UUID_PATTERN),
    user_id: str = Depends(current_user_id),
):
    book = {"id": str(uuid.uuid4()), "user_id": user_id, "shelf_id": shelf_id, "title": "", "author": "",
            "status": None, "scale": 1.0, "facing": None, "created_at": now_iso()}
    record = await store_upload(image, user_id, book["id"], kind)
    try:
        created = db.create_book(book, record)
    except Exception:
        storage.delete_image(record["image_path"])
        raise
    if not created:
        storage.delete_image(record["image_path"])
        raise HTTPException(404, "Полка не найдена")
    return to_api(db.get_book(user_id, book["id"]))

@app.put("/books/{book_id}/images/{kind}")
async def put_book_image(book_id: PathId, kind: Kind, image: UploadFile, user_id: str = Depends(current_user_id)):
    owned_book(user_id, book_id)
    record = await store_upload(image, user_id, book_id, kind)
    try:
        old = db.put_image(record)
    except Exception:
        storage.delete_image(record["image_path"])
        raise
    if old:
        storage.delete_image(old["image_path"])
    return to_api(db.get_book(user_id, book_id))

@app.patch("/books/{book_id}")
def patch_book(book_id: PathId, patch: BookPatch, user_id: str = Depends(current_user_id)):
    owned_book(user_id, book_id)
    fields = patch.model_dump(exclude_unset=True)
    shelf_id = fields.pop("shelf_id", None)
    if shelf_id is not None and not db.move_book(user_id, book_id, shelf_id):
        raise HTTPException(404, "Полка не найдена")
    for k in ("title", "author"):
        if k in fields:
            fields[k] = fields[k] or ""
    if fields.get("scale") is not None:
        fields["scale"] = round(fields["scale"], 2)
    else:
        fields.pop("scale", None)
    if not fields and shelf_id is None:
        raise HTTPException(422, "Нечего обновлять")
    db.update_book(user_id, book_id, fields)
    return to_api(db.get_book(user_id, book_id))

@app.get("/shelves")
def list_shelves(user_id: str = Depends(current_user_id)):
    return db.list_shelves(user_id)

@app.post("/shelves", status_code=201)
def create_shelf(data: ShelfIn, user_id: str = Depends(current_user_id)):
    shelf = db.create_shelf(user_id, str(uuid.uuid4()), data.name, now_iso())
    if not shelf:
        raise HTTPException(409, "Слишком много полок")
    return shelf

@app.put("/shelves/layout", status_code=204)
def put_layout(layout: Layout, user_id: str = Depends(current_user_id)):
    try:
        db.set_layout(user_id, [(s.id, s.books) for s in layout.shelves])
    except db.LayoutMismatch:
        raise HTTPException(409, "Полки изменились, обновите страницу") from None

@app.patch("/shelves/{shelf_id}")
def rename_shelf(shelf_id: PathId, data: ShelfIn, user_id: str = Depends(current_user_id)):
    if not db.rename_shelf(user_id, shelf_id, data.name):
        raise HTTPException(404, "Полка не найдена")
    return next(s for s in db.list_shelves(user_id) if s["id"] == shelf_id)

@app.delete("/shelves/{shelf_id}", status_code=204)
def delete_shelf(shelf_id: PathId, user_id: str = Depends(current_user_id)):
    try:
        found = db.delete_shelf(user_id, shelf_id)
    except db.LastShelf:
        raise HTTPException(409, "Нельзя удалить последнюю полку") from None
    if not found:
        raise HTTPException(404, "Полка не найдена")

@app.get("/books")
def list_books(user_id: str = Depends(current_user_id)):
    return [to_api(b) for b in db.list_books(user_id)]

@app.delete("/books/{book_id}", status_code=204)
def delete_book(book_id: PathId, user_id: str = Depends(current_user_id)):
    book = owned_book(user_id, book_id)
    db.delete_book(user_id, book_id)
    for img in book["images"].values():
        storage.delete_image(img["image_path"])

def note_api(n: dict) -> dict:
    return {k: n[k] for k in ("id", "book_id", "kind", "text", "page", "created_at", "updated_at")}

@app.get("/books/{book_id}/notes")
def list_notes(book_id: PathId, user_id: str = Depends(current_user_id)):
    owned_book(user_id, book_id)
    return [note_api(n) for n in db.list_notes(user_id, book_id)]

@app.post("/books/{book_id}/notes", status_code=201)
def create_note(book_id: PathId, data: NoteIn, user_id: str = Depends(current_user_id)):
    owned_book(user_id, book_id)
    now = now_iso()
    note = db.create_note({"id": data.id or str(uuid.uuid4()), "book_id": book_id, "user_id": user_id, "kind": data.kind,
                           "text": data.text, "page": data.page, "created_at": now, "updated_at": now})
    if not note:
        raise HTTPException(409, "Заметка с таким идентификатором уже существует")
    return note_api(note)

@app.patch("/notes/{note_id}")
def patch_note(note_id: PathId, patch: NotePatch, user_id: str = Depends(current_user_id)):
    if not db.get_note(user_id, note_id):
        raise HTTPException(404, "Заметка не найдена")
    fields = patch.model_dump(exclude_unset=True)
    for k in ("text", "kind"):
        if k in fields and fields[k] is None:
            raise HTTPException(422, "Поле не может быть пустым")
    if not fields:
        raise HTTPException(422, "Нечего обновлять")
    db.update_note(user_id, note_id, {**fields, "updated_at": now_iso()})
    return note_api(db.get_note(user_id, note_id))

@app.delete("/notes/{note_id}", status_code=204)
def delete_note(note_id: PathId, user_id: str = Depends(current_user_id)):
    if not db.get_note(user_id, note_id):
        raise HTTPException(404, "Заметка не найдена")
    db.delete_note(user_id, note_id)

@app.get("/notes")
def all_notes(user_id: str = Depends(current_user_id)):
    return [note_api(n) for n in db.list_all_notes(user_id)]

app.mount("/", StaticFiles(directory=Path(__file__).parent / "static", html=True), name="static")
