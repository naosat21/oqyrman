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
        self.assertEqual(r.json()["pdf"], {"size": len(PDF), "format": "pdf"})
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
        self.assertEqual(archive.read(f"books/{book['id']}.pdf"), PDF)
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


def epub(names=("mimetype", "META-INF/container.xml", "a.xhtml"), body=b"x"):
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for name in names:
            z.writestr(name, body)
    return out.getvalue()


class TextBooks(Base):
    def test_epub_and_fb2(self):
        c = self.user()
        book = self.book(c)
        body = epub()
        r = self.upload(c, book, body, "application/epub+zip")
        self.assertEqual((r.status_code, r.json()["pdf"]), (200, {"size": len(body), "format": "epub"}), r.text)
        self.assertEqual(c.get(f"/books/{book['id']}/file").content, body)
        fb2 = b'\xef\xbb\xbf<?xml version="1.0" encoding="utf-8"?><FictionBook><body/></FictionBook>'
        r = self.upload(c, book, fb2, "application/x-fictionbook+xml")
        self.assertEqual(r.json()["pdf"]["format"], "fb2")
        got = c.get(f"/books/{book['id']}/file")
        self.assertEqual((got.content, got.headers["content-type"]), (fb2, "application/octet-stream"))
        self.assertIn("sandbox", got.headers["content-security-policy"])
        self.assertEqual(len([p for p in (storage.UPLOAD_DIR / "files" / c.id).iterdir()]), 1)

    def test_wrong_content_is_refused(self):
        c = self.user()
        book = self.book(c)
        for body, kind in (
            (epub(("a.txt",)), "application/epub+zip"), (b"PK\x03\x04garbage", "application/epub+zip"), (PDF, "application/epub+zip"),
            (b"<html><script>1</script></html>", "application/x-fictionbook+xml"), (b"<?xml version='1.0'?><svg/>", "application/x-fictionbook+xml"),
            (b"", "application/x-fictionbook+xml"), (epub(), "application/zip"),
        ):
            self.assertEqual(self.upload(c, book, body, kind).status_code, 415, (kind, body[:20]))
        bomb = epub(("META-INF/container.xml", "a", "b", "c"), b"0" * 41 * storage.MB)
        self.assertEqual(self.upload(c, book, bomb, "application/epub+zip").status_code, 413)
        self.assertEqual(list(storage.TEMP_DIR.iterdir()), [])


class Together(Base):
    def test_progress_and_spoilers(self):
        a, b, stranger = self.user("A"), self.user("B"), self.user("C")
        club = a.post("/clubs", json={"name": "Клуб"}).json()
        b.post("/clubs/join", json={"code": club["invite"]})
        mine, his = self.book(a, title="Абай жолы"), self.book(b)
        a.patch(f"/books/{mine['id']}", json={"page": 30, "pages": 100})
        r = a.post(f"/clubs/{club['id']}/reads", json={"title": "Абай жолы", "book_id": mine["id"]})
        self.assertEqual(r.status_code, 201, r.text)
        url = f"/clubs/reads/{r.json()['id']}"
        self.assertEqual(b.post(url + "/posts", json={"text": "рано"}).status_code, 409)
        self.assertEqual(b.put(url + "/me", json={"book_id": mine["id"]}).status_code, 404)
        self.assertEqual(b.put(url + "/me", json={"book_id": his["id"]}).status_code, 200)
        self.assertEqual(a.post(url + "/posts", json={"text": "Тайна раскрыта"}).status_code, 201)
        for r in (b.get(url), b.get("/clubs/reads"), b.put(url + "/me", json={"percent": 29.9})):
            self.assertNotIn("Тайна", r.text)
            self.assertNotIn(mine["id"], r.text)
        self.assertTrue(b.get(url).json()["posts"][0]["hidden"])
        b.patch(f"/books/{his['id']}", json={"page": 61, "pages": 200})
        seen = b.get(url).json()
        self.assertEqual((seen["posts"][0]["text"], [r["percent"] for r in seen["readers"]]), ("Тайна раскрыта", [30.5, 30.0]))
        post = seen["posts"][0]["id"]
        self.assertEqual(b.delete(f"{url}/posts/{post}").status_code, 404)
        self.assertEqual(b.delete(url).status_code, 403)
        for r in (stranger.get(url), stranger.put(url + "/me", json={}), stranger.post(url + "/posts", json={"text": "x"}), stranger.delete(url),
                  stranger.post(f"/clubs/{club['id']}/reads", json={"title": "x"})):
            self.assertEqual(r.status_code, 404)
        a.delete(f"/clubs/{club['id']}/members/{b.id}")
        self.assertEqual(b.get(url).status_code, 404)
        self.assertEqual([r["name"] for r in a.get(url).json()["readers"]], ["A"])
        self.assertEqual(a.delete(url).status_code, 204)


