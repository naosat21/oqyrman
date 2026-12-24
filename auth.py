import hashlib
import hmac
import json
import os
import re
import secrets
import urllib.error
import urllib.parse
import urllib.request
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, BackgroundTasks, Cookie, HTTPException, Query, Request, Response

import db
import mailer
from ratelimit import RateLimiter
from storage import MAX_PDF_BYTES, MB
from schemas import (
    Credentials, GoogleCredential, PasswordChange, PasswordReset, PasswordResetRequest, ProfilePatch, Registration,
    contains_identity,
)

OPERATOR = os.environ.get("DATA_OPERATOR", "").strip()[:300]  # who answers for personal data, shown in the class rules
GOOGLE_CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID", "").strip()
GOOGLE_ISSUERS = {"accounts.google.com", "https://accounts.google.com"}
COOKIE = "shelf_session"
SESSION_DAYS = 30
SESSION_IDLE = timedelta(minutes=30)
SESSION_TOUCH = timedelta(minutes=1)
PICTURE_RE = re.compile(r"^https://[a-z0-9.-]+\.googleusercontent\.com/[A-Za-z0-9_\-./=~%]+$")
SCRYPT_N, SCRYPT_R, SCRYPT_P = 2**15, 8, 1
SCRYPT_MAXMEM = 64 * 1024 * 1024
RESET_TTL = timedelta(minutes=30)
RESET_INVALID = "Ссылка для сброса пароля недействительна или устарела"

router = APIRouter(prefix="/auth")
email_fails = RateLimiter(limit=8, window=15 * 60)
ip_fails = RateLimiter(limit=30, window=15 * 60)
ip_signups = RateLimiter(limit=60, window=60 * 60)  # a whole class signs up from one school address
password_fails = RateLimiter(limit=5, window=15 * 60)
reset_ip_requests = RateLimiter(limit=5, window=60 * 60)
reset_email_requests = RateLimiter(limit=3, window=60 * 60)
reset_fails = RateLimiter(limit=10, window=15 * 60)

def _now() -> datetime:
    return datetime.now(timezone.utc)

def _iso(dt: datetime) -> str:
    return dt.isoformat(timespec="milliseconds")

def _scrypt(password: str, salt: bytes, n: int, r: int, p: int) -> bytes:
    return hashlib.scrypt(password.encode(), salt=salt, n=n, r=r, p=p, dklen=32, maxmem=SCRYPT_MAXMEM)

def hash_password(password: str) -> str:
    salt = os.urandom(16)
    digest = _scrypt(password, salt, SCRYPT_N, SCRYPT_R, SCRYPT_P)
    return f"scrypt${SCRYPT_N}${SCRYPT_R}${SCRYPT_P}${salt.hex()}${digest.hex()}"

def _parse_hash(stored: str) -> tuple[int, int, int, bytes, str] | None:
    parts = stored.split("$")
    try:
        if len(parts) == 3 and parts[0] == "scrypt":
            return 2**14, 8, 1, bytes.fromhex(parts[1]), parts[2]
        if len(parts) == 6 and parts[0] == "scrypt":
            n, r, p = int(parts[1]), int(parts[2]), int(parts[3])
            if n in (2**14, 2**15, 2**16) and r == 8 and p == 1:
                return n, r, p, bytes.fromhex(parts[4]), parts[5]
    except ValueError:
        return None
    return None

def verify_password(password: str, stored: str) -> bool:
    parsed = _parse_hash(stored)
    if not parsed:
        _scrypt(password, b"\0" * 16, SCRYPT_N, SCRYPT_R, SCRYPT_P)
        return False
    n, r, p, salt, digest = parsed
    return hmac.compare_digest(_scrypt(password, salt, n, r, p).hex(), digest)

def needs_rehash(stored: str) -> bool:
    parsed = _parse_hash(stored)
    return not parsed or parsed[:3] != (SCRYPT_N, SCRYPT_R, SCRYPT_P)

_DUMMY_HASH = hash_password(secrets.token_hex(8))

def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()

def _lookup(hashed: str) -> str | None:
    now = _now()
    return db.session_user(hashed, _iso(now), _iso(now - SESSION_IDLE), _iso(now - SESSION_TOUCH))

def user_id_from_token(token: str | None) -> str | None:
    if not token or len(token) > 128:
        return None
    return _lookup(token_hash(token))

def session_valid(hashed: str, user_id: str) -> bool:
    return _lookup(hashed) == user_id

def current_user_id(token: str | None = Cookie(None, alias=COOKIE)) -> str:
    user_id = user_id_from_token(token)
    if not user_id:
        raise HTTPException(401, "Нужно войти")
    return user_id

