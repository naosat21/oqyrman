"""Results of a month or a year: time, pages, finished books and favourite authors."""
from collections import Counter
from datetime import date, datetime, time, timedelta, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, Query

import db
from auth import current_user_id

router = APIRouter()
TOP = 5


def _period(at: str) -> tuple[date, date]:
    year, month = int(at[:4]), int(at[5:7] or 0)
    if not month:
        return date(year, 1, 1), date(year + 1, 1, 1)
    return date(year, month, 1), date(year + month // 12, month % 12 + 1, 1)


@router.get("/recap")
def recap(
    at: Annotated[str, Query(pattern=r"^20\d\d(-(0[1-9]|1[0-2]))?$")],
    tz: int = Query(0, ge=-840, le=840),
    user_id: str = Depends(current_user_id),
):
    first, last = _period(at)
    shift = timedelta(minutes=tz)
    since, until = ((datetime.combine(d, time(), timezone.utc) + shift).isoformat(timespec="milliseconds") for d in (first, last))
    span = (user_id, since, until)
    with db.connect() as conn:
        sessions = conn.execute(
            "SELECT minutes, finished_at, book_title, book_author FROM reading_sessions "
            "WHERE user_id = %s AND status = 'completed' AND finished_at >= %s AND finished_at < %s", span).fetchall()
        books = conn.execute(
            "SELECT id, title, author FROM books WHERE user_id = %s AND finished_at >= %s AND finished_at < %s ORDER BY finished_at", span).fetchall()
        quotes = conn.execute(
            "SELECT COUNT(*) AS n FROM book_notes WHERE user_id = %s AND kind = 'quote' AND created_at >= %s AND created_at < %s", span).fetchone()["n"]
        days = conn.execute(
            "SELECT day, pages FROM reading_days WHERE user_id = %s AND day >= %s AND day < %s", (user_id, first, last)).fetchall()
    whole_year = len(at) == 4
    size = 12 if whole_year else (last - first).days
    bars, active, authors, titles = [0] * size, set(), Counter(), Counter()
    for s in sessions:
        day = (datetime.fromisoformat(s["finished_at"]) - shift).date()
        bars[day.month - 1 if whole_year else day.day - 1] += s["minutes"]
        active.add(day)
        titles[s["book_title"]] += s["minutes"]
        if s["book_author"]:
            authors[s["book_author"]] += s["minutes"]
    active.update(d["day"] for d in days)
    # A finished book tells about taste too, even when it was read outside the hall.
    for b in books:
        if b["author"]:
            authors[b["author"]] += 0
    return {
        "at": at, "minutes": sum(bars), "sessions": len(sessions), "pages": sum(d["pages"] for d in days),
        "active_days": len(active), "quotes": quotes, "finished": books, "bars": bars,
        "authors": [{"name": n, "minutes": m} for n, m in authors.most_common(TOP)],
        "books": [{"title": n, "minutes": m} for n, m in titles.most_common(TOP)],
    }
