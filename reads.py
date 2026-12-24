"""Reading a book together in a club: everyone's progress and a discussion without spoilers.

Members keep their own copies, so progress is a share of the book. The text of a message written further
in the book than the viewer has read is never sent to them. In a class nobody but the teacher sees the progress
of others, so books of a class live in classroom.py.
"""
import uuid

from fastapi import APIRouter, Depends, HTTPException
from starlette.concurrency import run_in_threadpool

import db
from auth import current_user_id
from hall import ANONYMOUS, hall
from library import now_iso
from ratelimit import RateLimiter
from schemas import PathId, PostIn, ReadIn, ReadMine

router = APIRouter()
posting = RateLimiter(limit=40, window=10 * 60)
MAX_READS = 10
MAX_POSTS = 300


def _member(conn, club_id: str, user_id: str) -> str:
    row = conn.execute("SELECT m.role FROM club_members m JOIN clubs c ON c.id = m.club_id AND c.kind = 'club' "
                       "WHERE m.club_id = %s AND m.user_id = %s", (club_id, user_id)).fetchone()
    if not row:
        raise HTTPException(404, "Клуб не найден")
    return row["role"]


def _read(conn, read_id: str, user_id: str) -> dict:
    row = conn.execute(
        "SELECT r.*, c.name AS club, m.role FROM club_reads r JOIN clubs c ON c.id = r.club_id AND c.kind = 'club' "
        "JOIN club_members m ON m.club_id = r.club_id AND m.user_id = %s WHERE r.id = %s",
        (user_id, read_id),
    ).fetchone()
    if not row:
        raise HTTPException(404, "Совместное чтение не найдено")
    return row


def _readers(conn, read_ids: list[str]) -> list[dict]:
    return conn.execute(
        f"SELECT m.read_id, m.user_id AS id, u.name, u.character, m.book_id, b.page, b.pages, {db.PROGRESS} AS percent "
        "FROM club_read_members m JOIN users u ON u.id = m.user_id JOIN club_reads r ON r.id = m.read_id "
        "JOIN club_members c ON c.club_id = r.club_id AND c.user_id = m.user_id "
        "LEFT JOIN books b ON b.id = m.book_id WHERE m.read_id = ANY(%s) ORDER BY percent DESC, m.joined_at",
        (read_ids,),
    ).fetchall()


def _reader_api(r: dict, user_id: str) -> dict:
    mine = r["id"] == user_id
    return {"id": r["id"], "name": r["name"] or ANONYMOUS, "character": r["character"], "percent": round(float(r["percent"]), 1),
            "page": r["page"], "pages": r["pages"], "mine": mine, **({"book_id": r["book_id"]} if mine else {})}


def _link_book(conn, user_id: str, book_id: str | None) -> None:
    if book_id and not conn.execute("SELECT 1 FROM books WHERE id = %s AND user_id = %s", (book_id, user_id)).fetchone():
        raise HTTPException(404, "Книга не найдена")


def _detail(conn, read_id: str, user_id: str) -> dict:
    read = _read(conn, read_id, user_id)
    readers = [_reader_api(r, user_id) for r in _readers(conn, [read_id])]
    reached = next((r["percent"] for r in readers if r["mine"]), -1)
    posts = conn.execute(
        "SELECT * FROM (SELECT p.id, p.user_id, p.percent, p.text, p.created_at, u.name, u.character FROM club_read_posts p "
        "JOIN users u ON u.id = p.user_id WHERE p.read_id = %s ORDER BY p.created_at DESC LIMIT %s) t ORDER BY percent, created_at",
        (read_id, MAX_POSTS),
    ).fetchall()
    owner = read["role"] == "owner"
    return {
        "id": read["id"], "club_id": read["club_id"], "club": read["club"], "title": read["title"], "author": read["author"],
        "can_delete": owner or read["created_by"] == user_id, "readers": readers,
        "posts": [_post_api(p, user_id, reached, owner) for p in posts],
    }


def _post_api(p: dict, user_id: str, reached: float, owner: bool) -> dict:
    mine = p["user_id"] == user_id
    hidden = not mine and p["percent"] > reached
    return {"id": p["id"], "name": p["name"] or ANONYMOUS, "character": p["character"], "percent": round(p["percent"], 1),
            "created_at": p["created_at"], "mine": mine, "can_delete": mine or owner, "hidden": hidden,
            "text": None if hidden else p["text"]}


@router.get("/clubs/reads")
def my_reads(user_id: str = Depends(current_user_id)):
    with db.connect() as conn:
        reads = conn.execute(
            "SELECT r.id, r.club_id, c.name AS club, r.title, r.author FROM club_reads r JOIN clubs c ON c.id = r.club_id AND c.kind = 'club' "
            "JOIN club_members m ON m.club_id = r.club_id AND m.user_id = %s ORDER BY r.created_at DESC", (user_id,),
        ).fetchall()
        readers = _readers(conn, [r["id"] for r in reads])
    return [{**r, "readers": [_reader_api(x, user_id) for x in readers if x["read_id"] == r["id"]]} for r in reads]


