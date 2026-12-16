import sqlite3
import uuid
from contextlib import contextmanager
from pathlib import Path

DB_PATH = Path(__file__).parent / "data" / "library.db"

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
    created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
    token_hash  TEXT PRIMARY KEY,
    user_id     TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    created_at  TEXT NOT NULL,
    last_seen_at TEXT NOT NULL,
    expires_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shelves (
    id          TEXT PRIMARY KEY,
    user_id     TEXT NOT NULL,
    name        TEXT NOT NULL DEFAULT '',
    position    REAL NOT NULL DEFAULT 0,
    created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS books (
    id          TEXT PRIMARY KEY,
    user_id     TEXT NOT NULL,
    shelf_id    TEXT REFERENCES shelves (id),
    title       TEXT NOT NULL DEFAULT '',
    author      TEXT NOT NULL DEFAULT '',
    status      TEXT CHECK (status IN ('want', 'reading', 'read')),
    position    REAL NOT NULL DEFAULT 0,
    scale       REAL NOT NULL DEFAULT 1,
    facing      TEXT CHECK (facing IN ('spine', 'cover')),
    created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS book_images (
    id          TEXT PRIMARY KEY,
    book_id     TEXT NOT NULL REFERENCES books (id) ON DELETE CASCADE,
    user_id     TEXT NOT NULL,
    kind        TEXT NOT NULL CHECK (kind IN ('spine', 'cover', 'back')),
    image_path  TEXT NOT NULL,
    width       INTEGER NOT NULL,
    height      INTEGER NOT NULL,
    created_at  TEXT NOT NULL,
    UNIQUE (book_id, kind)
);

CREATE TABLE IF NOT EXISTS book_notes (
    id          TEXT PRIMARY KEY,
    book_id     TEXT NOT NULL REFERENCES books (id) ON DELETE CASCADE,
    user_id     TEXT NOT NULL,
    kind        TEXT NOT NULL CHECK (kind IN ('note', 'quote')),
    text        TEXT NOT NULL,
    page        INTEGER,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reading_sessions (
    id          TEXT PRIMARY KEY,
    user_id     TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    book_id     TEXT REFERENCES books (id) ON DELETE SET NULL,
    book_title  TEXT NOT NULL,
    book_author TEXT NOT NULL DEFAULT '',
    minutes     INTEGER NOT NULL CHECK (minutes IN (15, 30, 60)),
    tz_offset   INTEGER NOT NULL DEFAULT 0,
    started_at  TEXT NOT NULL,
    ends_at     TEXT NOT NULL,
    finished_at TEXT,
    status      TEXT NOT NULL CHECK (status IN ('active', 'completed', 'left')),
    seen        INTEGER NOT NULL DEFAULT 0
);
"""

INDEXES = """
CREATE INDEX IF NOT EXISTS books_user_position ON books (user_id, position);
CREATE INDEX IF NOT EXISTS images_path ON book_images (image_path);
CREATE INDEX IF NOT EXISTS notes_book ON book_notes (book_id, created_at);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id);
CREATE INDEX IF NOT EXISTS shelves_user ON shelves (user_id, position);
CREATE INDEX IF NOT EXISTS books_shelf ON books (shelf_id, position);
CREATE UNIQUE INDEX IF NOT EXISTS reading_one_active ON reading_sessions (user_id) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS reading_user_status ON reading_sessions (user_id, status, finished_at);
"""

USER_UPGRADES = [
    ("character", "TEXT NOT NULL DEFAULT 'flame'"),
    ("daily_goal", "INTEGER NOT NULL DEFAULT 20 CHECK (daily_goal IN (10, 15, 20, 30, 45, 60))"),
]
READING_UPGRADES = [("book_author", "TEXT NOT NULL DEFAULT ''")]

BOOK_UPGRADES = [
    ("scale", "REAL NOT NULL DEFAULT 1"),
    ("title", "TEXT NOT NULL DEFAULT ''"),
    ("author", "TEXT NOT NULL DEFAULT ''"),
    ("status", "TEXT CHECK (status IN ('want', 'reading', 'read'))"),
    ("position", "REAL NOT NULL DEFAULT 0"),
    ("shelf_id", "TEXT REFERENCES shelves (id)"),
    ("facing", "TEXT CHECK (facing IN ('spine', 'cover'))"),
]
MAX_SHELVES = 50

BOOK_FIELDS = ("title", "author", "scale", "facing")
BOOK_COLS = ("id", "user_id", "shelf_id", "title", "author", "status", "position", "scale", "facing", "created_at")
IMAGE_COLS = ("id", "book_id", "user_id", "kind", "image_path", "width", "height", "created_at")
NOTE_COLS = ("id", "book_id", "user_id", "kind", "text", "page", "created_at", "updated_at")

@contextmanager
def connect():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    try:
        with conn:
            yield conn
    finally:
        conn.close()

def init_db() -> None:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with connect() as conn:
        cols = {r["name"] for r in conn.execute("PRAGMA table_info(books)")}
        renumber = False
        if "image_path" in cols:
            conn.executescript("""
                ALTER TABLE books RENAME TO books_v1;
                DROP INDEX IF EXISTS books_user_created;
            """ + SCHEMA + """
                INSERT INTO books (id, user_id, created_at) SELECT id, user_id, created_at FROM books_v1;
                INSERT INTO book_images (id, book_id, user_id, kind, image_path, width, height, created_at)
                    SELECT id, id, user_id, type, image_path, width, height, created_at FROM books_v1;
                DROP TABLE books_v1;
            """)
            renumber = True
        else:
            conn.executescript(SCHEMA)
            for name, ddl in BOOK_UPGRADES:
                if cols and name not in cols:
                    conn.execute(f"ALTER TABLE books ADD COLUMN {name} {ddl}")
                    renumber |= name == "position"
        images_sql = conn.execute("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'book_images'").fetchone()
        if images_sql and "'back'" not in images_sql["sql"]:
            _rebuild_images(conn)
        user_cols = {r["name"] for r in conn.execute("PRAGMA table_info(users)")}
        for name, ddl in USER_UPGRADES:
            if name not in user_cols:
                conn.execute(f"ALTER TABLE users ADD COLUMN {name} {ddl}")
        reading_cols = {r["name"] for r in conn.execute("PRAGMA table_info(reading_sessions)")}
        for name, ddl in READING_UPGRADES:
            if name not in reading_cols:
                conn.execute(f"ALTER TABLE reading_sessions ADD COLUMN {name} {ddl}")
        session_cols = {r["name"] for r in conn.execute("PRAGMA table_info(sessions)")}
        if "last_seen_at" not in session_cols:
            conn.execute("ALTER TABLE sessions ADD COLUMN last_seen_at TEXT NOT NULL DEFAULT ''")
            conn.execute("UPDATE sessions SET last_seen_at = created_at")
        conn.execute("UPDATE users SET character = 'leopard' WHERE character = 'hedgehog'")
        for r in conn.execute("SELECT DISTINCT user_id FROM books WHERE shelf_id IS NULL").fetchall():
            conn.execute("UPDATE books SET shelf_id = ? WHERE user_id = ? AND shelf_id IS NULL",
                         (_default_shelf(conn, r["user_id"]), r["user_id"]))
        conn.execute("DROP INDEX IF EXISTS books_user_created")
        conn.executescript(INDEXES)
        if renumber:
            conn.execute("""
                UPDATE books SET position = (
                    SELECT COUNT(*) FROM books b2
                    WHERE b2.user_id = books.user_id AND b2.created_at < books.created_at)
            """)

def _rebuild_images(conn) -> None:
    start = SCHEMA.index("CREATE TABLE IF NOT EXISTS book_images")
    ddl = SCHEMA[start:SCHEMA.index(");", start) + 2]
    cols = ", ".join(IMAGE_COLS)
    conn.execute("ALTER TABLE book_images RENAME TO book_images_old")
    conn.execute("DROP INDEX IF EXISTS images_path")
    conn.execute(ddl)
    conn.execute(f"INSERT INTO book_images ({cols}) SELECT {cols} FROM book_images_old")
    conn.execute("DROP TABLE book_images_old")

def _insert(conn, table: str, cols: tuple, row: dict) -> None:
    conn.execute(
        f"INSERT INTO {table} ({', '.join(cols)}) VALUES ({', '.join('?' * len(cols))})",
        [row[c] for c in cols],
    )

def _row(r) -> dict | None:
    return dict(r) if r else None

USER_COLS = ("id", "email", "name", "picture", "password_hash", "google_sub", "created_at")

def create_user(user: dict) -> bool:
    try:
        with connect() as conn:
            _insert(conn, "users", USER_COLS, {"picture": "", "password_hash": None, "google_sub": None, **user})
        return True
    except sqlite3.IntegrityError:
        return False

def update_user(user_id: str, fields: dict) -> None:
    fields = {k: v for k, v in fields.items() if k in ("name", "character", "daily_goal")}
    if not fields:
        return
    with connect() as conn:
        conn.execute(
            f"UPDATE users SET {', '.join(f'{k} = ?' for k in fields)} WHERE id = ?", [*fields.values(), user_id]
        )

def set_password_hash(user_id: str, password_hash: str) -> None:
    with connect() as conn:
        conn.execute("UPDATE users SET password_hash = ? WHERE id = ?", (password_hash, user_id))

def get_user_by_google(sub: str) -> dict | None:
    with connect() as conn:
        return _row(conn.execute("SELECT * FROM users WHERE google_sub = ?", (sub,)).fetchone())

def link_google(user_id: str, sub: str, name: str, picture: str) -> None:
    with connect() as conn:
        conn.execute(
            "UPDATE users SET google_sub = ?, picture = ?, name = CASE WHEN name = '' THEN ? ELSE name END WHERE id = ?",
            (sub, picture, name, user_id),
        )

def get_user(user_id: str) -> dict | None:
    with connect() as conn:
        return _row(conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone())

def get_user_by_email(email: str) -> dict | None:
    with connect() as conn:
        return _row(conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone())

def count_users() -> int:
    with connect() as conn:
        return conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]

def claim_orphan_books(user_id: str) -> None:
    with connect() as conn:
        for table in ("books", "book_images", "book_notes"):
            conn.execute(f"UPDATE {table} SET user_id = ? WHERE user_id = 'default'", (user_id,))

def create_session(token_hash: str, user_id: str, now: str, expires_at: str, idle_cutoff: str) -> None:
    with connect() as conn:
        conn.execute("DELETE FROM sessions WHERE expires_at <= ? OR last_seen_at <= ?", (now, idle_cutoff))
        conn.execute(
            "INSERT INTO sessions (token_hash, user_id, created_at, last_seen_at, expires_at) VALUES (?, ?, ?, ?, ?)",
            (token_hash, user_id, now, now, expires_at),
        )

def session_user(token_hash: str, now: str, idle_cutoff: str, touch_before: str) -> str | None:
    with connect() as conn:
        r = conn.execute(
            "SELECT user_id, last_seen_at FROM sessions WHERE token_hash = ? AND expires_at > ? AND last_seen_at > ?",
            (token_hash, now, idle_cutoff),
        ).fetchone()
        if not r:
            conn.execute("DELETE FROM sessions WHERE token_hash = ?", (token_hash,))
            return None
        if r["last_seen_at"] < touch_before:
            conn.execute("UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?", (now, token_hash))
    return r["user_id"]

def delete_session(token_hash: str) -> None:
    with connect() as conn:
        conn.execute("DELETE FROM sessions WHERE token_hash = ?", (token_hash,))

def count_sessions(user_id: str, now: str, idle_cutoff: str) -> int:
    with connect() as conn:
        return conn.execute(
            "SELECT COUNT(*) FROM sessions WHERE user_id = ? AND expires_at > ? AND last_seen_at > ?",
            (user_id, now, idle_cutoff),
        ).fetchone()[0]

def delete_other_sessions(user_id: str, keep_hash: str) -> int:
    with connect() as conn:
        return conn.execute("DELETE FROM sessions WHERE user_id = ? AND token_hash != ?", (user_id, keep_hash)).rowcount

def _with_images(conn, books: list[dict]) -> list[dict]:
    by_id = {b["id"]: {**b, "images": {}} for b in books}
    if by_id:
        marks = ", ".join("?" * len(by_id))
        for r in conn.execute(f"SELECT * FROM book_images WHERE book_id IN ({marks})", list(by_id)):
            by_id[r["book_id"]]["images"][r["kind"]] = dict(r)
        for r in conn.execute(
            f"SELECT book_id, COUNT(*) n FROM book_notes WHERE book_id IN ({marks}) GROUP BY book_id", list(by_id)
        ):
            by_id[r["book_id"]]["notes_count"] = r["n"]
    return [{"notes_count": 0, **b} for b in by_id.values()]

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
            "SELECT * FROM book_images WHERE book_id = ? AND kind = ?", (image["book_id"], image["kind"])
        ).fetchone()
        if old:
            conn.execute("DELETE FROM book_images WHERE id = ?", (old["id"],))
        _insert(conn, "book_images", IMAGE_COLS, image)
    return _row(old)

def image_owned(user_id: str, image_path: str) -> bool:
    with connect() as conn:
        return conn.execute(
            "SELECT 1 FROM book_images WHERE image_path = ? AND user_id = ?", (image_path, user_id)
        ).fetchone() is not None

def list_books(user_id: str) -> list[dict]:
    with connect() as conn:
        rows = conn.execute(
            "SELECT * FROM books WHERE user_id = ? ORDER BY position, created_at", (user_id,)
        ).fetchall()
        return _with_images(conn, [dict(r) for r in rows])

def get_book(user_id: str, book_id: str) -> dict | None:
    with connect() as conn:
        row = conn.execute(
            "SELECT * FROM books WHERE user_id = ? AND id = ?", (user_id, book_id)
        ).fetchone()
        return _with_images(conn, [dict(row)])[0] if row else None

def update_book(user_id: str, book_id: str, fields: dict) -> None:
    fields = {k: v for k, v in fields.items() if k in BOOK_FIELDS}
    if not fields:
        return
    with connect() as conn:
        conn.execute(
            f"UPDATE books SET {', '.join(f'{k} = ?' for k in fields)} WHERE user_id = ? AND id = ?",
            [*fields.values(), user_id, book_id],
        )

def move_book(user_id: str, book_id: str, shelf_id: str) -> bool:
    with connect() as conn:
        if not _shelf_owned(conn, user_id, shelf_id):
            return False
        current = conn.execute("SELECT shelf_id FROM books WHERE user_id = ? AND id = ?", (user_id, book_id)).fetchone()
        if current and current["shelf_id"] != shelf_id:
            conn.execute(
                "UPDATE books SET shelf_id = ?, position = ? WHERE user_id = ? AND id = ?",
                (shelf_id, _next_position(conn, shelf_id), user_id, book_id),
            )
    return True

class LayoutMismatch(Exception):
    pass

class LastShelf(Exception):
    pass

def _shelf_owned(conn, user_id: str, shelf_id: str) -> bool:
    return conn.execute("SELECT 1 FROM shelves WHERE id = ? AND user_id = ?", (shelf_id, user_id)).fetchone() is not None

def _next_position(conn, shelf_id: str) -> float:
    return conn.execute("SELECT COALESCE(MAX(position), -1) + 1 FROM books WHERE shelf_id = ?", (shelf_id,)).fetchone()[0]

def _default_shelf(conn, user_id: str) -> str:
    row = conn.execute(
        "SELECT id FROM shelves WHERE user_id = ? ORDER BY position, created_at LIMIT 1", (user_id,)
    ).fetchone()
    if row:
        return row["id"]
    shelf_id = str(uuid.uuid4())
    conn.execute(
        "INSERT INTO shelves (id, user_id, name, position, created_at) VALUES (?, ?, '', 0, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))",
        (shelf_id, user_id),
    )
    return shelf_id

def list_shelves(user_id: str) -> list[dict]:
    with connect() as conn:
        _default_shelf(conn, user_id)
        rows = conn.execute(
            "SELECT id, name, position FROM shelves WHERE user_id = ? ORDER BY position, created_at", (user_id,)
        ).fetchall()
        return [dict(r) for r in rows]

def create_shelf(user_id: str, shelf_id: str, name: str, created_at: str) -> dict | None:
    with connect() as conn:
        _default_shelf(conn, user_id)
        stats = conn.execute(
            "SELECT COUNT(*) n, COALESCE(MAX(position), -1) + 1 next FROM shelves WHERE user_id = ?", (user_id,)
        ).fetchone()
        if stats["n"] >= MAX_SHELVES:
            return None
        conn.execute(
            "INSERT INTO shelves (id, user_id, name, position, created_at) VALUES (?, ?, ?, ?, ?)",
            (shelf_id, user_id, name, stats["next"], created_at),
        )
        return {"id": shelf_id, "name": name, "position": stats["next"]}

def rename_shelf(user_id: str, shelf_id: str, name: str) -> bool:
    with connect() as conn:
        return conn.execute(
            "UPDATE shelves SET name = ? WHERE id = ? AND user_id = ?", (name, shelf_id, user_id)
        ).rowcount == 1

def delete_shelf(user_id: str, shelf_id: str) -> bool:
    with connect() as conn:
        ids = [r["id"] for r in conn.execute(
            "SELECT id FROM shelves WHERE user_id = ? ORDER BY position, created_at", (user_id,)
        )]
        if shelf_id not in ids:
            return False
        if len(ids) == 1:
            raise LastShelf
        target = next(i for i in ids if i != shelf_id)
        start = _next_position(conn, target)
        moved = conn.execute(
            "SELECT id FROM books WHERE user_id = ? AND shelf_id = ? ORDER BY position, created_at", (user_id, shelf_id)
        ).fetchall()
        conn.executemany(
            "UPDATE books SET shelf_id = ?, position = ? WHERE id = ?",
            [(target, start + i, r["id"]) for i, r in enumerate(moved)],
        )
        conn.execute("DELETE FROM shelves WHERE id = ? AND user_id = ?", (shelf_id, user_id))
    return True

def set_layout(user_id: str, layout: list[tuple[str, list[str]]]) -> None:
    shelf_ids = [s for s, _ in layout]
    book_ids = [b for _, books in layout for b in books]
    if len(set(shelf_ids)) != len(shelf_ids) or len(set(book_ids)) != len(book_ids):
        raise LayoutMismatch
    with connect() as conn:
        own_shelves = {r["id"] for r in conn.execute("SELECT id FROM shelves WHERE user_id = ?", (user_id,))}
        own_books = {r["id"] for r in conn.execute("SELECT id FROM books WHERE user_id = ?", (user_id,))}
        if own_shelves != set(shelf_ids) or own_books != set(book_ids):
            raise LayoutMismatch
        conn.executemany(
            "UPDATE shelves SET position = ? WHERE id = ? AND user_id = ?",
            [(i, s, user_id) for i, s in enumerate(shelf_ids)],
        )
        conn.executemany(
            "UPDATE books SET shelf_id = ?, position = ? WHERE id = ? AND user_id = ?",
            [(s, i, b, user_id) for s, books in layout for i, b in enumerate(books)],
        )

def delete_book(user_id: str, book_id: str) -> None:
    with connect() as conn:
        conn.execute("DELETE FROM books WHERE user_id = ? AND id = ?", (user_id, book_id))

def list_notes(user_id: str, book_id: str) -> list[dict]:
    with connect() as conn:
        rows = conn.execute(
            "SELECT * FROM book_notes WHERE user_id = ? AND book_id = ? ORDER BY created_at DESC",
            (user_id, book_id),
        ).fetchall()
    return [dict(r) for r in rows]

def create_note(note: dict) -> None:
    with connect() as conn:
        _insert(conn, "book_notes", NOTE_COLS, note)

def get_note(user_id: str, note_id: str) -> dict | None:
    with connect() as conn:
        return _row(conn.execute(
            "SELECT * FROM book_notes WHERE user_id = ? AND id = ?", (user_id, note_id)
        ).fetchone())

def update_note(user_id: str, note_id: str, fields: dict) -> None:
    fields = {k: v for k, v in fields.items() if k in ("kind", "text", "page", "updated_at")}
    with connect() as conn:
        conn.execute(
            f"UPDATE book_notes SET {', '.join(f'{k} = ?' for k in fields)} WHERE user_id = ? AND id = ?",
            [*fields.values(), user_id, note_id],
        )

def list_all_notes(user_id: str) -> list[dict]:
    with connect() as conn:
        rows = conn.execute(
            "SELECT * FROM book_notes WHERE user_id = ? ORDER BY created_at DESC", (user_id,)
        ).fetchall()
    return [dict(r) for r in rows]

def delete_note(user_id: str, note_id: str) -> None:
    with connect() as conn:
        conn.execute("DELETE FROM book_notes WHERE user_id = ? AND id = ?", (user_id, note_id))

READING_COLS = ("id", "user_id", "book_id", "book_title", "book_author", "minutes", "tz_offset", "started_at", "ends_at", "status")

def start_reading(row: dict) -> bool:
    try:
        with connect() as conn:
            _insert(conn, "reading_sessions", READING_COLS, {**row, "status": "active"})
        return True
    except sqlite3.IntegrityError:
        return False

def end_reading(session_id: str, status: str, finished_at: str) -> bool:
    with connect() as conn:
        cur = conn.execute(
            "UPDATE reading_sessions SET status = ?, finished_at = ? WHERE id = ? AND status = 'active'",
            (status, finished_at, session_id),
        )
    return cur.rowcount == 1

def active_readings() -> list[dict]:
    with connect() as conn:
        rows = conn.execute("""
            SELECT r.*, u.name AS user_name, u.character AS user_character
            FROM reading_sessions r JOIN users u ON u.id = r.user_id
            WHERE r.status = 'active' ORDER BY r.started_at
        """).fetchall()
    return [dict(r) for r in rows]

def unseen_completed(user_id: str) -> list[dict]:
    with connect() as conn:
        rows = conn.execute(
            "SELECT * FROM reading_sessions WHERE user_id = ? AND status = 'completed' AND seen = 0 "
            "ORDER BY finished_at DESC LIMIT 3",
            (user_id,),
        ).fetchall()
    return [dict(r) for r in rows]

def mark_seen(user_id: str, session_id: str) -> None:
    with connect() as conn:
        conn.execute("UPDATE reading_sessions SET seen = 1 WHERE user_id = ? AND id = ?", (user_id, session_id))

def completed_times(user_id: str, limit: int = 400) -> list[str]:
    with connect() as conn:
        rows = conn.execute(
            "SELECT finished_at FROM reading_sessions WHERE user_id = ? AND status = 'completed' "
            "ORDER BY finished_at DESC LIMIT ?",
            (user_id, limit),
        ).fetchall()
    return [r[0] for r in rows]

def completed_since(user_id: str, since: str) -> list[tuple[str, int]]:
    with connect() as conn:
        rows = conn.execute(
            "SELECT finished_at, minutes FROM reading_sessions WHERE user_id = ? AND status = 'completed' AND finished_at >= ?",
            (user_id, since),
        ).fetchall()
    return [(r[0], r[1]) for r in rows]

def reading_totals(user_id: str) -> dict:
    with connect() as conn:
        r = conn.execute(
            "SELECT COUNT(*) AS sessions, COALESCE(SUM(minutes), 0) AS minutes FROM reading_sessions "
            "WHERE user_id = ? AND status = 'completed'",
            (user_id,),
        ).fetchone()
    return dict(r)
