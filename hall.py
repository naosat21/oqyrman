import asyncio
import heapq
import json
import logging
import time
import uuid
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, Query, WebSocket
from pydantic import ValidationError

import auth
import db
from schemas import DURATIONS, AckMessage, HallMessage, LeaveMessage, ReactMessage, SitMessage, StickerMessage, StopMessage, ViewMessage, WalkMessage

SEATS = 12
MAX_MESSAGE = 2048
MAX_CONNECTIONS = 5
RATE_CAPACITY = 20
RATE_PER_SECOND = 2.0
QUEUE_SIZE = 64
REACT_INTERVAL = 1.5
STICKER_INTERVAL = 2.0
WALK_CAPACITY = 24
WALK_PER_SECOND = 12.0
WALK_INTERVAL = 0.08
VERIFY_INTERVAL = 10.0
PAUSE_LIMIT = 600.0
WEEK_DAYS = 7
UNTITLED = "Книга без названия"
ANONYMOUS = "Читатель"

CLOSE_NORMAL = 1000
CLOSE_POLICY = 1008
CLOSE_TOO_BIG = 1009
CLOSE_TRY_LATER = 1013
CLOSE_UNAUTHORIZED = 4401
CLOSE_FORBIDDEN = 4403
CLOSE_LIMIT = 4429

router = APIRouter()
log = logging.getLogger("hall")

def iso(ts: float) -> str:
    return datetime.fromtimestamp(ts, timezone.utc).isoformat(timespec="milliseconds")

def epoch(value: str) -> float:
    return datetime.fromisoformat(value).timestamp()

def ms(ts: float) -> int:
    return int(ts * 1000)

def encode(payload: dict) -> str:
    return json.dumps(payload, ensure_ascii=False, separators=(",", ":"))

def reading_streak(finished: list[str], tz_offset: int, now: float) -> int:
    shift = timedelta(minutes=tz_offset)
    days = {(datetime.fromisoformat(f) - shift).date() for f in finished}
    day = (datetime.fromtimestamp(now, timezone.utc) - shift).date()
    if day not in days:
        day -= timedelta(days=1)
    streak = 0
    while day in days:
        streak += 1
        day -= timedelta(days=1)
    return streak

@dataclass(eq=False, slots=True)
class Reader:
    session_id: str
    user_id: str
    name: str
    character: str
    book_id: str | None
    book_title: str
    book_author: str
    minutes: int
    started_at: float
    ends_at: float
    tz_offset: int
    room: int = 0
    seat: int = 0
    strolling: bool = False
    paused_at: float | None = None
    supporters: set[str] = field(default_factory=set)

    @property
    def cheers(self) -> int:
        return len(self.supporters)

    def deadline(self, now: float) -> float:
        if self.paused_at is None:
            return self.ends_at
        return self.ends_at + min(now - self.paused_at, PAUSE_LIMIT)

    def public(self, online: bool) -> dict:
        return {
            "id": self.session_id,
            "name": self.name,
            "character": self.character,
            "book": self.book_title,
            "author": self.book_author,
            "minutes": self.minutes,
            "started_at": ms(self.started_at),
            "ends_at": ms(self.ends_at),
            "room": self.room,
            "seat": self.seat,
            "online": online,
            "cheers": self.cheers,
            "strolling": self.strolling,
            "paused_at": ms(self.paused_at) if self.paused_at is not None else None,
        }

    def private(self) -> dict:
        return {**self.public(True), "book_id": self.book_id}

@dataclass(eq=False, slots=True)
class Stroller:
    id: str
    user_id: str
    name: str
    character: str
    room: int
    x: float
    z: float
    yaw: float
    reader: str | None = None
    owner: "Client | None" = None
    sent: float = 0.0

    def public(self) -> dict:
        return {
            "id": self.id,
            "reader": self.reader,
            "name": self.name,
            "character": self.character,
            "x": round(self.x, 2),
            "z": round(self.z, 2),
            "yaw": round(self.yaw, 3),
        }

