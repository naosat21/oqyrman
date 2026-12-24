"""A personal room: furniture earned by reading, and guests by invitation link."""
import secrets

from fastapi import APIRouter, Depends, HTTPException, Query
from psycopg.types.json import Jsonb
from starlette.concurrency import run_in_threadpool

import db
from auth import current_user_id
from hall import ANONYMOUS, hall
from library import now_iso
from ratelimit import RateLimiter
from rewards import best_streak
from schemas import HomeIn, InviteCode

router = APIRouter(prefix="/home")
visits = RateLimiter(limit=60, window=15 * 60)

# item: (metric, how much is needed, how many copies fit)
ITEMS = {
    "rug": (None, 0, 2), "desk": (None, 0, 1), "chair": (None, 0, 4), "lamp": (None, 0, 2),
    "shelf": (None, 0, 2), "plant": (None, 0, 4), "bed": (None, 0, 1),
    "armchair": ("books", 1, 2), "bookcase": ("books", 3, 3), "globe": ("books", 5, 1), "picture": ("books", 2, 3),
    "telescope": ("books", 10, 1), "piano": ("books", 15, 1), "fireplace": ("books", 25, 1),
    "candles": ("streak", 3, 3), "garland": ("streak", 5, 2), "cat": ("streak", 7, 1), "aquarium": ("streak", 14, 1),
    "dombra": ("streak", 30, 1), "table": ("minutes", 120, 1), "clock": ("minutes", 300, 1), "tent": ("minutes", 1000, 1),
}
STARTER = [
    {"item": "rug", "x": 0, "z": 0.3, "turn": 0}, {"item": "desk", "x": -2.2, "z": -3.05, "turn": 0},
    {"item": "chair", "x": -2.2, "z": -2.35, "turn": 2}, {"item": "shelf", "x": 1.6, "z": -3.2, "turn": 0},
    {"item": "plant", "x": 3.7, "z": -2.9, "turn": 0}, {"item": "lamp", "x": -3.7, "z": -3.1, "turn": 0},
]


def _progress(conn, user_id: str, tz_offset: int) -> dict:
    rows = conn.execute(
        "SELECT finished_at, minutes FROM reading_sessions WHERE user_id = %s AND status = 'completed'", (user_id,)
    ).fetchall()
    books = conn.execute("SELECT COUNT(*) AS n FROM books WHERE user_id = %s AND status = 'read'", (user_id,)).fetchone()["n"]
    return {"books": books, "minutes": sum(r["minutes"] for r in rows), "streak": best_streak([r["finished_at"] for r in rows], tz_offset)}


def _earned(conn, user_id: str, have: dict) -> set[str]:
    """What was earned once stays earned, as with the other rewards."""
    ready = [f"home.{k}" for k, (metric, need, _) in ITEMS.items() if metric and have[metric] >= need]
    now = now_iso()
    with conn.cursor() as cur:
        cur.executemany(
            "INSERT INTO user_rewards (user_id, item, earned_at) VALUES (%s, %s, %s) ON CONFLICT DO NOTHING",
            [(user_id, item, now) for item in ready],
        )
    rows = conn.execute("SELECT item FROM user_rewards WHERE user_id = %s AND item LIKE 'home.%%'", (user_id,))
    return {r["item"].removeprefix("home.") for r in rows} | {k for k, v in ITEMS.items() if not v[0]}


def _load(conn, user_id: str) -> dict:
    conn.execute("INSERT INTO homes (user_id, items) VALUES (%s, %s) ON CONFLICT DO NOTHING", (user_id, Jsonb(STARTER)))
    return conn.execute("SELECT * FROM homes WHERE user_id = %s FOR UPDATE", (user_id,)).fetchone()


@router.get("")
def my_home(tz: int = Query(0, ge=-840, le=840), user_id: str = Depends(current_user_id)):
    with db.connect() as conn:
        home = _load(conn, user_id)
        have = _progress(conn, user_id, tz)
        earned = _earned(conn, user_id, have)
    return {
        "wall": home["wall"], "floor": home["floor"], "items": home["items"], "code": home["code"], "books": have["books"],
        "catalog": [{"id": k, "metric": metric, "need": need, "have": min(need, have[metric]) if metric else 0,
                     "max": copies, "earned": k in earned} for k, (metric, need, copies) in ITEMS.items()],
    }


def _save(user_id: str, data: HomeIn) -> None:
    items = [i.model_dump() for i in data.items]
    kinds = [i["item"] for i in items]
    if any(kinds.count(k) > ITEMS[k][2] for k in set(kinds)):
        raise HTTPException(422, "Столько одинаковых вещей поставить нельзя")
    with db.connect() as conn:
        _load(conn, user_id)
        earned = {r["item"].removeprefix("home.") for r in conn.execute(
            "SELECT item FROM user_rewards WHERE user_id = %s AND item LIKE 'home.%%'", (user_id,))}
        if any(ITEMS[k][0] and k not in earned for k in kinds):
            raise HTTPException(403, "Эта награда ещё не получена")
        conn.execute("UPDATE homes SET wall = %s, floor = %s, items = %s WHERE user_id = %s",
                     (data.wall, data.floor, Jsonb(items), user_id))


@router.put("", status_code=204)
async def save_home(data: HomeIn, user_id: str = Depends(current_user_id)):
    await run_in_threadpool(_save, user_id, data)
    await hall.home_changed(user_id)


def _set_code(user_id: str, code: str | None) -> None:
    with db.connect() as conn:
        _load(conn, user_id)
        conn.execute("UPDATE homes SET code = %s WHERE user_id = %s", (code, user_id))


@router.post("/invite")
async def new_invite(user_id: str = Depends(current_user_id)):
    """A new link replaces the old one, so guests who came by the old link leave."""
    code = secrets.token_urlsafe(12)
    await run_in_threadpool(_set_code, user_id, code)
    await hall.home_changed(user_id, closed=True)
    return {"code": code}


@router.delete("/invite", status_code=204)
async def close_door(user_id: str = Depends(current_user_id)):
    await run_in_threadpool(_set_code, user_id, None)
    await hall.home_changed(user_id, closed=True)


@router.get("/visit/{code}")
def visit(code: InviteCode, user_id: str = Depends(current_user_id)):
    retry = visits.retry_after(user_id)
    if retry:
        raise HTTPException(429, "Слишком много попыток. Попробуйте позже", headers={"Retry-After": str(retry)})
    visits.hit(user_id)
    home = db.home_by_code(code)
    if not home:
        raise HTTPException(404, "Комната закрыта или ссылка устарела")
    with db.connect() as conn:
        books = conn.execute("SELECT COUNT(*) AS n FROM books WHERE user_id = %s AND status = 'read'", (home["user_id"],)).fetchone()["n"]
    return {"name": home["name"] or ANONYMOUS, "character": home["character"], "wall": home["wall"], "floor": home["floor"],
            "items": home["items"], "books": books, "mine": home["user_id"] == user_id}
