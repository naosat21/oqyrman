import asyncio
import base64
import json
import logging
import os
import threading
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

import requests
from cryptography.hazmat.primitives import serialization
from fastapi import APIRouter, Cookie, HTTPException
from py_vapid import Vapid02
from pywebpush import WebPushException, webpush

import auth
import db
import storage
import mailer
from schemas import PushSubscribe, PushUnsubscribe

log = logging.getLogger("push")

KEY_FILE = Path(os.environ.get("VAPID_KEY_FILE") or storage.DATA_DIR / "vapid.pem")
WORKERS = 4
QUEUE_SIZE = 2000
TIMEOUT = 10
REMINDER_WINDOW = 120
REMINDER_TTL = 4 * 3600
CLUB_TTL = 1800
TASK_TTL = 6 * 3600
TASK_HOURS = (17, 18, 19)
CLUB_COOLDOWN = 30 * 60
TICK = 60
PURGE_EVERY = 3600

TEXTS = {
    "ru": {
        "goal_title": "Ежедневная цель",
        "goal_body": "Сегодня прочитано {done} из {goal} мин. Самое время открыть книгу.",
        "club_title": "Клуб «{club}»",
        "club_body": "{name} читает «{book}». Присоединяйтесь!",
        "task_title": "Новое задание",
        "task_body": "«{club}»: прочитать «{book}».",
        "due_title": "Срок — завтра",
        "due_body": "Осталось дочитать «{book}».",
        "untitled": "Книга без названия",
        "anonymous": "Читатель",
    },
    "kk": {
        "goal_title": "Күндік мақсат",
        "goal_body": "Бүгін оқылғаны: {done} / {goal} мин. Кітап ашатын уақыт келді.",
        "club_title": "«{club}» клубы",
        "club_body": "{name} «{book}» кітабын оқып отыр. Қосылыңыз!",
        "task_title": "Жаңа тапсырма",
        "task_body": "«{club}»: «{book}» кітабын оқу керек.",
        "due_title": "Мерзімі — ертең",
        "due_body": "«{book}» кітабын оқып бітіру керек.",
        "untitled": "Атауы жоқ кітап",
        "anonymous": "Оқырман",
    },
}


def _subject() -> str | None:
    value = os.environ.get("VAPID_SUBJECT", "").strip()
    if value.startswith(("mailto:", "https://")):
        return value
    if mailer.APP_URL and mailer.APP_URL.startswith("https://"):
        return mailer.APP_URL
    return f"mailto:{mailer.SENDER}" if mailer.SENDER else None


def _load_key() -> Vapid02:
    raw = os.environ.get("VAPID_PRIVATE_KEY", "").strip()
    if raw:
        return Vapid02.from_pem(raw.replace("\\n", "\n").encode()) if raw.startswith("-----") else Vapid02.from_string(raw)
    if KEY_FILE.exists():
        return Vapid02.from_file(str(KEY_FILE))
    key = Vapid02()
    key.generate_keys()
    KEY_FILE.parent.mkdir(parents=True, exist_ok=True)
    fd = os.open(KEY_FILE, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "wb") as f:
        f.write(key.private_pem())
    return key


SUBJECT = _subject()
VAPID = _load_key() if SUBJECT else None
PUBLIC_KEY = base64.urlsafe_b64encode(
    VAPID.public_key.public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
).rstrip(b"=").decode() if VAPID else None
ready = VAPID is not None

_local = threading.local()


def _session() -> requests.Session:
    if not hasattr(_local, "session"):
        _local.session = requests.Session()
    return _local.session


def _deliver(sub: dict, payload: dict, ttl: int, topic: str) -> None:
    try:
        webpush(
            {"endpoint": sub["endpoint"], "keys": {"p256dh": sub["p256dh"], "auth": sub["auth"]}},
            json.dumps(payload, ensure_ascii=False, separators=(",", ":")),
            vapid_private_key=VAPID,
            vapid_claims={"sub": SUBJECT},
            ttl=ttl,
            timeout=TIMEOUT,
            headers={"Topic": topic, "Urgency": "normal"},
            requests_session=_session(),
        )
    except WebPushException as exc:
        status = exc.response.status_code if exc.response is not None else 0
        if status in (403, 404, 410):
            db.delete_push(sub["endpoint"])
        else:
            log.warning("push rejected with status %s", status)
    except requests.RequestException:
        log.warning("push service unreachable")


def _iso(dt: datetime) -> str:
    return dt.isoformat(timespec="milliseconds")


def _due_reminders(now: float) -> list[tuple[str, int, int]]:
    due = []
    for user in db.reminder_candidates():
        local = datetime.fromtimestamp(now, timezone.utc) - timedelta(minutes=user["tz_offset"])
        day = local.date().isoformat()
        late = local.hour * 60 + local.minute - user["reminder_minute"]
        if user["reminded_on"] == day or not 0 <= late < REMINDER_WINDOW:
            continue
        midnight = local.replace(hour=0, minute=0, second=0, microsecond=0) + timedelta(minutes=user["tz_offset"])
        done = sum(m for _, m in db.completed_since(user["id"], _iso(midnight)))
        if db.claim_reminder(user["id"], day) and done < user["daily_goal"]:
            due.append((user["id"], done, user["daily_goal"]))
    return due


def _due_tasks(now: float) -> list[dict]:
    """In the evening before the deadline, by the pupil's clock."""
    today = datetime.fromtimestamp(now, timezone.utc).date()
    due = []
    for row in db.due_tasks((today - timedelta(days=1)).isoformat(), (today + timedelta(days=2)).isoformat()):
        local = datetime.fromtimestamp(now, timezone.utc) - timedelta(minutes=row["tz_offset"])
        if local.hour in TASK_HOURS and row["due_on"] == local.date() + timedelta(days=1) and db.claim_task_reminder(row["id"], row["user_id"]):
            due.append(row)
    return due