class Client:
    __slots__ = ("ws", "user_id", "token_hash", "tz_offset", "room", "queue", "tokens", "stamp", "walk_tokens", "walk_stamp", "verified", "writer", "closed")

    def __init__(self, ws: WebSocket, user_id: str, token_hash: str, tz_offset: int):
        self.ws = ws
        self.user_id = user_id
        self.token_hash = token_hash
        self.tz_offset = tz_offset
        self.room = 0
        self.queue: asyncio.Queue[str | None] = asyncio.Queue(QUEUE_SIZE)
        self.tokens = float(RATE_CAPACITY)
        self.stamp = time.monotonic()
        self.walk_tokens = float(WALK_CAPACITY)
        self.walk_stamp = self.stamp
        self.verified = self.stamp
        self.closed = False
        self.writer = asyncio.create_task(self._write())

    async def _write(self) -> None:
        try:
            while (message := await self.queue.get()) is not None:
                await self.ws.send_text(message)
        except Exception:
            await self.close(CLOSE_TRY_LATER)

    def send(self, message: str) -> bool:
        if self.closed:
            return False
        try:
            self.queue.put_nowait(message)
            return True
        except asyncio.QueueFull:
            return False

    def allow(self) -> bool:
        now = time.monotonic()
        self.tokens = min(RATE_CAPACITY, self.tokens + (now - self.stamp) * RATE_PER_SECOND)
        self.stamp = now
        if self.tokens < 1:
            return False
        self.tokens -= 1
        return True

    def allow_walk(self) -> bool:
        now = time.monotonic()
        self.walk_tokens = min(WALK_CAPACITY, self.walk_tokens + (now - self.walk_stamp) * WALK_PER_SECOND)
        self.walk_stamp = now
        if self.walk_tokens < 1:
            return False
        self.walk_tokens -= 1
        return True

    def needs_check(self) -> bool:
        return time.monotonic() - self.verified >= VERIFY_INTERVAL

    async def close(self, code: int = CLOSE_NORMAL) -> None:
        if self.closed:
            return
        self.closed = True
        try:
            await self.ws.close(code)
        except Exception:
            pass

    async def shutdown(self) -> None:
        self.closed = True
        if not self.queue.full():
            self.queue.put_nowait(None)
        try:
            await asyncio.wait_for(self.writer, timeout=2)
        except (asyncio.TimeoutError, asyncio.CancelledError, Exception):
            self.writer.cancel()

