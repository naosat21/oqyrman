import os
import shutil
from pathlib import Path

DATA_DIR = Path(os.environ.get("DATA_DIR") or Path(__file__).parent / "data")
UPLOAD_DIR = DATA_DIR / "uploads"
TEMP_DIR = DATA_DIR / "tmp"
URL_PREFIX = "/uploads/"
MB = 1024 * 1024
MAX_UPLOAD_BYTES = 10 * MB
MAX_PDF_BYTES = int(os.environ.get("MAX_PDF_MB", "100")) * MB
PDF_QUOTA_BYTES = int(os.environ.get("PDF_QUOTA_MB", "1024")) * MB
DISK_RESERVE_BYTES = 512 * MB

def path_of(key: str) -> Path:
    p = (UPLOAD_DIR / key).resolve()
    if UPLOAD_DIR.resolve() not in p.parents:
        raise ValueError("invalid storage key")
    return p

def temp_file(suffix: str) -> Path:
    TEMP_DIR.mkdir(parents=True, exist_ok=True)
    return TEMP_DIR / f"{os.urandom(16).hex()}{suffix}"

def has_room(size: int) -> bool:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    return shutil.disk_usage(DATA_DIR).free - size > DISK_RESERVE_BYTES

def save(key: str, data: bytes) -> None:
    p = path_of(key)
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_bytes(data)

def adopt(temp: Path, key: str) -> None:
    p = path_of(key)
    p.parent.mkdir(parents=True, exist_ok=True)
    os.replace(temp, p)

def delete(key: str) -> None:
    path_of(key).unlink(missing_ok=True)

def load(key: str) -> bytes | None:
    p = path_of(key)
    return p.read_bytes() if p.is_file() else None

def get_image_url(key: str) -> str:
    return URL_PREFIX + key
