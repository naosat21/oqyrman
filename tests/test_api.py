"""API tests. They need an empty PostgreSQL database of their own:

    TEST_DATABASE_URL=postgresql://... python -m unittest discover -s tests
"""
import io
import json
import os
import sys
import tempfile
import unittest
import uuid
import zipfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

if not os.environ.get("TEST_DATABASE_URL"):
    raise unittest.SkipTest("TEST_DATABASE_URL is not set")
os.environ["DATABASE_URL"] = os.environ["TEST_DATABASE_URL"]
os.environ["DATA_DIR"] = tempfile.mkdtemp(prefix="oqyrman-test-")
os.environ["MAX_PDF_MB"] = "1"
os.environ["PDF_QUOTA_MB"] = "2"
os.environ.pop("GOOGLE_CLIENT_ID", None)
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi.testclient import TestClient  # noqa: E402
from PIL import Image  # noqa: E402

import account  # noqa: E402
import auth  # noqa: E402
import db  # noqa: E402
import storage  # noqa: E402
from main import app  # noqa: E402

PASSWORD = "Zv9!kuTam-31"
PDF = b"%PDF-1.4\n" + b"0123456789" * 500 + b"\n%%EOF"
root = TestClient(app)


def setUpModule():
    auth.ip_signups.limit = 10_000
    root.__enter__()


def tearDownModule():
    root.__exit__(None, None, None)


def picture(fmt="PNG"):
    out = io.BytesIO()
    Image.new("RGB", (60, 90), "teal").save(out, fmt)
    return out.getvalue()


class Base(unittest.TestCase):
    def user(self, name="Тест"):
        c = TestClient(app)
        c.portal = root.portal
        c.email = f"{uuid.uuid4().hex}@example.com"
        r = c.post("/auth/register", json={"email": c.email, "password": PASSWORD, "name": name})
        self.assertEqual(r.status_code, 201, r.text)
        c.id = r.json()["id"]
        return c

    def book(self, c, **fields):
        r = c.post("/books", data={"type": "cover"}, files={"image": ("a.png", picture(), "image/png")})
        self.assertEqual(r.status_code, 201, r.text)
        if fields:
            r = c.patch(f"/books/{r.json()['id']}", json=fields)
            self.assertEqual(r.status_code, 200, r.text)
        return r.json()

    def upload(self, c, book, body=PDF, kind="application/pdf"):
        return c.put(f"/books/{book['id']}/file", content=body, headers={"Content-Type": kind})

    def session(self, user_id, days_ago):
        when = (datetime.now(timezone.utc) - timedelta(days=days_ago)).isoformat(timespec="milliseconds")
        with db.connect() as conn:
            conn.execute(
                "INSERT INTO reading_sessions (id, user_id, book_title, minutes, started_at, ends_at, finished_at, status) "
                "VALUES (%s, %s, 'x', 15, %s, %s, %s, 'completed')", (str(uuid.uuid4()), user_id, when, when, when))