class Notifier:
    def __init__(self) -> None:
        self.queue: asyncio.Queue | None = None
        self.tasks: list[asyncio.Task] = []
        self.club_sent: dict[tuple[str, str], float] = {}

    async def start(self) -> None:
        if not ready:
            return
        self.queue = asyncio.Queue(QUEUE_SIZE)
        self.tasks = [asyncio.create_task(self._worker()) for _ in range(WORKERS)]
        self.tasks.append(asyncio.create_task(self._scheduler()))

    async def stop(self) -> None:
        for task in self.tasks:
            task.cancel()
        await asyncio.gather(*self.tasks, return_exceptions=True)
        self.tasks = []

    async def _worker(self) -> None:
        while True:
            job = await self.queue.get()
            try:
                await asyncio.to_thread(_deliver, *job)
            except Exception:
                log.exception("push delivery crashed")
            finally:
                self.queue.task_done()

    def _enqueue(self, subs: list[dict], build, ttl: int, topic: str) -> None:
        for sub in subs:
            try:
                self.queue.put_nowait((sub, build(TEXTS.get(sub["lang"], TEXTS["ru"])), ttl, topic))
            except asyncio.QueueFull:
                log.warning("push queue is full")
                return

    async def _scheduler(self) -> None:
        purged = 0.0
        while True:
            try:
                for user_id, done, goal in await asyncio.to_thread(_due_reminders, time.time()):
                    subs = await asyncio.to_thread(db.push_targets, [user_id])
                    self._enqueue(subs, lambda tx, d=done, g=goal: {
                        "title": tx["goal_title"], "body": tx["goal_body"].format(done=d, goal=g), "url": "/#hall", "tag": "goal",
                    }, REMINDER_TTL, "goal")
                for row in await asyncio.to_thread(_due_tasks, time.time()):
                    subs = await asyncio.to_thread(db.push_targets, [row["user_id"]])
                    self._enqueue(subs, lambda tx, r=row: {
                        "title": tx["due_title"], "body": tx["due_body"].format(book=r["title"][:120]), "url": f"/#task={r['id']}", "tag": f"task-{r['id']}",
                    }, TASK_TTL, "task")
                if time.monotonic() - purged >= PURGE_EVERY:
                    purged = time.monotonic()
                    now = datetime.now(timezone.utc)
                    await asyncio.to_thread(db.purge_sessions, _iso(now), _iso(now - auth.SESSION_IDLE))
                    cutoff = time.monotonic() - CLUB_COOLDOWN
                    self.club_sent = {k: v for k, v in self.club_sent.items() if v > cutoff}
            except Exception:
                log.exception("push scheduler failed")
            await asyncio.sleep(TICK - time.time() % TICK)

    def new_task(self, club_id: str, teacher_id: str, book: str) -> None:
        if self.queue is not None:
            asyncio.create_task(self._new_task(club_id, teacher_id, book))

    async def _new_task(self, club_id: str, teacher_id: str, book: str) -> None:
        try:
            club = await asyncio.to_thread(db.club_name, club_id)
            subs = await asyncio.to_thread(db.push_targets, await asyncio.to_thread(db.club_push_audience, club_id, [teacher_id]))
            self._enqueue(subs, lambda tx: {
                "title": tx["task_title"], "body": tx["task_body"].format(club=club, book=book[:120]), "url": f"/#class={club_id}", "tag": f"class-{club_id}",
            }, TASK_TTL, "task")
        except Exception:
            log.exception("class notification failed")

    def club_reading(self, club_id: str, reader_id: str, name: str, book: str, present: set[str]) -> None:
        if self.queue is not None:
            asyncio.create_task(self._club_reading(club_id, reader_id, name, book, list(present | {reader_id})))

    async def _club_reading(self, club_id: str, reader_id: str, name: str, book: str, exclude: list[str]) -> None:
        try:
            club = await asyncio.to_thread(db.club_name, club_id)
            if not club:
                return
            now = time.monotonic()
            audience = [
                u for u in await asyncio.to_thread(db.club_push_audience, club_id, exclude)
                if now - self.club_sent.get((u, club_id), -CLUB_COOLDOWN) >= CLUB_COOLDOWN
            ]
            for u in audience:
                self.club_sent[(u, club_id)] = now
            subs = await asyncio.to_thread(db.push_targets, audience)
            self._enqueue(subs, lambda tx: {
                "title": tx["club_title"].format(club=club),
                "body": tx["club_body"].format(name=name or tx["anonymous"], book=book or tx["untitled"]),
                "url": f"/#club={club_id}",
                "tag": f"club-{club_id}",
            }, CLUB_TTL, "club")
        except Exception:
            log.exception("club notification failed")


notifier = Notifier()
router = APIRouter(prefix="/push")


@router.get("/config")
def config():
    return {"key": PUBLIC_KEY}


@router.post("/subscribe", status_code=204)
def subscribe(data: PushSubscribe, token: str | None = Cookie(None, alias=auth.COOKIE)):
    user_id = auth.current_user_id(token)
    if not ready:
        raise HTTPException(503, "Уведомления пока не настроены")
    db.save_push({
        "endpoint": data.endpoint, "user_id": user_id, "session_hash": auth.token_hash(token),
        "p256dh": data.keys.p256dh, "auth": data.keys.auth, "lang": data.lang, "created_at": _iso(datetime.now(timezone.utc)),
    }, data.tz_offset)


@router.post("/unsubscribe", status_code=204)
def unsubscribe(data: PushUnsubscribe, token: str | None = Cookie(None, alias=auth.COOKIE)):
    db.delete_push(data.endpoint, auth.current_user_id(token))
