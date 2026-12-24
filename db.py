import os
import uuid
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone

from psycopg import IntegrityError
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id            TEXT PRIMARY KEY,
    email         TEXT NOT NULL UNIQUE,
    name          TEXT NOT NULL DEFAULT '',
    picture       TEXT NOT NULL DEFAULT '',
    password_hash TEXT,
    google_sub    TEXT UNIQUE,
    character     TEXT NOT NULL DEFAULT 'flame',
    daily_goal    INTEGER NOT NULL DEFAULT 20 CHECK (daily_goal IN (10, 15, 20, 30, 45, 60)),
    created_at    TEXT COLLATE "C" NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
    token_hash   TEXT PRIMARY KEY,
    user_id      TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    created_at   TEXT COLLATE "C" NOT NULL,
    last_seen_at TEXT COLLATE "C" NOT NULL,
    expires_at   TEXT COLLATE "C" NOT NULL
);

CREATE TABLE IF NOT EXISTS password_resets (
    token_hash TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    created_at TEXT COLLATE "C" NOT NULL,
    expires_at TEXT COLLATE "C" NOT NULL
);

CREATE TABLE IF NOT EXISTS shelves (
    id          TEXT PRIMARY KEY,
    user_id     TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    name        TEXT NOT NULL DEFAULT '',
    position    DOUBLE PRECISION NOT NULL DEFAULT 0,
    created_at  TEXT COLLATE "C" NOT NULL
);

CREATE TABLE IF NOT EXISTS books (
    id          TEXT PRIMARY KEY,
    user_id     TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    shelf_id    TEXT REFERENCES shelves (id),
    title       TEXT NOT NULL DEFAULT '',
    author      TEXT NOT NULL DEFAULT '',
    status      TEXT CHECK (status IN ('want', 'reading', 'read')),
    position    DOUBLE PRECISION NOT NULL DEFAULT 0,
    scale       DOUBLE PRECISION NOT NULL DEFAULT 1,
    facing      TEXT CHECK (facing IN ('spine', 'cover')),
    created_at  TEXT COLLATE "C" NOT NULL
);

CREATE TABLE IF NOT EXISTS book_images (
    id          TEXT PRIMARY KEY,
    book_id     TEXT NOT NULL REFERENCES books (id) ON DELETE CASCADE,
    user_id     TEXT NOT NULL,
    kind        TEXT NOT NULL CHECK (kind IN ('spine', 'cover', 'back')),
    image_path  TEXT NOT NULL,
    width       INTEGER NOT NULL,
    height      INTEGER NOT NULL,
    created_at  TEXT COLLATE "C" NOT NULL,
    UNIQUE (book_id, kind)
);

CREATE TABLE IF NOT EXISTS book_notes (
    id          TEXT PRIMARY KEY,
    book_id     TEXT NOT NULL REFERENCES books (id) ON DELETE CASCADE,
    user_id     TEXT NOT NULL,
    kind        TEXT NOT NULL CHECK (kind IN ('note', 'quote')),
    text        TEXT NOT NULL,
    page        INTEGER,
    created_at  TEXT COLLATE "C" NOT NULL,
    updated_at  TEXT COLLATE "C" NOT NULL
);