class Home(Rewards):
    test_earning_and_wearing = test_gear_is_visible_in_the_hall = None

    def test_furniture_must_be_earned(self):
        c = self.user()
        home = c.get("/home").json()
        self.assertTrue(home["items"])
        place = lambda *kinds: {"wall": "sky", "floor": "oak", "items": [{"item": k, "x": 0, "z": 0} for k in kinds]}
        self.assertEqual(c.put("/home", json=place("armchair")).status_code, 403)
        self.assertEqual(c.put("/home", json=place("desk", "desk")).status_code, 422)
        self.assertEqual(c.put("/home", json={**place(), "items": [{"item": "desk", "x": 90, "z": 0}]}).status_code, 422)
        self.book(c, status="read")
        self.assertTrue(next(i for i in c.get("/home").json()["catalog"] if i["id"] == "armchair")["earned"])
        self.assertEqual(c.put("/home", json=place("armchair", "desk")).status_code, 204)
        self.assertEqual([i["item"] for i in c.get("/home").json()["items"]], ["armchair", "desk"])
        self.assertEqual(c.put("/rewards/gear", json={"items": ["armchair"]}).status_code, 422)

    def test_guests_come_by_link_only(self):
        a, b = self.user("A"), self.user("B")
        code = a.post("/home/invite").json()["code"]
        room = b.get(f"/home/visit/{code}").json()
        self.assertEqual((room["name"], room["mine"]), ("A", False))
        self.assertEqual(b.get("/home/visit/" + "x" * 16).status_code, 404)
        with a.websocket_connect("/ws/hall") as wa, b.websocket_connect("/ws/hall") as wb:
            self.wait(wa, "room"), self.wait(wb, "room")
            wa.send_json({"type": "view", "room": 0, "home": "me"})
            wb.send_json({"type": "view", "room": 0, "home": code})
            self.assertEqual(self.wait(wa, "room")["club"], self.wait(wb, "room")["club"])
            wb.send_json({"type": "walk", "x": 1, "z": 1, "yaw": 0})
            self.assertEqual(self.wait(wa, "walk")["name"], "B")
            wb.send_json({"type": "sit", "book_id": self.book(b)["id"], "minutes": 15})
            self.assertEqual(self.wait(wb, "error")["message"], "Читать можно в зале")
            a.put("/home", json={"wall": "rose", "floor": "tile", "items": []})
            self.wait(wb, "home_changed")
            self.assertEqual(a.delete("/home/invite").status_code, 204)
            self.wait(wb, "home_closed")
            self.assertIsNone(self.wait(wb, "room")["club"])
            wb.send_json({"type": "view", "room": 0, "home": code})
            self.wait(wb, "home_closed")
        self.assertEqual(b.get(f"/home/visit/{code}").status_code, 404)


class Recap(Base):
    def test_month_and_year(self):
        c = self.user()
        now = datetime.now(timezone.utc)
        book = self.book(c, title="Кочевники", author="Есенберлин")
        url = f"/books/{book['id']}"
        for page in (3, 10, 5, 300, 305):
            c.patch(url, json={"page": page, "pages": 400})
        c.patch(url, json={"status": "read"})
        self.session(c.id, 0)
        month = c.get("/recap", params={"at": f"{now:%Y-%m}"}).json()
        self.assertEqual((month["pages"], [b["title"] for b in month["finished"]], month["active_days"]), (15, ["Кочевники"], 1))
        self.assertGreater(month["minutes"], 0)
        year = c.get("/recap", params={"at": f"{now:%Y}"}).json()
        self.assertEqual((len(year["bars"]), sum(year["bars"])), (12, month["minutes"]))
        self.assertEqual(c.get("/recap", params={"at": "2020"}).json()["minutes"], 0)
        self.assertEqual(c.get("/recap", params={"at": "2020-13"}).status_code, 422)
        c.patch(url, json={"status": "reading"})
        self.assertEqual(c.get("/recap", params={"at": f"{now:%Y}"}).json()["finished"], [])

    def test_welcome_is_shown_once(self):
        c = self.user()
        self.assertFalse(c.get("/auth/me").json()["welcomed"])
        self.assertTrue(c.patch("/auth/me", json={"welcomed": True}).json()["welcomed"])


if __name__ == "__main__":
    unittest.main()