def _start_session(request: Request, response: Response, user_id: str) -> None:
    token = secrets.token_urlsafe(32)
    now = _now()
    db.create_session(token_hash(token), user_id, _iso(now), _iso(now + timedelta(days=SESSION_DAYS)), _iso(now - SESSION_IDLE))
    https = request.headers.get("x-forwarded-proto", request.url.scheme) == "https"
    response.set_cookie(
        COOKIE, token, max_age=SESSION_DAYS * 86400, httponly=True, samesite="lax", secure=https, path="/"
    )

def delete_mode(user: dict) -> str:
    return "password" if user.get("password_hash") and not GOOGLE_CLIENT_ID else "email"

def _public(user: dict) -> dict:
    return {
        **{k: user.get(k) or "" for k in ("id", "email", "name", "picture", "character")},
        "daily_goal": user.get("daily_goal") or 20,
        "reminder_minute": user.get("reminder_minute"),
        "notify_clubs": user.get("notify_clubs", True),
        "shelf_style": user.get("shelf_style") or "classic",
        "tz_offset": user.get("tz_offset") or 0,
        "welcomed": user.get("welcomed", True),
        "has_password": bool(user.get("password_hash")),
        "delete_with": delete_mode(user),
    }

def _new_user(email: str, name: str, **extra) -> dict:
    user = {"id": str(uuid.uuid4()), "email": email, "name": name, "created_at": _iso(_now()), **extra}
    if not db.create_user(user):
        raise HTTPException(409, "Этот email уже зарегистрирован")
    return db.get_user(user["id"])

def _client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"