CREATE TABLE IF NOT EXISTS reading_sessions (
    id          TEXT PRIMARY KEY,
    user_id     TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    book_id     TEXT REFERENCES books (id) ON DELETE SET NULL,
    book_title  TEXT NOT NULL,
    book_author TEXT NOT NULL DEFAULT '',
    minutes     INTEGER NOT NULL CHECK (minutes IN (15, 30, 60)),
    tz_offset   INTEGER NOT NULL DEFAULT 0,
    started_at  TEXT COLLATE "C" NOT NULL,
    ends_at     TEXT COLLATE "C" NOT NULL,
    finished_at TEXT COLLATE "C",
    status      TEXT NOT NULL CHECK (status IN ('active', 'completed', 'left')),
    seen        BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS clubs (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    owner_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    invite_code TEXT NOT NULL UNIQUE,
    created_at  TEXT COLLATE "C" NOT NULL
);

CREATE TABLE IF NOT EXISTS club_members (
    club_id   TEXT NOT NULL REFERENCES clubs (id) ON DELETE CASCADE,
    user_id   TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    role      TEXT NOT NULL CHECK (role IN ('owner', 'member')),
    joined_at TEXT COLLATE "C" NOT NULL,
    PRIMARY KEY (club_id, user_id)
);

CREATE TABLE IF NOT EXISTS push_subscriptions (
    endpoint     TEXT PRIMARY KEY,
    user_id      TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    session_hash TEXT NOT NULL,
    p256dh       TEXT NOT NULL,
    auth         TEXT NOT NULL,
    lang         TEXT NOT NULL DEFAULT 'ru' CHECK (lang IN ('ru', 'kk')),
    created_at   TEXT COLLATE "C" NOT NULL
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS reminder_minute INTEGER CHECK (reminder_minute BETWEEN 0 AND 1439);
ALTER TABLE users ADD COLUMN IF NOT EXISTS tz_offset INTEGER NOT NULL DEFAULT 0 CHECK (tz_offset BETWEEN -840 AND 840);
ALTER TABLE users ADD COLUMN IF NOT EXISTS reminded_on TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS notify_clubs BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS shelf_style TEXT NOT NULL DEFAULT 'classic'
    CHECK (shelf_style IN ('classic', 'oak', 'walnut', 'white', 'loft', 'library', 'brick'));
ALTER TABLE reading_sessions ADD COLUMN IF NOT EXISTS club_id TEXT REFERENCES clubs (id) ON DELETE SET NULL;
ALTER TABLE reading_sessions ADD COLUMN IF NOT EXISTS seat INTEGER CHECK (seat >= 0);

ALTER TABLE users ADD COLUMN IF NOT EXISTS gear TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE books ADD COLUMN IF NOT EXISTS page INTEGER CHECK (page >= 1);
ALTER TABLE books ADD COLUMN IF NOT EXISTS pages INTEGER CHECK (pages >= 1);

CREATE TABLE IF NOT EXISTS book_files (
    book_id    TEXT PRIMARY KEY REFERENCES books (id) ON DELETE CASCADE,
    user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    path       TEXT NOT NULL UNIQUE,
    size       BIGINT NOT NULL CHECK (size > 0),
    created_at TEXT COLLATE "C" NOT NULL
);

CREATE TABLE IF NOT EXISTS user_rewards (
    user_id   TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    item      TEXT NOT NULL,
    earned_at TEXT COLLATE "C" NOT NULL,
    PRIMARY KEY (user_id, item)
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS welcomed BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE books ADD COLUMN IF NOT EXISTS top_page INTEGER;
ALTER TABLE books ADD COLUMN IF NOT EXISTS opened_at TEXT;
ALTER TABLE books ADD COLUMN IF NOT EXISTS finished_at TEXT;
ALTER TABLE book_files ADD COLUMN IF NOT EXISTS format TEXT NOT NULL DEFAULT 'pdf' CHECK (format IN ('pdf', 'epub', 'fb2'));

CREATE TABLE IF NOT EXISTS reading_days (
    user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    day     DATE NOT NULL,
    pages   INTEGER NOT NULL,
    PRIMARY KEY (user_id, day)
);

CREATE TABLE IF NOT EXISTS club_reads (
    id         TEXT PRIMARY KEY,
    club_id    TEXT NOT NULL REFERENCES clubs (id) ON DELETE CASCADE,
    title      TEXT NOT NULL,
    author     TEXT NOT NULL DEFAULT '',
    created_by TEXT REFERENCES users (id) ON DELETE SET NULL,
    created_at TEXT COLLATE "C" NOT NULL
);

CREATE TABLE IF NOT EXISTS club_read_members (
    read_id   TEXT NOT NULL REFERENCES club_reads (id) ON DELETE CASCADE,
    user_id   TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    book_id   TEXT REFERENCES books (id) ON DELETE SET NULL,
    percent   DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (percent BETWEEN 0 AND 100),
    joined_at TEXT COLLATE "C" NOT NULL,
    PRIMARY KEY (read_id, user_id)
);

CREATE TABLE IF NOT EXISTS club_read_posts (
    id         TEXT PRIMARY KEY,
    read_id    TEXT NOT NULL REFERENCES club_reads (id) ON DELETE CASCADE,
    user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    percent    DOUBLE PRECISION NOT NULL CHECK (percent BETWEEN 0 AND 100),
    text       TEXT NOT NULL,
    created_at TEXT COLLATE "C" NOT NULL
);

CREATE TABLE IF NOT EXISTS homes (
    user_id    TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    code       TEXT UNIQUE,
    wall       TEXT NOT NULL DEFAULT 'sage',
    floor      TEXT NOT NULL DEFAULT 'oak',
    items      JSONB NOT NULL DEFAULT '[]'
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS child BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE clubs ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'club' CHECK (kind IN ('club', 'class'));
ALTER TABLE clubs ADD COLUMN IF NOT EXISTS rules TEXT;
ALTER TABLE club_reads ADD COLUMN IF NOT EXISTS due_on DATE;
ALTER TABLE club_read_members ADD COLUMN IF NOT EXISTS reminded BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS class_consents (
    club_id     TEXT NOT NULL REFERENCES clubs (id) ON DELETE CASCADE,
    user_id     TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    full_name   TEXT NOT NULL,
    child       BOOLEAN NOT NULL,
    code        TEXT UNIQUE,
    parent_name TEXT,
    rules       TEXT NOT NULL,
    created_at  TEXT COLLATE "C" NOT NULL,
    given_at    TEXT COLLATE "C",
    PRIMARY KEY (club_id, user_id),
    CHECK (child = (code IS NOT NULL))
);

CREATE TABLE IF NOT EXISTS class_questions (
    id         TEXT PRIMARY KEY,
    read_id    TEXT NOT NULL REFERENCES club_reads (id) ON DELETE CASCADE,
    percent    DOUBLE PRECISION NOT NULL CHECK (percent BETWEEN 0 AND 100),
    chapter    TEXT NOT NULL DEFAULT '',
    text       TEXT NOT NULL,
    options    TEXT[],
    correct    INTEGER,
    created_at TEXT COLLATE "C" NOT NULL,
    CHECK ((options IS NULL) = (correct IS NULL))
);

CREATE TABLE IF NOT EXISTS class_answers (
    question_id TEXT NOT NULL REFERENCES class_questions (id) ON DELETE CASCADE,
    user_id     TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    choice      INTEGER,
    text        TEXT,
    correct     BOOLEAN,
    comment     TEXT NOT NULL DEFAULT '',
    created_at  TEXT COLLATE "C" NOT NULL,
    PRIMARY KEY (question_id, user_id)
);

CREATE INDEX IF NOT EXISTS class_consents_user ON class_consents (user_id);
CREATE INDEX IF NOT EXISTS class_questions_read ON class_questions (read_id, percent);
CREATE INDEX IF NOT EXISTS class_answers_user ON class_answers (user_id);
CREATE INDEX IF NOT EXISTS club_reads_club ON club_reads (club_id, created_at);
CREATE INDEX IF NOT EXISTS club_read_members_user ON club_read_members (user_id);
CREATE INDEX IF NOT EXISTS club_read_posts_read ON club_read_posts (read_id, created_at);
CREATE INDEX IF NOT EXISTS club_read_posts_user ON club_read_posts (user_id);
CREATE INDEX IF NOT EXISTS book_files_user ON book_files (user_id);
CREATE INDEX IF NOT EXISTS club_members_user ON club_members (user_id, joined_at);
CREATE INDEX IF NOT EXISTS clubs_owner ON clubs (owner_id);
CREATE INDEX IF NOT EXISTS push_user ON push_subscriptions (user_id, created_at);
CREATE INDEX IF NOT EXISTS push_session ON push_subscriptions (session_hash);
CREATE INDEX IF NOT EXISTS users_reminder ON users (reminder_minute) WHERE reminder_minute IS NOT NULL;
CREATE INDEX IF NOT EXISTS books_user_position ON books (user_id, position);
CREATE INDEX IF NOT EXISTS images_path ON book_images (image_path);
CREATE INDEX IF NOT EXISTS images_book ON book_images (book_id);
CREATE INDEX IF NOT EXISTS notes_book ON book_notes (book_id, created_at);
CREATE INDEX IF NOT EXISTS notes_user ON book_notes (user_id, created_at);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions (expires_at);
CREATE INDEX IF NOT EXISTS password_resets_user ON password_resets (user_id);
CREATE INDEX IF NOT EXISTS password_resets_expiry ON password_resets (expires_at);
CREATE INDEX IF NOT EXISTS shelves_user ON shelves (user_id, position);
CREATE INDEX IF NOT EXISTS books_shelf ON books (shelf_id, position);
CREATE UNIQUE INDEX IF NOT EXISTS reading_one_active ON reading_sessions (user_id) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS reading_user_status ON reading_sessions (user_id, status, finished_at);
"""

MAX_SHELVES = 50
MAX_CLUBS_OWNED = 10
MAX_MEMBERSHIPS = 30
MAX_CLUB_MEMBERS = 200
MAX_PUSH_DEVICES = 10
MAX_PAGE_LEAP = 40
CONSENT_WAIT = timedelta(days=30)
BOOK_FIELDS = ("title", "author", "scale", "facing", "status", "page", "pages")
BOOK_COLS = ("id", "user_id", "shelf_id", "title", "author", "status", "position", "scale", "facing", "created_at")
IMAGE_COLS = ("id", "book_id", "user_id", "kind", "image_path", "width", "height", "created_at")
NOTE_COLS = ("id", "book_id", "user_id", "kind", "text", "page", "created_at", "updated_at")
USER_COLS = ("id", "email", "name", "picture", "password_hash", "google_sub", "welcomed", "created_at")
CONSENT_COLS = ("club_id", "user_id", "full_name", "child", "code", "rules", "created_at", "given_at")
READING_COLS = ("id", "user_id", "book_id", "book_title", "book_author", "minutes", "tz_offset", "started_at", "ends_at", "status", "club_id", "seat")

# Share of a book read by a member of a shared reading: m is club_read_members, b is the member's own copy.
PROGRESS = """CASE WHEN b.status = 'read' THEN 100
    WHEN b.page IS NOT NULL AND b.pages IS NOT NULL THEN LEAST(100, 100.0 * b.page / b.pages) ELSE m.percent END"""

_pool: ConnectionPool | None = None


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


def init_db() -> None:
    global _pool
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise RuntimeError("DATABASE_URL is not set")
    _pool = ConnectionPool(
        url,
        min_size=1,
        max_size=int(os.environ.get("DATABASE_POOL_SIZE", "10")),
        kwargs={"row_factory": dict_row, "application_name": "oqyrman"},
        open=True,
    )
    _pool.wait(timeout=10)
    with connect() as conn:
        conn.execute("SELECT pg_advisory_xact_lock(724001)")
        conn.execute(SCHEMA)


def close_db() -> None:
    if _pool is not None:
        _pool.close()


@contextmanager
def connect():
    with _pool.connection() as conn:
        with conn.transaction():
            yield conn


def _insert(conn, table: str, cols: tuple, row: dict) -> None:
    conn.execute(
        f"INSERT INTO {table} ({', '.join(cols)}) VALUES ({', '.join(['%s'] * len(cols))})",
        [row[c] for c in cols],
    )


def create_user(user: dict) -> bool:
    try:
        with connect() as conn:
            _insert(conn, "users", USER_COLS, {"picture": "", "password_hash": None, "google_sub": None, "welcomed": False, **user})
        return True
    except IntegrityError:
        return False


def update_user(user_id: str, fields: dict) -> None:
    fields = {k: v for k, v in fields.items() if k in ("name", "character", "daily_goal", "reminder_minute", "notify_clubs", "tz_offset", "shelf_style", "welcomed")}
    if not fields:
        return
    with connect() as conn:
        conn.execute(
            f"UPDATE users SET {', '.join(f'{k} = %s' for k in fields)} WHERE id = %s", [*fields.values(), user_id]
        )


def set_password_hash(user_id: str, password_hash: str) -> None:
    with connect() as conn:
        conn.execute("UPDATE users SET password_hash = %s WHERE id = %s", (password_hash, user_id))


def change_password(user_id: str, password_hash: str, keep_session: str) -> None:
    with connect() as conn:
        conn.execute("UPDATE users SET password_hash = %s WHERE id = %s", (password_hash, user_id))
        conn.execute("DELETE FROM sessions WHERE user_id = %s AND token_hash <> %s", (user_id, keep_session))
        conn.execute("DELETE FROM push_subscriptions WHERE user_id = %s AND session_hash <> %s", (user_id, keep_session))
        conn.execute("DELETE FROM password_resets WHERE user_id = %s", (user_id,))


def create_password_reset(token_hash: str, user_id: str, now: str, expires_at: str) -> None:
    with connect() as conn:
        _lock_user(conn, user_id)
        conn.execute("DELETE FROM password_resets WHERE user_id = %s OR expires_at <= %s", (user_id, now))
        conn.execute(
            "INSERT INTO password_resets (token_hash, user_id, created_at, expires_at) VALUES (%s, %s, %s, %s)",
            (token_hash, user_id, now, expires_at),
        )


def password_reset_user(token_hash: str, now: str) -> dict | None:
    with connect() as conn:
        return conn.execute(
            "SELECT u.* FROM password_resets r JOIN users u ON u.id = r.user_id "
            "WHERE r.token_hash = %s AND r.expires_at > %s",
            (token_hash, now),
        ).fetchone()


def consume_password_reset(token_hash: str, user_id: str, now: str, password_hash: str) -> bool:
    with connect() as conn:
        claimed = conn.execute(
            "DELETE FROM password_resets WHERE token_hash = %s AND user_id = %s AND expires_at > %s RETURNING user_id",
            (token_hash, user_id, now),
        ).fetchone()
        if not claimed:
            return False
        conn.execute("UPDATE users SET password_hash = %s WHERE id = %s", (password_hash, user_id))
        conn.execute("DELETE FROM password_resets WHERE user_id = %s", (user_id,))
        conn.execute("DELETE FROM sessions WHERE user_id = %s", (user_id,))
        conn.execute("DELETE FROM push_subscriptions WHERE user_id = %s", (user_id,))
        return True


def get_user_by_google(sub: str) -> dict | None:
    with connect() as conn:
        return conn.execute("SELECT * FROM users WHERE google_sub = %s", (sub,)).fetchone()


def link_google(user_id: str, sub: str, name: str, picture: str) -> None:
    with connect() as conn:
        conn.execute(
            "UPDATE users SET google_sub = %s, picture = %s, name = CASE WHEN name = '' THEN %s ELSE name END WHERE id = %s",
            (sub, picture, name, user_id),
        )


def get_user(user_id: str) -> dict | None:
    with connect() as conn:
        return conn.execute("SELECT * FROM users WHERE id = %s", (user_id,)).fetchone()


def get_user_by_email(email: str) -> dict | None:
    with connect() as conn:
        return conn.execute("SELECT * FROM users WHERE email = %s", (email,)).fetchone()


def create_session(token_hash: str, user_id: str, now: str, expires_at: str, idle_cutoff: str) -> None:
    with connect() as conn:
        conn.execute("DELETE FROM sessions WHERE expires_at <= %s OR last_seen_at <= %s", (now, idle_cutoff))
        conn.execute(
            "INSERT INTO sessions (token_hash, user_id, created_at, last_seen_at, expires_at) VALUES (%s, %s, %s, %s, %s)",
            (token_hash, user_id, now, now, expires_at),
        )


def session_user(token_hash: str, now: str, idle_cutoff: str, touch_before: str) -> str | None:
    with connect() as conn:
        r = conn.execute(
            "SELECT user_id, last_seen_at FROM sessions WHERE token_hash = %s AND expires_at > %s AND last_seen_at > %s",
            (token_hash, now, idle_cutoff),
        ).fetchone()
        if not r:
            conn.execute("DELETE FROM sessions WHERE token_hash = %s", (token_hash,))
            return None
        if r["last_seen_at"] < touch_before:
            conn.execute("UPDATE sessions SET last_seen_at = %s WHERE token_hash = %s", (now, token_hash))
    return r["user_id"]


def delete_session(token_hash: str, keep_push: bool = False) -> None:
    with connect() as conn:
        conn.execute("DELETE FROM sessions WHERE token_hash = %s", (token_hash,))
        if not keep_push:
            conn.execute("DELETE FROM push_subscriptions WHERE session_hash = %s", (token_hash,))


def count_sessions(user_id: str, now: str, idle_cutoff: str) -> int:
    with connect() as conn:
        return conn.execute(
            "SELECT COUNT(*) AS n FROM sessions WHERE user_id = %s AND expires_at > %s AND last_seen_at > %s",
            (user_id, now, idle_cutoff),
        ).fetchone()["n"]


def delete_other_sessions(user_id: str, keep_hash: str) -> int:
    with connect() as conn:
        conn.execute("DELETE FROM push_subscriptions WHERE user_id = %s AND session_hash <> %s", (user_id, keep_hash))
        return conn.execute("DELETE FROM sessions WHERE user_id = %s AND token_hash <> %s", (user_id, keep_hash)).rowcount


def purge_sessions(now: str, idle_cutoff: str) -> None:
    with connect() as conn:
        conn.execute("DELETE FROM sessions WHERE expires_at <= %s OR last_seen_at <= %s", (now, idle_cutoff))
        conn.execute("DELETE FROM password_resets WHERE expires_at <= %s", (now,))


def _with_images(conn, books: list[dict]) -> list[dict]:
    by_id = {b["id"]: {**b, "images": {}, "file": None, "notes_count": 0} for b in books}
    if by_id:
        ids = list(by_id)
        for r in conn.execute("SELECT * FROM book_images WHERE book_id = ANY(%s)", (ids,)):
            by_id[r["book_id"]]["images"][r["kind"]] = r
        for r in conn.execute("SELECT * FROM book_files WHERE book_id = ANY(%s)", (ids,)):
            by_id[r["book_id"]]["file"] = r
        for r in conn.execute(
            "SELECT book_id, COUNT(*) AS n FROM book_notes WHERE book_id = ANY(%s) GROUP BY book_id", (ids,)
        ):
            by_id[r["book_id"]]["notes_count"] = r["n"]
    return list(by_id.values())


def create_book(book: dict, image: dict) -> bool:
    with connect() as conn:
        shelf_id = book.get("shelf_id")
        if shelf_id is None:
            shelf_id = _default_shelf(conn, book["user_id"])
        elif not _shelf_owned(conn, book["user_id"], shelf_id):
            return False
        book = {**book, "shelf_id": shelf_id, "position": _next_position(conn, shelf_id)}
        _insert(conn, "books", BOOK_COLS, book)
        _insert(conn, "book_images", IMAGE_COLS, image)
    return True


def put_image(image: dict) -> dict | None:
    with connect() as conn:
        old = conn.execute(
            "DELETE FROM book_images WHERE book_id = %s AND kind = %s RETURNING *", (image["book_id"], image["kind"])
        ).fetchone()
        _insert(conn, "book_images", IMAGE_COLS, image)
    return old


def image_owned(user_id: str, image_path: str) -> bool:
    with connect() as conn:
        return conn.execute(
            "SELECT 1 FROM book_images WHERE image_path = %s AND user_id = %s", (image_path, user_id)
        ).fetchone() is not None


def list_books(user_id: str) -> list[dict]:
    with connect() as conn:
        rows = conn.execute(
            "SELECT * FROM books WHERE user_id = %s ORDER BY position, created_at", (user_id,)
        ).fetchall()
        return _with_images(conn, rows)


def get_book(user_id: str, book_id: str) -> dict | None:
    with connect() as conn:
        row = conn.execute("SELECT * FROM books WHERE user_id = %s AND id = %s", (user_id, book_id)).fetchone()
        return _with_images(conn, [row])[0] if row else None


def update_book(user_id: str, book_id: str, fields: dict) -> None:
    fields = {k: v for k, v in fields.items() if k in BOOK_FIELDS}
    if not fields:
        return
    with connect() as conn:
        old = conn.execute(
            "SELECT b.status, b.top_page, u.tz_offset FROM books b JOIN users u ON u.id = b.user_id "
            "WHERE b.user_id = %s AND b.id = %s FOR UPDATE OF b",
            (user_id, book_id),
        ).fetchone()
        if not old:
            return
        if "status" in fields and (fields["status"] == "read") != (old["status"] == "read"):
            fields["finished_at"] = _now() if fields["status"] == "read" else None
        if fields.get("page"):
            fields["opened_at"] = _now()
            fields["top_page"] = max(fields["page"], old["top_page"] or 0)
            _count_pages(conn, user_id, fields["top_page"] - (old["top_page"] or 0), old["tz_offset"])
        conn.execute(
            f"UPDATE books SET {', '.join(f'{k} = %s' for k in fields)} WHERE user_id = %s AND id = %s",
            [*fields.values(), user_id, book_id],
        )


def _count_pages(conn, user_id: str, pages: int, tz_offset: int) -> None:
    """Only new pages count, and a jump through the book is not reading."""
    if not 0 < pages <= MAX_PAGE_LEAP:
        return
    day = (datetime.now(timezone.utc) - timedelta(minutes=tz_offset)).date()
    conn.execute(
        "INSERT INTO reading_days (user_id, day, pages) VALUES (%s, %s, %s) "
        "ON CONFLICT (user_id, day) DO UPDATE SET pages = reading_days.pages + EXCLUDED.pages",
        (user_id, day, pages),
    )


def move_book(user_id: str, book_id: str, shelf_id: str) -> bool:
    with connect() as conn:
        if not _shelf_owned(conn, user_id, shelf_id):
            return False
        current = conn.execute(
            "SELECT shelf_id FROM books WHERE user_id = %s AND id = %s FOR UPDATE", (user_id, book_id)
        ).fetchone()
        if current and current["shelf_id"] != shelf_id:
            conn.execute(
                "UPDATE books SET shelf_id = %s, position = %s WHERE user_id = %s AND id = %s",
                (shelf_id, _next_position(conn, shelf_id), user_id, book_id),
            )
    return True


class LayoutMismatch(Exception):
    pass


class LastShelf(Exception):
    pass


def _lock_user(conn, user_id: str) -> None:
    conn.execute("SELECT 1 FROM users WHERE id = %s FOR UPDATE", (user_id,))


def _shelf_owned(conn, user_id: str, shelf_id: str) -> bool:
    return conn.execute(
        "SELECT 1 FROM shelves WHERE id = %s AND user_id = %s", (shelf_id, user_id)
    ).fetchone() is not None


def _next_position(conn, shelf_id: str) -> float:
    return conn.execute(
        "SELECT COALESCE(MAX(position), -1) + 1 AS next FROM books WHERE shelf_id = %s", (shelf_id,)
    ).fetchone()["next"]


def _default_shelf(conn, user_id: str) -> str:
    query = "SELECT id FROM shelves WHERE user_id = %s ORDER BY position, created_at LIMIT 1"
    row = conn.execute(query, (user_id,)).fetchone()
    if row:
        return row["id"]
    _lock_user(conn, user_id)
    row = conn.execute(query, (user_id,)).fetchone()
    if row:
        return row["id"]
    shelf_id = str(uuid.uuid4())
    conn.execute(
        "INSERT INTO shelves (id, user_id, name, position, created_at) VALUES (%s, %s, '', 0, %s)",
        (shelf_id, user_id, _now()),
    )
    return shelf_id


def list_shelves(user_id: str) -> list[dict]:
    with connect() as conn:
        _default_shelf(conn, user_id)
        return conn.execute(
            "SELECT id, name, position FROM shelves WHERE user_id = %s ORDER BY position, created_at", (user_id,)
        ).fetchall()


def create_shelf(user_id: str, shelf_id: str, name: str, created_at: str) -> dict | None:
    with connect() as conn:
        _default_shelf(conn, user_id)
        _lock_user(conn, user_id)
        stats = conn.execute(
            "SELECT COUNT(*) AS n, COALESCE(MAX(position), -1) + 1 AS next FROM shelves WHERE user_id = %s", (user_id,)
        ).fetchone()
        if stats["n"] >= MAX_SHELVES:
            return None
        conn.execute(
            "INSERT INTO shelves (id, user_id, name, position, created_at) VALUES (%s, %s, %s, %s, %s)",
            (shelf_id, user_id, name, stats["next"], created_at),
        )
        return {"id": shelf_id, "name": name, "position": stats["next"]}


def rename_shelf(user_id: str, shelf_id: str, name: str) -> bool:
    with connect() as conn:
        return conn.execute(
            "UPDATE shelves SET name = %s WHERE id = %s AND user_id = %s", (name, shelf_id, user_id)
        ).rowcount == 1


def delete_shelf(user_id: str, shelf_id: str) -> bool:
    with connect() as conn:
        _lock_user(conn, user_id)
        ids = [r["id"] for r in conn.execute(
            "SELECT id FROM shelves WHERE user_id = %s ORDER BY position, created_at", (user_id,)
        )]
        if shelf_id not in ids:
            return False
        if len(ids) == 1:
            raise LastShelf
        target = next(i for i in ids if i != shelf_id)
        start = _next_position(conn, target)
        moved = conn.execute(
            "SELECT id FROM books WHERE user_id = %s AND shelf_id = %s ORDER BY position, created_at", (user_id, shelf_id)
        ).fetchall()
        with conn.cursor() as cur:
            cur.executemany(
                "UPDATE books SET shelf_id = %s, position = %s WHERE id = %s",
                [(target, start + i, r["id"]) for i, r in enumerate(moved)],
            )
        conn.execute("DELETE FROM shelves WHERE id = %s AND user_id = %s", (shelf_id, user_id))
    return True


def set_layout(user_id: str, layout: list[tuple[str, list[str]]]) -> None:
    shelf_ids = [s for s, _ in layout]
    book_ids = [b for _, books in layout for b in books]
    if len(set(shelf_ids)) != len(shelf_ids) or len(set(book_ids)) != len(book_ids):
        raise LayoutMismatch
    with connect() as conn:
        _lock_user(conn, user_id)
        own_shelves = {r["id"] for r in conn.execute("SELECT id FROM shelves WHERE user_id = %s", (user_id,))}
        own_books = {r["id"] for r in conn.execute("SELECT id FROM books WHERE user_id = %s", (user_id,))}
        if own_shelves != set(shelf_ids) or own_books != set(book_ids):
            raise LayoutMismatch
        with conn.cursor() as cur:
            cur.executemany(
                "UPDATE shelves SET position = %s WHERE id = %s AND user_id = %s",
                [(i, s, user_id) for i, s in enumerate(shelf_ids)],
            )
            cur.executemany(
                "UPDATE books SET shelf_id = %s, position = %s WHERE id = %s AND user_id = %s",
                [(s, i, b, user_id) for s, books in layout for i, b in enumerate(books)],
            )


def delete_book(user_id: str, book_id: str) -> None:
    with connect() as conn:
        conn.execute(f"UPDATE club_read_members m SET percent = {PROGRESS} FROM books b "
                     "WHERE b.id = m.book_id AND b.user_id = %s AND b.id = %s", (user_id, book_id))
        conn.execute("DELETE FROM books WHERE user_id = %s AND id = %s", (user_id, book_id))


def list_notes(user_id: str, book_id: str) -> list[dict]:
    with connect() as conn:
        return conn.execute(
            "SELECT * FROM book_notes WHERE user_id = %s AND book_id = %s ORDER BY created_at DESC",
            (user_id, book_id),
        ).fetchall()


def create_note(note: dict) -> dict | None:
    with connect() as conn:
        conn.execute(
            f"INSERT INTO book_notes ({', '.join(NOTE_COLS)}) VALUES ({', '.join(['%s'] * len(NOTE_COLS))}) ON CONFLICT (id) DO NOTHING",
            [note[c] for c in NOTE_COLS],
        )
        return conn.execute(
            "SELECT * FROM book_notes WHERE id = %s AND user_id = %s AND book_id = %s", (note["id"], note["user_id"], note["book_id"])
        ).fetchone()


def get_note(user_id: str, note_id: str) -> dict | None:
    with connect() as conn:
        return conn.execute("SELECT * FROM book_notes WHERE user_id = %s AND id = %s", (user_id, note_id)).fetchone()


def update_note(user_id: str, note_id: str, fields: dict) -> None:
    fields = {k: v for k, v in fields.items() if k in ("kind", "text", "page", "updated_at")}
    if not fields:
        return
    with connect() as conn:
        conn.execute(
            f"UPDATE book_notes SET {', '.join(f'{k} = %s' for k in fields)} WHERE user_id = %s AND id = %s",
            [*fields.values(), user_id, note_id],
        )


def list_all_notes(user_id: str) -> list[dict]:
    with connect() as conn:
        return conn.execute(
            "SELECT * FROM book_notes WHERE user_id = %s ORDER BY created_at DESC", (user_id,)
        ).fetchall()


def delete_note(user_id: str, note_id: str) -> None:
    with connect() as conn:
        conn.execute("DELETE FROM book_notes WHERE user_id = %s AND id = %s", (user_id, note_id))


def start_reading(row: dict) -> bool:
    try:
        with connect() as conn:
            _insert(conn, "reading_sessions", READING_COLS, {**row, "status": "active"})
        return True
    except IntegrityError:
        return False


def end_reading(session_id: str, status: str, finished_at: str) -> bool:
    with connect() as conn:
        return conn.execute(
            "UPDATE reading_sessions SET status = %s, finished_at = %s WHERE id = %s AND status = 'active'",
            (status, finished_at, session_id),
        ).rowcount == 1


def extend_reading(session_id: str, ends_at: str) -> None:
    with connect() as conn:
        conn.execute(
            "UPDATE reading_sessions SET ends_at = %s WHERE id = %s AND status = 'active'", (ends_at, session_id)
        )


def set_reading_seat(session_id: str, seat: int) -> None:
    with connect() as conn:
        conn.execute("UPDATE reading_sessions SET seat = %s WHERE id = %s AND status = 'active'", (seat, session_id))


def active_readings() -> list[dict]:
    with connect() as conn:
        return conn.execute("""
            SELECT r.*, u.name AS user_name, u.child AS user_child, u.character AS user_character, u.gear AS user_gear
            FROM reading_sessions r JOIN users u ON u.id = r.user_id
            WHERE r.status = 'active' ORDER BY r.started_at
        """).fetchall()


def unseen_completed(user_id: str) -> list[dict]:
    with connect() as conn:
        return conn.execute(
            "SELECT * FROM reading_sessions WHERE user_id = %s AND status = 'completed' AND NOT seen "
            "ORDER BY finished_at DESC LIMIT 3",
            (user_id,),
        ).fetchall()


def mark_seen(user_id: str, session_id: str) -> None:
    with connect() as conn:
        conn.execute("UPDATE reading_sessions SET seen = TRUE WHERE user_id = %s AND id = %s", (user_id, session_id))


def completed_times(user_id: str, limit: int | None = 400) -> list[str]:
    with connect() as conn:
        rows = conn.execute(
            "SELECT finished_at FROM reading_sessions WHERE user_id = %s AND status = 'completed' "
            "ORDER BY finished_at DESC LIMIT %s",
            (user_id, limit),
        ).fetchall()
    return [r["finished_at"] for r in rows]


def completed_since(user_id: str, since: str) -> list[tuple[str, int]]:
    with connect() as conn:
        rows = conn.execute(
            "SELECT finished_at, minutes FROM reading_sessions "
            "WHERE user_id = %s AND status = 'completed' AND finished_at >= %s",
            (user_id, since),
        ).fetchall()
    return [(r["finished_at"], r["minutes"]) for r in rows]


def reading_totals(user_id: str) -> dict:
    with connect() as conn:
        return conn.execute(
            "SELECT COUNT(*) AS sessions, COALESCE(SUM(minutes), 0) AS minutes FROM reading_sessions "
            "WHERE user_id = %s AND status = 'completed'",
            (user_id,),
        ).fetchone()


def home_by_code(code: str) -> dict | None:
    with connect() as conn:
        return conn.execute(
            "SELECT h.*, u.name, u.character FROM homes h JOIN users u ON u.id = h.user_id WHERE h.code = %s", (code,)
        ).fetchone()


def create_club(club: dict) -> str | None:
    with connect() as conn:
        _lock_user(conn, club["owner_id"])
        counts = conn.execute(
            "SELECT COUNT(*) FILTER (WHERE role = 'owner') AS owned, COUNT(*) AS joined FROM club_members WHERE user_id = %s",
            (club["owner_id"],),
        ).fetchone()
        if counts["owned"] >= MAX_CLUBS_OWNED:
            return "owned"
        if counts["joined"] >= MAX_MEMBERSHIPS:
            return "joined"
        _insert(conn, "clubs", ("id", "name", "owner_id", "invite_code", "kind", "rules", "created_at"), club)
        conn.execute(
            "INSERT INTO club_members (club_id, user_id, role, joined_at) VALUES (%s, %s, 'owner', %s)",
            (club["id"], club["owner_id"], club["created_at"]),
        )
    return None


CLUB_SELECT = """
    SELECT c.id, c.name, c.kind, m.role, m.joined_at,
           CASE WHEN m.role = 'owner' THEN c.invite_code END AS invite,
           (SELECT COUNT(*) FROM club_members x WHERE x.club_id = c.id) AS members
    FROM club_members m JOIN clubs c ON c.id = m.club_id
"""


def list_clubs(user_id: str) -> list[dict]:
    with connect() as conn:
        return conn.execute(CLUB_SELECT + " WHERE m.user_id = %s ORDER BY m.joined_at", (user_id,)).fetchall()


def get_club(user_id: str, club_id: str) -> dict | None:
    with connect() as conn:
        return conn.execute(CLUB_SELECT + " WHERE m.user_id = %s AND c.id = %s", (user_id, club_id)).fetchone()


def club_preview(code: str, user_id: str) -> dict | None:
    with connect() as conn:
        return conn.execute(
            "SELECT c.id, c.name, c.kind, (SELECT COUNT(*) FROM club_members x WHERE x.club_id = c.id) AS members, "
            "(SELECT u.name FROM users u WHERE u.id = c.owner_id) AS owner, "
            "EXISTS (SELECT 1 FROM club_members x WHERE x.club_id = c.id AND x.user_id = %s) AS joined "
            "FROM clubs c WHERE c.invite_code = %s",
            (user_id, code),
        ).fetchone()


def join_club(code: str, user_id: str, now: str, consent: dict | None = None) -> tuple[str, str | None]:
    """A class needs a consent; a child becomes a member only after a parent gives it (see classroom.py)."""
    with connect() as conn:
        club = conn.execute("SELECT id, kind FROM clubs WHERE invite_code = %s FOR UPDATE", (code,)).fetchone()
        if not club:
            return "missing", None
        if conn.execute(
            "SELECT 1 FROM club_members WHERE club_id = %s AND user_id = %s", (club["id"], user_id)
        ).fetchone():
            return "member", club["id"]
        if club["kind"] == "class" and not consent:
            return "consent", None
        _lock_user(conn, user_id)
        drop_stale_consents(conn, club["id"])
        if club_size(conn, club["id"], user_id) >= MAX_CLUB_MEMBERS:
            return "full", None
        if conn.execute("SELECT COUNT(*) AS n FROM club_members WHERE user_id = %s", (user_id,)).fetchone()["n"] >= MAX_MEMBERSHIPS:
            return "limit", None
        if club["kind"] == "class":
            waiting = consent["child"]
            row = {**consent, "club_id": club["id"], "user_id": user_id, "created_at": now, "given_at": None if waiting else now}
            conn.execute("DELETE FROM class_consents WHERE club_id = %s AND user_id = %s", (club["id"], user_id))
            _insert(conn, "class_consents", CONSENT_COLS, row)
            conn.execute("UPDATE users SET child = %s WHERE id = %s", (waiting, user_id))
            if waiting:
                return "waiting", club["id"]
        conn.execute(
            "INSERT INTO club_members (club_id, user_id, role, joined_at) VALUES (%s, %s, 'member', %s)", (club["id"], user_id, now)
        )
        return "joined", club["id"]


def club_size(conn, club_id: str, except_user: str) -> int:
    """Members and children who wait for a parent."""
    return conn.execute(
        "SELECT COUNT(*) AS n FROM (SELECT user_id FROM club_members WHERE club_id = %s "
        "UNION SELECT user_id FROM class_consents WHERE club_id = %s) t WHERE user_id <> %s", (club_id, club_id, except_user),
    ).fetchone()["n"]


def drop_stale_consents(conn, club_id: str) -> None:
    before = (datetime.now(timezone.utc) - CONSENT_WAIT).isoformat(timespec="milliseconds")
    conn.execute("DELETE FROM class_consents WHERE club_id = %s AND given_at IS NULL AND created_at < %s", (club_id, before))


def drop_member(conn, club_id: str, user_id: str) -> bool:
    """Whoever leaves a class takes everything the class knew about them."""
    gone = conn.execute("DELETE FROM club_members WHERE club_id = %s AND user_id = %s AND role = 'member'", (club_id, user_id)).rowcount
    if not conn.execute("DELETE FROM class_consents WHERE club_id = %s AND user_id = %s", (club_id, user_id)).rowcount:
        return gone == 1
    conn.execute("DELETE FROM class_answers a USING class_questions q, club_reads r "
                 "WHERE q.id = a.question_id AND r.id = q.read_id AND r.club_id = %s AND a.user_id = %s", (club_id, user_id))
    conn.execute("DELETE FROM club_read_members m USING club_reads r WHERE r.id = m.read_id AND r.club_id = %s AND m.user_id = %s", (club_id, user_id))
    conn.execute("UPDATE reading_sessions SET club_id = NULL WHERE club_id = %s AND user_id = %s AND status <> 'active'", (club_id, user_id))
    return True


def club_role(club_id: str, user_id: str) -> str | None:
    with connect() as conn:
        row = conn.execute("SELECT role FROM club_members WHERE club_id = %s AND user_id = %s", (club_id, user_id)).fetchone()
    return row["role"] if row else None


def club_name(club_id: str) -> str | None:
    with connect() as conn:
        row = conn.execute("SELECT name FROM clubs WHERE id = %s", (club_id,)).fetchone()
    return row["name"] if row else None


def rename_club(club_id: str, owner_id: str, name: str) -> bool:
    with connect() as conn:
        return conn.execute("UPDATE clubs SET name = %s WHERE id = %s AND owner_id = %s", (name, club_id, owner_id)).rowcount == 1


def set_invite(club_id: str, owner_id: str, code: str) -> bool:
    with connect() as conn:
        return conn.execute("UPDATE clubs SET invite_code = %s WHERE id = %s AND owner_id = %s", (code, club_id, owner_id)).rowcount == 1


def delete_club(club_id: str, owner_id: str) -> bool:
    with connect() as conn:
        return conn.execute("DELETE FROM clubs WHERE id = %s AND owner_id = %s", (club_id, owner_id)).rowcount == 1


def leave_club(club_id: str, user_id: str) -> bool:
    with connect() as conn:
        return drop_member(conn, club_id, user_id)


def club_members(club_id: str) -> list[dict]:
    with connect() as conn:
        return conn.execute(
            "SELECT u.id, u.name, u.character, m.role, m.joined_at FROM club_members m JOIN users u ON u.id = m.user_id "
            "WHERE m.club_id = %s ORDER BY m.role DESC, m.joined_at",
            (club_id,),
        ).fetchall()


def remove_member(club_id: str, owner_id: str, member_id: str) -> bool:
    with connect() as conn:
        owned = conn.execute("SELECT 1 FROM clubs WHERE id = %s AND owner_id = %s", (club_id, owner_id)).fetchone()
        return bool(owned) and drop_member(conn, club_id, member_id)


PUSH_COLS = ("endpoint", "user_id", "session_hash", "p256dh", "auth", "lang", "created_at")


def save_push(sub: dict, tz_offset: int) -> None:
    with connect() as conn:
        _lock_user(conn, sub["user_id"])
        conn.execute(
            f"INSERT INTO push_subscriptions ({', '.join(PUSH_COLS)}) VALUES ({', '.join(['%s'] * len(PUSH_COLS))}) "
            "ON CONFLICT (endpoint) DO UPDATE SET user_id = EXCLUDED.user_id, session_hash = EXCLUDED.session_hash, "
            "p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, lang = EXCLUDED.lang, created_at = EXCLUDED.created_at",
            [sub[c] for c in PUSH_COLS],
        )
        conn.execute(
            "DELETE FROM push_subscriptions WHERE user_id = %s AND endpoint NOT IN "
            "(SELECT endpoint FROM push_subscriptions WHERE user_id = %s ORDER BY created_at DESC LIMIT %s)",
            (sub["user_id"], sub["user_id"], MAX_PUSH_DEVICES),
        )
        conn.execute("UPDATE users SET tz_offset = %s WHERE id = %s", (tz_offset, sub["user_id"]))


def delete_push(endpoint: str, user_id: str | None = None) -> None:
    with connect() as conn:
        if user_id is None:
            conn.execute("DELETE FROM push_subscriptions WHERE endpoint = %s", (endpoint,))
        else:
            conn.execute("DELETE FROM push_subscriptions WHERE endpoint = %s AND user_id = %s", (endpoint, user_id))


def push_targets(user_ids: list[str]) -> list[dict]:
    if not user_ids:
        return []
    with connect() as conn:
        return conn.execute(
            "SELECT endpoint, user_id, p256dh, auth, lang FROM push_subscriptions WHERE user_id = ANY(%s)", (user_ids,)
        ).fetchall()


def club_push_audience(club_id: str, exclude: list[str]) -> list[str]:
    with connect() as conn:
        rows = conn.execute(
            "SELECT DISTINCT m.user_id FROM club_members m JOIN users u ON u.id = m.user_id "
            "JOIN push_subscriptions p ON p.user_id = m.user_id "
            "WHERE m.club_id = %s AND u.notify_clubs AND m.user_id <> ALL(%s::text[])",
            (club_id, exclude),
        ).fetchall()
    return [r["user_id"] for r in rows]


def due_tasks(first: str, last: str) -> list[dict]:
    """Unfinished books of classes with a deadline in these days, for pupils who can get a notification."""
    with connect() as conn:
        return conn.execute(
            "SELECT r.id, r.title, r.due_on, p.user_id, u.tz_offset FROM club_reads r "
            "JOIN clubs c ON c.id = r.club_id AND c.kind = 'class' JOIN club_members p ON p.club_id = c.id AND p.role = 'member' "
            "JOIN users u ON u.id = p.user_id AND u.notify_clubs LEFT JOIN club_read_members m ON m.read_id = r.id AND m.user_id = p.user_id "
            "LEFT JOIN books b ON b.id = m.book_id WHERE r.due_on BETWEEN %s AND %s AND NOT COALESCE(m.reminded, FALSE) "
            f"AND COALESCE({PROGRESS}, 0) < 99.5 AND EXISTS (SELECT 1 FROM push_subscriptions s WHERE s.user_id = p.user_id)", (first, last),
        ).fetchall()


def claim_task_reminder(task_id: str, user_id: str) -> bool:
    with connect() as conn:
        return conn.execute(
            "INSERT INTO club_read_members (read_id, user_id, joined_at, reminded) VALUES (%s, %s, %s, TRUE) "
            "ON CONFLICT (read_id, user_id) DO UPDATE SET reminded = TRUE WHERE NOT club_read_members.reminded", (task_id, user_id, _now()),
        ).rowcount == 1


def reminder_candidates() -> list[dict]:
    with connect() as conn:
        return conn.execute(
            "SELECT u.id, u.reminder_minute, u.tz_offset, u.reminded_on, u.daily_goal FROM users u "
            "WHERE u.reminder_minute IS NOT NULL AND EXISTS (SELECT 1 FROM push_subscriptions p WHERE p.user_id = u.id)"
        ).fetchall()


def claim_reminder(user_id: str, day: str) -> bool:
    with connect() as conn:
        return conn.execute(
            "UPDATE users SET reminded_on = %s WHERE id = %s AND reminded_on IS DISTINCT FROM %s", (day, user_id, day)
        ).rowcount == 1
