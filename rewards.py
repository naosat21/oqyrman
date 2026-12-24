"""Rewards for streaks and finished books. An earned item stays earned."""
import time
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from starlette.concurrency import run_in_threadpool

import db
from auth import current_user_id
from hall import hall, reading_streak
from library import now_iso
from schemas import GearIn

router = APIRouter(prefix="/rewards")

ITEMS = {
    "pin": ("chest", "books", 1),
    "takiya": ("head", "streak", 3),
    "medal": ("chest", "streak", 7),
    "cap": ("head", "books", 5),
    "lantern": ("side", "streak", 14),
    "backpack": ("back", "books", 10),
    "crown": ("head", "streak", 30),
    "wings": ("back", "books", 25),
}


def best_streak(finished: list[str], tz_offset: int) -> int:
    shift = timedelta(minutes=tz_offset)
    days = {(datetime.fromisoformat(f) - shift).date() for f in finished}
    best = 0
    for day in days:
        if day - timedelta(days=1) in days:
            continue
        run = 1
        while day + timedelta(days=run) in days:
            run += 1
        best = max(best, run)
    return best


def state(user_id: str, tz_offset: int) -> dict:
    finished = db.completed_times(user_id, None)
    now = now_iso()
    with db.connect() as conn:
        books = conn.execute(
            "SELECT COUNT(*) AS n FROM books WHERE user_id = %s AND status = 'read'", (user_id,)
        ).fetchone()["n"]
        have = {"streak": best_streak(finished, tz_offset), "books": books}
        fresh = {
            item for item, (_, metric, need) in ITEMS.items()
            if have[metric] >= need and conn.execute(
                "INSERT INTO user_rewards (user_id, item, earned_at) VALUES (%s, %s, %s) ON CONFLICT DO NOTHING RETURNING item",
                (user_id, item, now),
            ).fetchone()
        }
        earned = {r["item"] for r in conn.execute("SELECT item FROM user_rewards WHERE user_id = %s", (user_id,))}
        gear = conn.execute("SELECT gear FROM users WHERE id = %s", (user_id,)).fetchone()["gear"]
    return {
        "streak": reading_streak(finished, tz_offset, time.time()),
        "best_streak": have["streak"],
        "books": books,
        "gear": gear,
        "items": [
            {"id": item, "slot": slot, "metric": metric, "need": need, "have": min(need, have[metric]),
             "earned": item in earned, "fresh": item in fresh}
            for item, (slot, metric, need) in ITEMS.items()
        ],
    }


@router.get("")
def get_rewards(tz: int = Query(0, ge=-840, le=840), user_id: str = Depends(current_user_id)):
    return state(user_id, tz)


def _set_gear(user_id: str, items: list[str]) -> None:
    if len({ITEMS[i][0] for i in items}) != len(items):
        raise HTTPException(422, "Можно надеть только одну вещь каждого вида")
    with db.connect() as conn:
        earned = {r["item"] for r in conn.execute("SELECT item FROM user_rewards WHERE user_id = %s", (user_id,))}
        if not earned.issuperset(items):
            raise HTTPException(403, "Эта награда ещё не получена")
        conn.execute("UPDATE users SET gear = %s WHERE id = %s", (items, user_id))


@router.put("/gear")
async def set_gear(data: GearIn, user_id: str = Depends(current_user_id)):
    await run_in_threadpool(_set_gear, user_id, data.items)
    await hall.regear(user_id, data.items)
    return {"gear": data.items}
