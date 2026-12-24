"""Export of all personal data and permanent account deletion."""
import csv
import io
import json
import logging
import zipfile
from datetime import datetime, timedelta, timezone
from pathlib import PurePosixPath

from fastapi import APIRouter, Cookie, Depends, HTTPException
from fastapi.responses import FileResponse, Response
from starlette.background import BackgroundTask
from starlette.concurrency import run_in_threadpool

import auth
import db
import storage
from csvsafe import cell
from hall import hall
from ratelimit import RateLimiter
from schemas import AccountDelete

log = logging.getLogger("account")
router = APIRouter(prefix="/account")
exports = RateLimiter(limit=3, window=60 * 60)
exporting: set[str] = set()
FRESH_LOGIN = timedelta(minutes=15)

EXPORT_QUERIES = {
    "shelves": "SELECT id, name, position, created_at FROM shelves WHERE user_id = %s ORDER BY position",
    "books": "SELECT id, shelf_id, title, author, status, page, pages, scale, facing, created_at FROM books "
             "WHERE user_id = %s ORDER BY position, created_at",
    "notes": "SELECT id, book_id, kind, text, page, created_at, updated_at FROM book_notes WHERE user_id = %s ORDER BY created_at",
    "reading_sessions": "SELECT book_id, book_title, book_author, minutes, status, started_at, finished_at "
                        "FROM reading_sessions WHERE user_id = %s ORDER BY started_at",
    "clubs": "SELECT c.name, m.role, m.joined_at FROM club_members m JOIN clubs c ON c.id = m.club_id "
             "WHERE m.user_id = %s ORDER BY m.joined_at",
    "club_reads": "SELECT r.title, r.author, m.joined_at FROM club_read_members m JOIN club_reads r ON r.id = m.read_id "
                  "WHERE m.user_id = %s ORDER BY m.joined_at",
    "club_posts": "SELECT r.title AS book, p.percent, p.text, p.created_at FROM club_read_posts p "
                  "JOIN club_reads r ON r.id = p.read_id WHERE p.user_id = %s ORDER BY p.created_at",
    "class_consents": "SELECT c.name AS class, x.full_name, x.child, x.parent_name, x.rules, x.created_at, x.given_at "
                      "FROM class_consents x JOIN clubs c ON c.id = x.club_id WHERE x.user_id = %s ORDER BY x.created_at",
    "class_answers": "SELECT r.title AS book, q.chapter, q.text AS question, q.options[a.choice + 1] AS choice, a.text, a.correct, a.comment, "
                     "a.created_at FROM class_answers a JOIN class_questions q ON q.id = a.question_id JOIN club_reads r ON r.id = q.read_id "
                     "WHERE a.user_id = %s ORDER BY a.created_at",
    "class_questions": "SELECT c.name AS class, r.title AS book, q.percent, q.chapter, q.text, q.options, q.correct, q.created_at "
                       "FROM class_questions q JOIN club_reads r ON r.id = q.read_id JOIN clubs c ON c.id = r.club_id "
                       "WHERE c.owner_id = %s ORDER BY q.created_at",
    "pages_by_day": "SELECT day::text AS day, pages FROM reading_days WHERE user_id = %s ORDER BY day",
    "room": "SELECT wall, floor, items FROM homes WHERE user_id = %s",
    "rewards": "SELECT item, earned_at FROM user_rewards WHERE user_id = %s ORDER BY earned_at",
    "notification_devices": "SELECT lang, created_at FROM push_subscriptions WHERE user_id = %s ORDER BY created_at",
}
PROFILE = ("id", "email", "name", "picture", "character", "daily_goal", "reminder_minute", "notify_clubs", "tz_offset",
           "shelf_style", "gear", "child", "created_at")


def _quotes_csv(notes: list[dict], books: dict[str, dict]) -> str:
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(["type", "text", "book", "author", "page", "created_at"])
    for n in notes:
        book = books.get(n["book_id"], {})
        writer.writerow(cell(v) for v in (n["kind"], n["text"], book.get("title"), book.get("author"), n["page"], n["created_at"]))
    return "\ufeff" + out.getvalue()