class Pdf(Base):
    def test_upload_read_replace_and_delete(self):
        c = self.user()
        book = self.book(c)
        self.assertIsNone(book["pdf"])
        r = self.upload(c, book)
        self.assertEqual(r.json()["pdf"], {"size": len(PDF)})
        r = c.get(f"/books/{book['id']}/file")
        self.assertEqual(r.content, PDF)
        self.assertEqual(r.headers["cache-control"], "private, no-store")
        self.assertIn("attachment", r.headers["content-disposition"])
        self.assertIn("sandbox", r.headers["content-security-policy"])
        self.assertEqual(r.headers["x-content-type-options"], "nosniff")
        self.assertEqual(c.patch(f"/books/{book['id']}", json={"page": 4, "pages": 9}).json()["page"], 4)
        folder = storage.UPLOAD_DIR / "files" / c.id
        self.assertIsNone(self.upload(c, book, PDF + b"2").json()["page"])
        self.assertEqual(len(list(folder.iterdir())), 1)
        self.assertEqual(c.delete(f"/books/{book['id']}/file").status_code, 204)
        self.assertEqual(list(folder.iterdir()), [])
        self.upload(c, book)
        c.delete(f"/books/{book['id']}")
        self.assertEqual(list(folder.iterdir()), [])

    def test_other_people_cannot_touch_it(self):
        c, stranger, anonymous = self.user(), self.user(), TestClient(app)
        book = self.book(c)
        self.upload(c, book)
        url = f"/books/{book['id']}/file"
        self.assertEqual(stranger.get(url).status_code, 404)
        self.assertEqual(stranger.delete(url).status_code, 404)
        self.assertEqual(self.upload(stranger, book).status_code, 404)
        self.assertEqual(anonymous.get(url).status_code, 401)
        with db.connect() as conn:
            key = conn.execute("SELECT path FROM book_files WHERE book_id = %s", (book["id"],)).fetchone()["path"]
        self.assertEqual(c.get("/uploads/" + key).status_code, 404)

    def test_bad_files_are_refused_and_leave_nothing(self):
        c = self.user()
        book = self.book(c)
        self.assertEqual(self.upload(c, book, b"<html><script>alert(1)</script>").status_code, 415)
        self.assertEqual(self.upload(c, book, b"%PD").status_code, 415)
        self.assertEqual(self.upload(c, book, b"").status_code, 415)
        self.assertEqual(self.upload(c, book, PDF, "text/html").status_code, 415)
        self.assertEqual(self.upload(c, book, b"%PDF-" + b"x" * storage.MAX_PDF_BYTES).status_code, 413)
        self.assertEqual(self.upload(c, book, iter([b"%PDF-"] + [b"x" * 300_000] * 4)).status_code, 413)
        self.assertEqual(list(storage.TEMP_DIR.iterdir()), [])
        self.assertFalse((storage.UPLOAD_DIR / "files" / c.id).exists())

    def test_quota(self):
        c = self.user()
        body = b"%PDF-" + b"x" * 900_000
        self.assertEqual(self.upload(c, self.book(c), body).status_code, 200)
        self.assertEqual(self.upload(c, self.book(c), body).status_code, 200)
        self.assertEqual(self.upload(c, self.book(c), body).status_code, 413)

    def test_ranges(self):
        c = self.user()
        book = self.book(c)
        self.upload(c, book)
        r = c.get(f"/books/{book['id']}/file", headers={"Range": "bytes=0-4"})
        self.assertEqual((r.status_code, r.content), (206, b"%PDF-"))
        r = c.get(f"/books/{book['id']}/file", headers={"Range": "bytes=" + ",".join(["0-1"] * 2000)})
        self.assertEqual((r.status_code, len(r.content)), (200, len(PDF)))


class Rewards(Base):
    def item(self, c, key):
        return next(i for i in c.get("/rewards").json()["items"] if i["id"] == key)

    def test_earning_and_wearing(self):
        c = self.user()
        self.assertFalse(self.item(c, "pin")["earned"])
        self.assertEqual(c.put("/rewards/gear", json={"items": ["pin"]}).status_code, 403)
        book = self.book(c, status="read")
        pin = self.item(c, "pin")
        self.assertTrue(pin["earned"] and pin["fresh"])
        self.assertFalse(self.item(c, "pin")["fresh"])
        c.patch(f"/books/{book['id']}", json={"status": None})
        self.assertTrue(self.item(c, "pin")["earned"])
        self.assertEqual(c.put("/rewards/gear", json={"items": ["pin"]}).json(), {"gear": ["pin"]})
        for days in range(10, 18):
            self.session(c.id, days)
        r = c.get("/rewards").json()
        self.assertEqual((r["best_streak"], r["streak"]), (8, 0))
        self.assertEqual(c.put("/rewards/gear", json={"items": ["pin", "medal"]}).status_code, 422)
        self.assertEqual(c.put("/rewards/gear", json={"items": ["pin", "pin"]}).status_code, 422)
        self.assertEqual(c.put("/rewards/gear", json={"items": ["sword"]}).status_code, 422)
        self.assertEqual(c.put("/rewards/gear", json={"items": ["medal", "takiya"]}).status_code, 200)

    def test_gear_is_visible_in_the_hall(self):
        a, b = self.user("A"), self.user("B")
        book = self.book(a, status="read", title="Абай жолы")
        a.get("/rewards")
        a.put("/rewards/gear", json={"items": ["pin"]})
        with a.websocket_connect("/ws/hall") as wa, b.websocket_connect("/ws/hall") as wb:
            self.wait(wa, "room"), self.wait(wb, "room")
            wa.send_json({"type": "sit", "book_id": book["id"], "minutes": 15})
            self.assertEqual(self.wait(wb, "join")["reader"]["gear"], ["pin"])
            a.put("/rewards/gear", json={"items": []})
            self.assertEqual(self.wait(wb, "gear")["gear"], [])

    def wait(self, ws, kind):
        for _ in range(30):
            message = ws.receive_json()
            if message["type"] == kind:
                return message
        self.fail(f"no {kind} message")


