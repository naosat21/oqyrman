import re
from urllib.parse import urlsplit

from fastapi import Request
from fastapi.responses import JSONResponse

from storage import MAX_PDF_BYTES, MAX_UPLOAD_BYTES

MAX_MULTIPART_BYTES = MAX_UPLOAD_BYTES + 256 * 1024
MAX_JSON_BYTES = 256 * 1024
UNSAFE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}
PRIVATE_PATH = re.compile(r"^/(books|shelves|notes|auth|hall|clubs|push|rewards|account|home|recap|consent)(/|$)")
PDF_UPLOAD = re.compile(r"^/books/[0-9a-f-]{36}/file$")
SINGLE_RANGE = re.compile(rb"^bytes=(\d{1,15}-\d{0,15}|-\d{1,15})$")

GOOGLE = "https://accounts.google.com"
PAGE_CSP = "; ".join([
    "default-src 'self'",
    f"script-src 'self' {GOOGLE}/gsi/client",
    f"style-src 'self' 'unsafe-inline' {GOOGLE}/gsi/style",
    "img-src 'self' blob: data: https://*.googleusercontent.com",
    "media-src 'self' blob:",
    f"connect-src 'self' {GOOGLE}/gsi/",
    f"frame-src {GOOGLE}/gsi/",
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
])
CV_WORKER_CSP = "default-src 'none'; script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval'; connect-src 'self'"
PDF_WORKER_CSP = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'"
WORKER_CSP = {"/cv-worker.js": CV_WORKER_CSP, "/vendor/pdfjs/pdf.worker.min.mjs": PDF_WORKER_CSP}
SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "same-origin",
    "X-Frame-Options": "DENY",
    "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Permissions-Policy": "camera=(self), microphone=(), geolocation=(), payment=()",
}

def body_limit(method: str, path: str, content_type: bytes) -> int:
    if method == "PUT" and PDF_UPLOAD.match(path):
        return MAX_PDF_BYTES
    return MAX_MULTIPART_BYTES if content_type.startswith(b"multipart/form-data") else MAX_JSON_BYTES

class BodyLimit:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] not in UNSAFE_METHODS:
            return await self.app(scope, receive, send)
        headers = dict(scope["headers"])
        limit = body_limit(scope["method"], scope["path"], headers.get(b"content-type", b""))
        declared = headers.get(b"content-length")
        if declared is not None and (not declared.isdigit() or int(declared) > limit):
            return await self._reject(send)
        state = {"seen": 0, "started": False, "rejected": False}

        async def limited():
            message = await receive()
            if message["type"] == "http.request":
                state["seen"] += len(message.get("body", b""))
                if state["seen"] > limit:
                    if not state["started"]:
                        state["rejected"] = True
                        await self._reject(send)
                    return {"type": "http.disconnect"}
            return message

        async def guarded(message):
            if state["rejected"]:
                return
            state["started"] = state["started"] or message["type"] == "http.response.start"
            await send(message)

        await self.app(scope, limited, guarded)

    @staticmethod
    async def _reject(send):
        body = '{"detail":"Слишком большой запрос"}'.encode()
        await send({"type": "http.response.start", "status": 413, "headers": [
            (b"content-type", b"application/json; charset=utf-8"), (b"content-length", str(len(body)).encode()),
            (b"connection", b"close"),
        ]})
        await send({"type": "http.response.body", "body": body})

class RangeGuard:
    """Drops anything but one plain byte range: long multi-range headers are a known DoS vector for file responses."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http" and any(k == b"range" and not SINGLE_RANGE.match(v) for k, v in scope["headers"]):
            scope = {**scope, "headers": [(k, v) for k, v in scope["headers"] if k != b"range"]}
        await self.app(scope, receive, send)

def same_origin(request: Request) -> bool:
    origin = request.headers.get("origin")
    if origin:
        hosts = {request.headers.get("host"), request.headers.get("x-forwarded-host")}
        return urlsplit(origin).netloc in hosts
    return request.headers.get("sec-fetch-site", "same-origin") in ("same-origin", "none")

async def security_headers(request: Request, call_next):
    if request.method in UNSAFE_METHODS and not same_origin(request):
        response = JSONResponse({"detail": "Запрос со стороннего сайта отклонён"}, status_code=403)
    else:
        response = await call_next(request)
    for key, value in SECURITY_HEADERS.items():
        response.headers.setdefault(key, value)
    response.headers.setdefault("Content-Security-Policy", WORKER_CSP.get(request.url.path, PAGE_CSP))
    if request.headers.get("x-forwarded-proto") == "https":
        response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    if PRIVATE_PATH.match(request.url.path):
        response.headers.setdefault("Cache-Control", "no-store")
    return response