class Hall:
    def __init__(self) -> None:
        self.lock = asyncio.Lock()
        self.rooms: list[list[Reader | None]] = [[None] * SEATS]
        self.sessions: dict[str, Reader] = {}
        self.by_user: dict[str, Reader] = {}
        self.viewers: dict[int, set[Client]] = defaultdict(set)
        self.user_clients: dict[str, set[Client]] = defaultdict(set)
        self.deadlines: list[tuple[float, str]] = []
        self.reacted: dict[str, float] = {}
        self.strollers: dict[str, Stroller] = {}
        self.stickered: dict[str, float] = {}
        self.wake = asyncio.Event()
        self.timer: asyncio.Task | None = None

    async def start(self) -> None:
        now = time.time()
        for row in db.active_readings():
            ends_at = epoch(row["ends_at"])
            if ends_at <= now:
                db.end_reading(row["id"], "completed", row["ends_at"])
                continue
            reader = Reader(
                session_id=row["id"],
                user_id=row["user_id"],
                name=row["user_name"] or ANONYMOUS,
                character=row["user_character"],
                book_id=row["book_id"],
                book_title=row["book_title"],
                book_author=row["book_author"],
                minutes=row["minutes"],
                started_at=epoch(row["started_at"]),
                ends_at=ends_at,
                tz_offset=row["tz_offset"],
            )
            self._seat(reader)
        self.timer = asyncio.create_task(self._run_timer())

    async def stop(self) -> None:
        if self.timer:
            self.timer.cancel()
        clients = [c for group in self.user_clients.values() for c in group]
        for client in clients:
            await client.close(CLOSE_TRY_LATER)

    def _online(self, user_id: str) -> bool:
        return bool(self.user_clients.get(user_id))

    def _occupancy(self) -> list[int]:
        return [sum(seat is not None for seat in room) for room in self.rooms]

    def _push(self, client: Client, message: str) -> None:
        if not client.send(message):
            asyncio.create_task(client.close(CLOSE_TRY_LATER))

    def _to_room(self, room: int, payload: dict) -> None:
        message = encode(payload)
        for client in tuple(self.viewers.get(room, ())):
            self._push(client, message)

    def _to_others(self, room: int, sender: Client | None, payload: dict) -> None:
        message = encode(payload)
        for client in tuple(self.viewers.get(room, ())):
            if client is not sender:
                self._push(client, message)

    def _to_user(self, user_id: str, payload: dict) -> None:
        message = encode(payload)
        for client in tuple(self.user_clients.get(user_id, ())):
            self._push(client, message)

    def _to_all(self, payload: dict) -> None:
        message = encode(payload)
        for group in tuple(self.user_clients.values()):
            for client in tuple(group):
                self._push(client, message)

    def _snapshot(self, client: Client) -> None:
        readers = [
            {**r.public(self._online(r.user_id)), "mine": r.user_id == client.user_id, "supported": client.user_id in r.supporters}
            for r in self.rooms[client.room] if r
        ]
        self._push(client, encode({
            "type": "room",
            "room": client.room,
            "rooms": self._occupancy(),
            "seats": SEATS,
            "readers": readers,
            "walkers": [w.public() for w in self.strollers.values() if w.room == client.room and w.owner is not client],
            "now": ms(time.time()),
        }))

    def _view(self, client: Client, room: int) -> None:
        stroller = self.strollers.get(client.user_id)
        if stroller and stroller.owner is client and stroller.room != room:
            self._unstroll(stroller)
        self.viewers[client.room].discard(client)
        client.room = room
        self.viewers[room].add(client)
        self._snapshot(client)

    def _seat(self, reader: Reader) -> None:
        for r, room in enumerate(self.rooms):
            for s, occupant in enumerate(room):
                if occupant is None:
                    reader.room, reader.seat = r, s
                    room[s] = reader
                    break
            else:
                continue
            break
        else:
            self.rooms.append([None] * SEATS)
            reader.room, reader.seat = len(self.rooms) - 1, 0
            self.rooms[-1][0] = reader
        self.sessions[reader.session_id] = reader
        self.by_user[reader.user_id] = reader
        heapq.heappush(self.deadlines, (reader.ends_at, reader.session_id))
        self.wake.set()

    def _unseat(self, reader: Reader) -> None:
        self.rooms[reader.room][reader.seat] = None
        self.sessions.pop(reader.session_id, None)
        if self.by_user.get(reader.user_id) is reader:
            del self.by_user[reader.user_id]
        while len(self.rooms) > 1 and not any(self.rooms[-1]):
            gone = len(self.rooms) - 1
            self.rooms.pop()
            for client in tuple(self.viewers.pop(gone, ())):
                self._view(client, 0)

    def _release(self, reader: Reader, reason: str) -> None:
        stroller = self.strollers.get(reader.user_id)
        if stroller and stroller.reader == reader.session_id:
            self._unstroll(stroller)
        self._unseat(reader)
        self._to_room(reader.room, {"type": "leave", "room": reader.room, "id": reader.session_id, "reason": reason})
        self._to_user(reader.user_id, {"type": "me", "reader": None})
        self._to_all({"type": "rooms", "rooms": self._occupancy()})

    def _finished_payload(self, row: dict, user_id: str, tz_offset: int, cheers: int = 0) -> dict:
        return {
            "cheers": cheers,
            "type": "finished",
            "session_id": row["id"],
            "book_id": row["book_id"],
            "book": row["book_title"],
            "minutes": row["minutes"],
            "streak": reading_streak(db.completed_times(user_id), tz_offset, time.time()),
        }

    def _complete(self, reader: Reader) -> None:
        db.end_reading(reader.session_id, "completed", iso(reader.ends_at))
        self._release(reader, "finished")
        self._to_user(reader.user_id, self._finished_payload({
            "id": reader.session_id,
            "book_id": reader.book_id,
            "book_title": reader.book_title,
            "minutes": reader.minutes,
        }, reader.user_id, reader.tz_offset, reader.cheers))

    async def _run_timer(self) -> None:
        while True:
            async with self.lock:
                now = time.time()
                while self.deadlines and self.deadlines[0][0] <= now:
                    _, session_id = heapq.heappop(self.deadlines)
                    reader = self.sessions.get(session_id)
                    if not reader:
                        continue
                    deadline = reader.deadline(now)
                    if deadline <= now:
                        reader.ends_at, reader.paused_at = deadline, None
                        self._complete(reader)
                    elif reader.paused_at is not None:
                        heapq.heappush(self.deadlines, (reader.ends_at + PAUSE_LIMIT, session_id))
                delay = self.deadlines[0][0] - now if self.deadlines else None
                self.wake.clear()
            try:
                await asyncio.wait_for(self.wake.wait(), timeout=delay)
            except asyncio.TimeoutError:
                pass

    async def connect(self, ws: WebSocket, user_id: str, token_hash: str, tz_offset: int) -> Client | None:
        async with self.lock:
            clients = self.user_clients[user_id]
            if len(clients) >= MAX_CONNECTIONS:
                return None
            was_online = bool(clients)
            client = Client(ws, user_id, token_hash, tz_offset)
            clients.add(client)
            mine = self.by_user.get(user_id)
            self._push(client, encode({
                "type": "hello",
                "seats": SEATS,
                "durations": DURATIONS,
                "rooms": self._occupancy(),
                "me": mine.private() if mine else None,
                "now": ms(time.time()),
            }))
            self._view(client, mine.room if mine else 0)
            if mine and not was_online:
                self._to_room(mine.room, {"type": "presence", "room": mine.room, "id": mine.session_id, "online": True})
            for row in db.unseen_completed(user_id):
                self._push(client, encode(self._finished_payload(row, user_id, tz_offset)))
            return client

    async def disconnect(self, client: Client) -> None:
        async with self.lock:
            self.viewers[client.room].discard(client)
            stroller = self.strollers.get(client.user_id)
            if stroller and stroller.owner is client:
                self._unstroll(stroller)
            clients = self.user_clients.get(client.user_id)
            if clients is not None:
                clients.discard(client)
                if not clients:
                    del self.user_clients[client.user_id]
                    self.reacted.pop(client.user_id, None)
                    self.stickered.pop(client.user_id, None)
                    mine = self.by_user.get(client.user_id)
                    if mine:
                        self._to_room(mine.room, {"type": "presence", "room": mine.room, "id": mine.session_id, "online": False})
        await client.shutdown()

    async def handle(self, client: Client, message: ViewMessage | SitMessage | LeaveMessage | AckMessage | ReactMessage | WalkMessage | StopMessage | StickerMessage) -> None:
        async with self.lock:
            match message:
                case ViewMessage(room=room):
                    if room < len(self.rooms):
                        self._view(client, room)
                    else:
                        self._error(client, "Нет такого зала")
                case SitMessage(book_id=book_id, minutes=minutes):
                    self._sit(client, book_id, minutes)
                case LeaveMessage():
                    reader = self.by_user.get(client.user_id)
                    if reader and db.end_reading(reader.session_id, "left", iso(time.time())):
                        self._release(reader, "left")
                case AckMessage(session_id=session_id):
                    db.mark_seen(client.user_id, session_id)
                case ReactMessage(to=to, emoji=emoji):
                    self._react(client, to, emoji)
                case WalkMessage(x=x, z=z, yaw=yaw):
                    self._walk(client, x, z, yaw)
                case StickerMessage(sticker=sticker):
                    self._sticker(client, sticker)
                case StopMessage():
                    stroller = self.strollers.get(client.user_id)
                    if stroller and stroller.owner is client:
                        self._unstroll(stroller)

    def _walk(self, client: Client, x: float, z: float, yaw: float) -> None:
        reader = self.by_user.get(client.user_id)
        if reader and reader.room != client.room:
            return
        stroller = self.strollers.get(client.user_id)
        if stroller and (stroller.room != client.room or stroller.reader != (reader.session_id if reader else None)):
            self._unstroll(stroller)
            stroller = None
        if stroller is None:
            user = db.get_user(client.user_id)
            if not user:
                return
            stroller = Stroller(str(uuid.uuid4()), client.user_id, user["name"] or ANONYMOUS, user["character"], client.room, x, z, yaw)
            self.strollers[client.user_id] = stroller
            stroller.owner = client
            if reader:
                stroller.reader = reader.session_id
                self._set_strolling(reader, True)
        if stroller.owner is not client:
            if stroller.owner is not None:
                self._push(stroller.owner, encode({"type": "walk_taken"}))
            stroller.owner = client
        stroller.x, stroller.z, stroller.yaw = x, z, yaw
        now = time.monotonic()
        if now - stroller.sent < WALK_INTERVAL:
            return
        stroller.sent = now
        self._to_others(stroller.room, stroller.owner, {"type": "walk", "room": stroller.room, **stroller.public()})

    def _sticker(self, client: Client, sticker: str) -> None:
        reader = self.by_user.get(client.user_id)
        stroller = self.strollers.get(client.user_id)
        if stroller and stroller.room == client.room:
            actor = stroller.id
        elif reader and reader.room == client.room:
            actor = reader.session_id
        else:
            return self._error(client, "Сядьте в кресло или прогуляйтесь по залу, чтобы отправить стикер")
        now = time.monotonic()
        if now - self.stickered.get(client.user_id, 0.0) < STICKER_INTERVAL:
            return
        self.stickered[client.user_id] = now
        self._to_others(client.room, client, {"type": "sticker", "room": client.room, "id": actor, "sticker": sticker})

    def _unstroll(self, stroller: Stroller) -> None:
        if self.strollers.get(stroller.user_id) is stroller:
            del self.strollers[stroller.user_id]
        self._to_others(stroller.room, stroller.owner, {"type": "unwalk", "room": stroller.room, "id": stroller.id})
        reader = self.sessions.get(stroller.reader) if stroller.reader else None
        if reader:
            self._set_strolling(reader, False)

    def _set_strolling(self, reader: Reader, strolling: bool) -> None:
        if reader.strolling == strolling:
            return
        reader.strolling = strolling
        now = time.time()
        if strolling:
            reader.paused_at = now
            heapq.heappush(self.deadlines, (reader.ends_at + PAUSE_LIMIT, reader.session_id))
        elif reader.paused_at is not None:
            reader.ends_at = reader.deadline(now)
            reader.paused_at = None
            db.extend_reading(reader.session_id, iso(reader.ends_at))
            heapq.heappush(self.deadlines, (reader.ends_at, reader.session_id))
        self.wake.set()
        self._to_room(reader.room, {
            "type": "strolling", "room": reader.room, "id": reader.session_id, "strolling": strolling,
            "ends_at": ms(reader.ends_at), "paused_at": ms(reader.paused_at) if reader.paused_at is not None else None,
        })
        self._to_user(reader.user_id, {"type": "me", "reader": reader.private()})

    def _react(self, client: Client, to: str, emoji: str) -> None:
        target = self.sessions.get(to)
        if not target or target.room != client.room or target.user_id == client.user_id:
            return self._error(client, "Нельзя отправить реакцию")
        now = time.monotonic()
        if now - self.reacted.get(client.user_id, 0.0) < REACT_INTERVAL:
            return
        self.reacted[client.user_id] = now
        target.supporters.add(client.user_id)
        self._to_room(target.room, {"type": "react", "room": target.room, "id": target.session_id, "emoji": emoji, "cheers": target.cheers})

    def _error(self, client: Client, message: str) -> None:
        self._push(client, encode({"type": "error", "message": message}))

    def _sit(self, client: Client, book_id: str, minutes: int) -> None:
        if client.user_id in self.by_user:
            return self._error(client, "Вы уже читаете")
        book = db.get_book(client.user_id, book_id)
        user = db.get_user(client.user_id)
        if not book or not user:
            return self._error(client, "Книга не найдена")
        now = time.time()
        reader = Reader(
            session_id=str(uuid.uuid4()),
            user_id=client.user_id,
            name=user["name"] or ANONYMOUS,
            character=user["character"],
            book_id=book_id,
            book_title=(book["title"] or UNTITLED)[:120],
            book_author=(book["author"] or "")[:120],
            minutes=minutes,
            started_at=now,
            ends_at=now + minutes * 60,
            tz_offset=client.tz_offset,
        )
        if not db.start_reading({
            "id": reader.session_id,
            "user_id": reader.user_id,
            "book_id": reader.book_id,
            "book_title": reader.book_title,
            "book_author": reader.book_author,
            "minutes": reader.minutes,
            "tz_offset": reader.tz_offset,
            "started_at": iso(reader.started_at),
            "ends_at": iso(reader.ends_at),
        }):
            return self._error(client, "Вы уже читаете")
        stroller = self.strollers.get(client.user_id)
        if stroller:
            self._unstroll(stroller)
        self._seat(reader)
        self._view(client, reader.room)
        self._to_room(reader.room, {"type": "join", "room": reader.room, "reader": reader.public(True)})
        self._to_user(reader.user_id, {"type": "me", "reader": reader.private()})
        self._to_all({"type": "rooms", "rooms": self._occupancy()})

