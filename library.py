import io
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Form, HTTPException, Response, UploadFile
from PIL import Image, ImageOps

import db
import storage
from auth import current_user_id
from schemas import UUID_PATTERN, BookPatch, Kind, Layout, NoteIn, NotePatch, PathId, ShelfIn

MAX_SIDE = 800
ALLOWED_FORMATS = ("JPEG", "PNG", "WEBP")
Image.MAX_IMAGE_PIXELS = 40_000_000

router = APIRouter()

def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")

def to_api(book: dict) -> dict:
    return {
        **{k: book[k] for k in ("id", "shelf_id", "title", "author", "status", "scale", "facing", "page", "pages", "opened_at", "finished_at", "created_at", "notes_count")},
        "pdf": {"size": book["file"]["size"], "format": book["file"]["format"]} if book["file"] else None,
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
    raw = await upload.read(storage.MAX_UPLOAD_BYTES + 1)
    if len(raw) > storage.MAX_UPLOAD_BYTES:
        raise HTTPException(413, "Файл больше 10 МБ")
    try:
        img = Image.open(io.BytesIO(raw), formats=ALLOWED_FORMATS)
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
    storage.save(record["image_path"], buf.getvalue())
    return record

@router.get("/uploads/{key:path}")
def get_upload(key: str, user_id: str = Depends(current_user_id)):
    data = storage.load(key) if db.image_owned(user_id, key) else None
    if data is None:
        raise HTTPException(404, "Нет такого файла")
    return Response(data, media_type="image/webp", headers={"Cache-Control": "private, max-age=31536000, immutable"})

@router.post("/books", status_code=201)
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
        storage.delete(record["image_path"])
        raise
    if not created:
        storage.delete(record["image_path"])
        raise HTTPException(404, "Полка не найдена")
    return to_api(db.get_book(user_id, book["id"]))

@router.put("/books/{book_id}/images/{kind}")
async def put_book_image(book_id: PathId, kind: Kind, image: UploadFile, user_id: str = Depends(current_user_id)):
    owned_book(user_id, book_id)
    record = await store_upload(image, user_id, book_id, kind)
    try:
        old = db.put_image(record)
    except Exception:
        storage.delete(record["image_path"])
        raise
    if old:
        storage.delete(old["image_path"])
    return to_api(db.get_book(user_id, book_id))

@router.patch("/books/{book_id}")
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

@router.get("/shelves")
def list_shelves(user_id: str = Depends(current_user_id)):
    return db.list_shelves(user_id)

@router.post("/shelves", status_code=201)
def create_shelf(data: ShelfIn, user_id: str = Depends(current_user_id)):
    shelf = db.create_shelf(user_id, str(uuid.uuid4()), data.name, now_iso())
    if not shelf:
        raise HTTPException(409, "Слишком много полок")
    return shelf

@router.put("/shelves/layout", status_code=204)
def put_layout(layout: Layout, user_id: str = Depends(current_user_id)):
    try:
        db.set_layout(user_id, [(s.id, s.books) for s in layout.shelves])
    except db.LayoutMismatch:
        raise HTTPException(409, "Полки изменились, обновите страницу") from None

@router.patch("/shelves/{shelf_id}")
def rename_shelf(shelf_id: PathId, data: ShelfIn, user_id: str = Depends(current_user_id)):
    if not db.rename_shelf(user_id, shelf_id, data.name):
        raise HTTPException(404, "Полка не найдена")
    return next(s for s in db.list_shelves(user_id) if s["id"] == shelf_id)

@router.delete("/shelves/{shelf_id}", status_code=204)
def delete_shelf(shelf_id: PathId, user_id: str = Depends(current_user_id)):
    try:
        found = db.delete_shelf(user_id, shelf_id)
    except db.LastShelf:
        raise HTTPException(409, "Нельзя удалить последнюю полку") from None
    if not found:
        raise HTTPException(404, "Полка не найдена")

@router.get("/books")
def list_books(user_id: str = Depends(current_user_id)):
    return [to_api(b) for b in db.list_books(user_id)]

@router.delete("/books/{book_id}", status_code=204)
def delete_book(book_id: PathId, user_id: str = Depends(current_user_id)):
    book = owned_book(user_id, book_id)
    db.delete_book(user_id, book_id)
    for img in book["images"].values():
        storage.delete(img["image_path"])
    if book["file"]:
        storage.delete(book["file"]["path"])

def note_api(n: dict) -> dict:
    return {k: n[k] for k in ("id", "book_id", "kind", "text", "page", "created_at", "updated_at")}

@router.get("/books/{book_id}/notes")
def list_notes(book_id: PathId, user_id: str = Depends(current_user_id)):
    owned_book(user_id, book_id)
    return [note_api(n) for n in db.list_notes(user_id, book_id)]

@router.post("/books/{book_id}/notes", status_code=201)
def create_note(book_id: PathId, data: NoteIn, user_id: str = Depends(current_user_id)):
    owned_book(user_id, book_id)
    now = now_iso()
    note = db.create_note({"id": data.id or str(uuid.uuid4()), "book_id": book_id, "user_id": user_id, "kind": data.kind,
                           "text": data.text, "page": data.page, "created_at": now, "updated_at": now})
    if not note:
        raise HTTPException(409, "Заметка с таким идентификатором уже существует")
    return note_api(note)

@router.patch("/notes/{note_id}")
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

@router.delete("/notes/{note_id}", status_code=204)
def delete_note(note_id: PathId, user_id: str = Depends(current_user_id)):
    if not db.get_note(user_id, note_id):
        raise HTTPException(404, "Заметка не найдена")
    db.delete_note(user_id, note_id)

@router.get("/notes")
def all_notes(user_id: str = Depends(current_user_id)):
    return [note_api(n) for n in db.list_all_notes(user_id)]