@router.post("/clubs/{club_id}/reads", status_code=201)
def create_read(club_id: PathId, data: ReadIn, user_id: str = Depends(current_user_id)):
    read_id, now = str(uuid.uuid4()), now_iso()
    with db.connect() as conn:
        _member(conn, club_id, user_id)
        conn.execute("SELECT 1 FROM clubs WHERE id = %s FOR UPDATE", (club_id,))
        if conn.execute("SELECT COUNT(*) AS n FROM club_reads WHERE club_id = %s", (club_id,)).fetchone()["n"] >= MAX_READS:
            raise HTTPException(409, "В клубе уже 10 общих книг. Удалите прочитанную")
        _link_book(conn, user_id, data.book_id)
        conn.execute(
            "INSERT INTO club_reads (id, club_id, title, author, created_by, created_at) VALUES (%s, %s, %s, %s, %s, %s)",
            (read_id, club_id, data.title, data.author, user_id, now),
        )
        conn.execute("INSERT INTO club_read_members (read_id, user_id, book_id, joined_at) VALUES (%s, %s, %s, %s)",
                     (read_id, user_id, data.book_id, now))
        return _detail(conn, read_id, user_id)


@router.get("/clubs/reads/{read_id}")
def get_read(read_id: PathId, user_id: str = Depends(current_user_id)):
    with db.connect() as conn:
        return _detail(conn, read_id, user_id)


@router.put("/clubs/reads/{read_id}/me")
def join_read(read_id: PathId, data: ReadMine, user_id: str = Depends(current_user_id)):
    fields = data.model_dump(exclude_unset=True)
    if fields.get("percent", 0) is None:
        raise HTTPException(422, "Поле не может быть пустым")
    with db.connect() as conn:
        _read(conn, read_id, user_id)
        _link_book(conn, user_id, data.book_id)
        conn.execute("INSERT INTO club_read_members (read_id, user_id, joined_at) VALUES (%s, %s, %s) ON CONFLICT DO NOTHING",
                     (read_id, user_id, now_iso()))
        if fields:
            conn.execute(f"UPDATE club_read_members SET {', '.join(f'{k} = %s' for k in fields)} WHERE read_id = %s AND user_id = %s",
                         [*fields.values(), read_id, user_id])
        return _detail(conn, read_id, user_id)


@router.delete("/clubs/reads/{read_id}/me", status_code=204)
def leave_read(read_id: PathId, user_id: str = Depends(current_user_id)):
    with db.connect() as conn:
        _read(conn, read_id, user_id)
        conn.execute("DELETE FROM club_read_members WHERE read_id = %s AND user_id = %s", (read_id, user_id))


@router.delete("/clubs/reads/{read_id}", status_code=204)
def delete_read(read_id: PathId, user_id: str = Depends(current_user_id)):
    with db.connect() as conn:
        read = _read(conn, read_id, user_id)
        if read["role"] != "owner" and read["created_by"] != user_id:
            raise HTTPException(403, "Это может сделать только владелец клуба")
        conn.execute("DELETE FROM club_reads WHERE id = %s", (read_id,))


def _add_post(read_id: str, text: str, user_id: str) -> tuple[dict, list[str]]:
    with db.connect() as conn:
        _read(conn, read_id, user_id)
        readers = _readers(conn, [read_id])
        mine = next((r for r in readers if r["id"] == user_id), None)
        if not mine:
            raise HTTPException(409, "Сначала присоединитесь к чтению")
        conn.execute("INSERT INTO club_read_posts (id, read_id, user_id, percent, text, created_at) VALUES (%s, %s, %s, %s, %s, %s)",
                     (str(uuid.uuid4()), read_id, user_id, round(float(mine["percent"]), 1), text, now_iso()))
        return _detail(conn, read_id, user_id), [r["id"] for r in readers if r["id"] != user_id]


@router.post("/clubs/reads/{read_id}/posts", status_code=201)
async def add_post(read_id: PathId, data: PostIn, user_id: str = Depends(current_user_id)):
    retry = posting.retry_after(user_id)
    if retry:
        raise HTTPException(429, "Слишком много сообщений. Попробуйте позже", headers={"Retry-After": str(retry)})
    posting.hit(user_id)
    detail, others = await run_in_threadpool(_add_post, read_id, data.text, user_id)
    await hall.notify(others, {"type": "club_post", "read": read_id, "title": detail["title"]})
    return detail


@router.delete("/clubs/reads/{read_id}/posts/{post_id}", status_code=204)
def delete_post(read_id: PathId, post_id: PathId, user_id: str = Depends(current_user_id)):
    with db.connect() as conn:
        read = _read(conn, read_id, user_id)
        gone = conn.execute("DELETE FROM club_read_posts WHERE id = %s AND read_id = %s AND (user_id = %s OR %s)",
                            (post_id, read_id, user_id, read["role"] == "owner")).rowcount
        if not gone:
            raise HTTPException(404, "Сообщение не найдено")