hall = Hall()

def origin_allowed(ws: WebSocket) -> bool:
    origin = ws.headers.get("origin")
    if not origin:
        return True
    hosts = {ws.headers.get("host"), ws.headers.get("x-forwarded-host")}
    return urlsplit(origin).netloc in hosts

@router.websocket("/ws/hall")
async def hall_socket(ws: WebSocket, tz: int = Query(0, ge=-840, le=840)):
    if not origin_allowed(ws):
        await ws.close(CLOSE_FORBIDDEN)
        return
    token = ws.cookies.get(auth.COOKIE)
    user_id = auth.user_id_from_token(token)
    if not user_id:
        await ws.close(CLOSE_UNAUTHORIZED)
        return
    await ws.accept()
    client = await hall.connect(ws, user_id, auth.token_hash(token), tz)
    if client is None:
        await ws.close(CLOSE_LIMIT)
        return
    try:
        while not client.closed:
            message = await ws.receive()
            if message["type"] == "websocket.disconnect":
                break
            text = message.get("text")
            if text is None:
                await client.close(CLOSE_POLICY)
                break
            if len(text) > MAX_MESSAGE:
                await client.close(CLOSE_TOO_BIG)
                break
            try:
                parsed = HallMessage.validate_json(text)
            except ValidationError:
                parsed = None
            if isinstance(parsed, WalkMessage):
                if not client.allow_walk():
                    continue
            elif not client.allow():
                await client.close(CLOSE_POLICY)
                break
            if client.needs_check():
                if not auth.session_valid(client.token_hash, user_id):
                    await client.close(CLOSE_UNAUTHORIZED)
                    break
                client.verified = time.monotonic()
            if parsed is None:
                hall._error(client, "Неверная команда")
                continue
            await hall.handle(client, parsed)
    except Exception:
        log.exception("hall socket failed for user %s", user_id)
        await client.close(CLOSE_TRY_LATER)
    finally:
        await hall.disconnect(client)

@router.get("/hall/stats")
def hall_stats(tz: int = Query(0, ge=-840, le=840), user_id: str = Depends(auth.current_user_id)):
    now = time.time()
    shift = timedelta(minutes=tz)
    today = (datetime.fromtimestamp(now, timezone.utc) - shift).date()
    first = today - timedelta(days=WEEK_DAYS - 1)
    since = datetime.combine(first, datetime.min.time(), timezone.utc) + shift
    per_day = defaultdict(int)
    for finished, minutes in db.completed_since(user_id, iso(since.timestamp())):
        per_day[(datetime.fromisoformat(finished) - shift).date()] += minutes
    week = [{"day": (first + timedelta(days=i)).isoformat(), "minutes": per_day[first + timedelta(days=i)]} for i in range(WEEK_DAYS)]
    user = db.get_user(user_id) or {}
    return {
        **db.reading_totals(user_id),
        "streak": reading_streak(db.completed_times(user_id), tz, now),
        "today": week[-1]["minutes"],
        "goal": user.get("daily_goal") or 20,
        "week": week,
    }