def _build(user_id: str, target) -> None:
    with db.connect() as conn:
        conn.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
        user = conn.execute("SELECT * FROM users WHERE id = %s", (user_id,)).fetchone()
        if not user:
            raise HTTPException(401, "Нужно войти")
        data = {name: conn.execute(sql, (user_id,)).fetchall() for name, sql in EXPORT_QUERIES.items()}
        images = conn.execute("SELECT book_id, kind, image_path AS path FROM book_images WHERE user_id = %s", (user_id,)).fetchall()
        ebooks = conn.execute("SELECT book_id, path FROM book_files WHERE user_id = %s", (user_id,)).fetchall()
    media = [(f"photos/{i['book_id']}/{i['kind']}.webp", i["path"]) for i in images]
    media += [(f"books/{f['book_id']}{PurePosixPath(f['path']).suffix}", f["path"]) for f in ebooks]
    files = [(name, storage.path_of(key)) for name, key in media]
    files = [(name, path) for name, path in files if path.is_file()]
    if not storage.has_room(sum(path.stat().st_size for _, path in files)):
        raise HTTPException(507, "На сервере закончилось место")
    profile = {**{k: user[k] for k in PROFILE}, "google_linked": bool(user["google_sub"])}
    with zipfile.ZipFile(target, "x", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("data.json", json.dumps({"profile": profile, **data}, ensure_ascii=False, indent=2))
        archive.writestr("notes.csv", _quotes_csv(data["notes"], {b["id"]: b for b in data["books"]}))
        for name, path in files:
            try:
                archive.write(path, name, zipfile.ZIP_STORED)
            except FileNotFoundError:
                log.info("file vanished during export: %s", name)


@router.post("/export")
def export(user_id: str = Depends(auth.current_user_id)):
    retry = exports.retry_after(user_id)
    if retry:
        raise auth._too_many(retry)
    if user_id in exporting:
        raise HTTPException(409, "Архив уже готовится")
    exports.hit(user_id)
    exporting.add(user_id)
    target = storage.temp_file(".zip")
    try:
        _build(user_id, target)
    except BaseException:
        target.unlink(missing_ok=True)
        raise
    finally:
        exporting.discard(user_id)
    name = f"oqyrman-{datetime.now(timezone.utc):%Y-%m-%d}.zip"
    return FileResponse(target, media_type="application/zip", filename=name, headers={"Cache-Control": "no-store"},
                        background=BackgroundTask(target.unlink, missing_ok=True))


def _confirm(user: dict, data: AccountDelete, token: str) -> None:
    retry = auth.password_fails.retry_after(user["id"])
    if retry:
        raise auth._too_many(retry)
    if auth.delete_mode(user) == "password":
        if not data.password or not auth.verify_password(data.password, user["password_hash"]):
            auth.password_fails.hit(user["id"])
            raise HTTPException(400, "Пароль указан неверно")
        return
    if data.email != user["email"]:
        auth.password_fails.hit(user["id"])
        raise HTTPException(400, "Email не совпадает")
    with db.connect() as conn:
        row = conn.execute("SELECT created_at FROM sessions WHERE token_hash = %s", (auth.token_hash(token),)).fetchone()
    if not row or datetime.now(timezone.utc) - datetime.fromisoformat(row["created_at"]) > FRESH_LOGIN:
        raise HTTPException(403, "Для удаления выйдите и войдите заново, затем повторите")


def _erase(user_id: str) -> tuple[list[str], list[str]]:
    """Deletes every row of the user and returns the keys of their files and their closed classes. Clubs with other members get a new owner."""
    with db.connect() as conn:
        conn.execute("SELECT 1 FROM users WHERE id = %s FOR UPDATE", (user_id,))
        # A class goes away with its teacher: pupils must not inherit what it knows about children.
        classes = [r["id"] for r in conn.execute("DELETE FROM clubs WHERE owner_id = %s AND kind = 'class' RETURNING id", (user_id,))]
        for club in conn.execute("SELECT id FROM clubs WHERE owner_id = %s FOR UPDATE", (user_id,)).fetchall():
            heir = conn.execute(
                "SELECT user_id FROM club_members WHERE club_id = %s AND user_id <> %s ORDER BY joined_at LIMIT 1",
                (club["id"], user_id),
            ).fetchone()
            if heir:
                conn.execute("UPDATE clubs SET owner_id = %s WHERE id = %s", (heir["user_id"], club["id"]))
                conn.execute("UPDATE club_members SET role = 'owner' WHERE club_id = %s AND user_id = %s", (club["id"], heir["user_id"]))
        keys = [r["path"] for r in conn.execute(
            "SELECT i.image_path AS path FROM book_images i JOIN books b ON b.id = i.book_id WHERE b.user_id = %s "
            "UNION ALL SELECT path FROM book_files WHERE user_id = %s", (user_id, user_id),
        )]
        conn.execute("DELETE FROM books WHERE user_id = %s", (user_id,))
        conn.execute("DELETE FROM users WHERE id = %s", (user_id,))
    return keys, classes


def _remove_files(keys: list[str]) -> None:
    for key in keys:
        try:
            storage.delete(key)
        except OSError:
            log.error("file of a deleted account was not removed: %s", key)


@router.post("/delete", status_code=204)
async def delete_account(data: AccountDelete, token: str | None = Cookie(None, alias=auth.COOKIE)):
    user_id = await run_in_threadpool(auth.current_user_id, token)
    user = await run_in_threadpool(db.get_user, user_id)
    if not user:
        raise HTTPException(401, "Нужно войти")
    await run_in_threadpool(_confirm, user, data, token)
    keys, classes = await run_in_threadpool(_erase, user_id)
    for class_id in classes:
        await hall.revoke(class_id, None)
    await hall.evict(user_id)
    await run_in_threadpool(_remove_files, keys)
    response = Response(status_code=204)
    response.delete_cookie(auth.COOKIE, path="/", httponly=True, samesite="lax")
    return response