class Account(Base):
    def test_export(self):
        c, other = self.user(), self.user()
        self.book(other, title="Чужая")
        book = self.book(c, title="Моя")
        self.upload(c, book)
        c.post(f"/books/{book['id']}/notes", json={"kind": "quote", "text": "=1+1"})
        r = c.post("/account/export")
        self.assertEqual(r.status_code, 200, r.text[:200])
        archive = zipfile.ZipFile(io.BytesIO(r.content))
        raw = archive.read("data.json").decode()
        data = json.loads(raw)
        self.assertEqual([b["title"] for b in data["books"]], ["Моя"])
        self.assertEqual(data["profile"]["email"], c.email)
        for secret in ("password_hash", "scrypt", "token", "p256dh", "Чужая", other.email):
            self.assertNotIn(secret, raw)
        self.assertEqual(archive.read(f"pdf/{book['id']}.pdf"), PDF)
        self.assertIn(f"photos/{book['id']}/cover.webp", archive.namelist())
        self.assertIn("'=1+1", archive.read("notes.csv").decode("utf-8-sig"))
        self.assertEqual(list(storage.TEMP_DIR.iterdir()), [])
        self.assertEqual(TestClient(app).post("/account/export").status_code, 401)

    def test_delete_needs_the_password(self):
        c = self.user()
        for body in ({}, {"password": "wrong"}, {"email": c.email}):
            self.assertEqual(c.post("/account/delete", json=body).status_code, 400)
        self.assertEqual(c.get("/auth/me").status_code, 200)
        r = c.post("/account/delete", json={"password": PASSWORD}, headers={"Origin": "https://evil.example"})
        self.assertEqual(r.status_code, 403)
        for _ in range(3):
            c.post("/account/delete", json={"password": "wrong"})
        self.assertEqual(c.post("/account/delete", json={"password": PASSWORD}).status_code, 429)

    def test_delete_removes_everything_and_keeps_shared_clubs(self):
        c, friend = self.user(), self.user()
        shared = c.post("/clubs", json={"name": "Общий"}).json()
        c.post("/clubs", json={"name": "Личный"})
        friend.post("/clubs/join", json={"code": shared["invite"]})
        book = self.book(c, title="Моя", status="read")
        self.upload(c, book)
        c.get("/rewards")
        self.session(c.id, 0)
        with c.websocket_connect("/ws/hall") as ws:
            ws.send_json({"type": "sit", "book_id": book["id"], "minutes": 15})
            while ws.receive_json()["type"] != "join":
                pass
            self.assertEqual(c.post("/account/delete", json={"password": PASSWORD}).status_code, 204)
        self.assertEqual(c.get("/auth/me").status_code, 401)
        self.assertEqual(c.post("/auth/login", json={"email": c.email, "password": PASSWORD}).status_code, 401)
        self.assertEqual([p for p in storage.UPLOAD_DIR.rglob("*") if p.is_file() and c.id in str(p)], [])
        with db.connect() as conn:
            tables = conn.execute(
                "SELECT table_name AS t FROM information_schema.columns WHERE column_name = 'user_id' AND table_schema = 'public'"
            ).fetchall()
            self.assertGreaterEqual(len(tables), 10)
            for row in tables:
                n = conn.execute(f"SELECT COUNT(*) AS n FROM {row['t']} WHERE user_id = %s", (c.id,)).fetchone()["n"]
                self.assertEqual(n, 0, row["t"])
        clubs = friend.get("/clubs").json()
        self.assertEqual([(k["name"], k["role"]) for k in clubs], [("Общий", "owner")])

    def test_google_accounts_need_a_fresh_login(self):
        c = self.user()
        with db.connect() as conn:
            conn.execute("UPDATE users SET password_hash = NULL WHERE id = %s", (c.id,))
            old = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat(timespec="milliseconds")
            conn.execute("UPDATE sessions SET created_at = %s WHERE user_id = %s", (old, c.id))
        self.assertEqual(c.get("/auth/me").json()["delete_with"], "email")
        self.assertEqual(c.post("/account/delete", json={"email": "a@example.com"}).status_code, 400)
        self.assertEqual(c.post("/account/delete", json={"email": c.email}).status_code, 403)
        with db.connect() as conn:
            conn.execute("UPDATE sessions SET created_at = %s WHERE user_id = %s", (datetime.now(timezone.utc).isoformat(), c.id))
        self.assertEqual(c.post("/account/delete", json={"email": c.email}).status_code, 204)


class Uploads(Base):
    def test_only_listed_image_formats_are_parsed(self):
        c = self.user()
        for fmt, status in (("GIF", 415), ("TIFF", 415), ("WEBP", 201), ("JPEG", 201)):
            r = c.post("/books", data={"type": "cover"}, files={"image": ("a.png", picture(fmt), "image/png")})
            self.assertEqual(r.status_code, status, fmt)

    def test_static_types(self):
        for path in ("/js/core.js", "/vendor/pdfjs/pdf.min.mjs"):
            self.assertIn("text/javascript", root.get(path).headers["content-type"])


if __name__ == "__main__":
    unittest.main()