def _too_many(retry: int) -> HTTPException:
    minutes = max(1, (retry + 59) // 60)
    return HTTPException(429, f"Слишком много попыток. Попробуйте через {minutes} мин", headers={"Retry-After": str(retry)})

def _clean_picture(url: str) -> str:
    return url if len(url) <= 1000 and PICTURE_RE.match(url) else ""

def _password_login_allowed() -> None:
    if GOOGLE_CLIENT_ID:
        raise HTTPException(403, "Вход только через Google")

@router.get("/config")
def config():
    return {
        "google_client_id": GOOGLE_CLIENT_ID or None,
        "password_login": not GOOGLE_CLIENT_ID,
        "password_reset": mailer.ready and not GOOGLE_CLIENT_ID,
        "idle_minutes": int(SESSION_IDLE.total_seconds() // 60),
        "max_pdf_mb": MAX_PDF_BYTES // MB,
        "operator": OPERATOR,
    }

def _verify_google(credential: str) -> dict:
    url = "https://oauth2.googleapis.com/tokeninfo?" + urllib.parse.urlencode({"id_token": credential})
    try:
        with urllib.request.urlopen(url, timeout=8) as r:
            claims = json.load(r)
    except urllib.error.HTTPError:
        raise HTTPException(401, "Google не подтвердил вход") from None
    except (urllib.error.URLError, TimeoutError, ValueError):
        raise HTTPException(503, "Google сейчас недоступен, попробуйте позже") from None
    if (claims.get("aud") != GOOGLE_CLIENT_ID or claims.get("iss") not in GOOGLE_ISSUERS
            or str(claims.get("email_verified")).lower() != "true" or not claims.get("sub")):
        raise HTTPException(401, "Google не подтвердил вход")
    return claims

@router.post("/google")
def google_login(data: GoogleCredential, request: Request, response: Response):
    if not GOOGLE_CLIENT_ID:
        raise HTTPException(404, "Вход через Google не настроен")
    c = _verify_google(data.credential)
    email = str(c.get("email", "")).strip().lower()
    if not email or len(email) > 254:
        raise HTTPException(401, "Google не подтвердил вход")
    name = " ".join(str(c.get("name", "")).split())[:40]
    picture = _clean_picture(str(c.get("picture", "")))
    user = db.get_user_by_google(c["sub"]) or db.get_user_by_email(email)
    if user:
        db.link_google(user["id"], c["sub"], name, picture)
        user = db.get_user(user["id"])
    else:
        user = _new_user(email, name, picture=picture, google_sub=c["sub"])
    _start_session(request, response, user["id"])
    return _public(user)

@router.post("/register", status_code=201)
def register(data: Registration, request: Request, response: Response):
    _password_login_allowed()
    ip = _client_ip(request)
    retry = ip_signups.retry_after(ip)
    if retry:
        raise _too_many(retry)
    ip_signups.hit(ip)
    user = _new_user(data.email, data.name, password_hash=hash_password(data.password))
    _start_session(request, response, user["id"])
    return _public(user)

@router.post("/login")
def login(data: Credentials, request: Request, response: Response):
    _password_login_allowed()
    email, ip = data.email, _client_ip(request)
    retry = max(email_fails.retry_after(email), ip_fails.retry_after(ip))
    if retry:
        raise _too_many(retry)
    user = db.get_user_by_email(email)
    stored = (user or {}).get("password_hash") or _DUMMY_HASH
    ok = verify_password(data.password, stored) and user is not None and stored is not _DUMMY_HASH
    if not ok:
        email_fails.hit(email)
        ip_fails.hit(ip)
        raise HTTPException(401, "Неверный email или пароль")
    email_fails.reset(email)
    if needs_rehash(stored):
        db.set_password_hash(user["id"], hash_password(data.password))
    _start_session(request, response, user["id"])
    return _public(user)

@router.post("/logout", status_code=204)
def logout(response: Response, keep_push: bool = Query(False), token: str | None = Cookie(None, alias=COOKIE)):
    if token:
        db.delete_session(token_hash(token), keep_push=keep_push)
    response.delete_cookie(COOKIE, path="/", httponly=True, samesite="lax")

@router.get("/me")
def me(token: str | None = Cookie(None, alias=COOKIE)):
    user = db.get_user(current_user_id(token))
    if not user:
        raise HTTPException(401, "Нужно войти")
    return _public(user)

@router.patch("/me")
def update_me(patch: ProfilePatch, token: str | None = Cookie(None, alias=COOKIE)):
    user_id = current_user_id(token)
    fields = {k: v for k, v in patch.model_dump(exclude_unset=True).items() if v is not None or k == "reminder_minute"}
    if not fields:
        raise HTTPException(422, "Нечего обновлять")
    db.update_user(user_id, fields)
    return _public(db.get_user(user_id))

@router.post("/password", status_code=204)
def change_password(data: PasswordChange, token: str | None = Cookie(None, alias=COOKIE)):
    user_id = current_user_id(token)
    user = db.get_user(user_id)
    if not user:
        raise HTTPException(401, "Нужно войти")
    stored = user.get("password_hash")
    if not stored:
        raise HTTPException(409, "У аккаунта нет пароля: вход выполняется через Google")
    retry = password_fails.retry_after(user_id)
    if retry:
        raise _too_many(retry)
    if not verify_password(data.current, stored):
        password_fails.hit(user_id)
        raise HTTPException(400, "Текущий пароль указан неверно")
    if contains_identity(data.new, user["email"], user.get("name") or ""):
        raise HTTPException(422, "Пароль не должен содержать email или имя")
    password_fails.reset(user_id)
    db.change_password(user_id, hash_password(data.new), token_hash(token))

@router.post("/password/forgot", status_code=204)
def forgot_password(data: PasswordResetRequest, request: Request, background: BackgroundTasks):
    _password_login_allowed()
    if not mailer.ready:
        raise HTTPException(503, "Восстановление пароля пока не настроено")
    ip = _client_ip(request)
    retry = max(reset_ip_requests.retry_after(ip), reset_email_requests.retry_after(data.email))
    if retry:
        raise _too_many(retry)
    reset_ip_requests.hit(ip)
    reset_email_requests.hit(data.email)
    user = db.get_user_by_email(data.email)
    if not user:
        return
    token = secrets.token_urlsafe(32)
    now = _now()
    db.create_password_reset(token_hash(token), user["id"], _iso(now), _iso(now + RESET_TTL))
    background.add_task(mailer.send_password_reset, user["email"], token, data.lang, int(RESET_TTL.total_seconds() // 60))

@router.post("/password/reset")
def reset_password(data: PasswordReset, request: Request, response: Response):
    _password_login_allowed()
    ip = _client_ip(request)
    retry = reset_fails.retry_after(ip)
    if retry:
        raise _too_many(retry)
    hashed, now = token_hash(data.token), _iso(_now())
    user = db.password_reset_user(hashed, now)
    if not user:
        reset_fails.hit(ip)
        raise HTTPException(400, RESET_INVALID)
    if contains_identity(data.password, user["email"], user.get("name") or ""):
        raise HTTPException(422, "Пароль не должен содержать email или имя")
    if not db.consume_password_reset(hashed, user["id"], now, hash_password(data.password)):
        raise HTTPException(400, RESET_INVALID)
    email_fails.reset(user["email"])
    password_fails.reset(user["id"])
    _start_session(request, response, user["id"])
    return _public(db.get_user(user["id"]))

@router.get("/sessions")
def sessions(token: str | None = Cookie(None, alias=COOKIE)):
    user_id = current_user_id(token)
    now = _now()
    return {"active": db.count_sessions(user_id, _iso(now), _iso(now - SESSION_IDLE))}

@router.post("/sessions/revoke")
def revoke_sessions(token: str | None = Cookie(None, alias=COOKIE)):
    user_id = current_user_id(token)
    return {"revoked": db.delete_other_sessions(user_id, token_hash(token))}

