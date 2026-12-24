import logging
import mimetypes
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

import account
import auth
import classroom
import clubs
import db
import files
import hall
import home
import library
import push
import reads
import recap
import rewards
from errors import validation_error
from security import BodyLimit, RangeGuard, security_headers

log = logging.getLogger("app")
# Windows may take these types from the registry; with nosniff a wrong type stops scripts from loading.
for suffix, kind in ((".js", "text/javascript"), (".mjs", "text/javascript"), (".wasm", "application/wasm")):
    mimetypes.add_type(kind, suffix)

db.init_db()

@asynccontextmanager
async def lifespan(_: FastAPI):
    await hall.hall.start()
    await push.notifier.start()
    yield
    await push.notifier.stop()
    await hall.hall.stop()
    db.close_db()

app = FastAPI(title="Oqyrman", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)

@app.exception_handler(Exception)
async def unexpected_error(request: Request, exc: Exception):
    log.exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse({"detail": "Ошибка сервера"}, status_code=500)

app.add_exception_handler(RequestValidationError, validation_error)
app.middleware("http")(security_headers)
app.add_middleware(BodyLimit)
app.add_middleware(RangeGuard)
for module in (auth, hall, clubs, classroom, push, library, files, rewards, reads, home, recap, account):
    app.include_router(module.router)

app.mount("/", StaticFiles(directory=Path(__file__).parent / "static", html=True), name="static")
