from pathlib import Path

UPLOAD_DIR = Path(__file__).parent / "data" / "uploads"
URL_PREFIX = "/uploads/"

def _path(key: str) -> Path:
    p = (UPLOAD_DIR / key).resolve()
    if UPLOAD_DIR.resolve() not in p.parents:
        raise ValueError("invalid storage key")
    return p

def save_image(key: str, data: bytes) -> None:
    p = _path(key)
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_bytes(data)

def delete_image(key: str) -> None:
    _path(key).unlink(missing_ok=True)

def load_image(key: str) -> bytes | None:
    p = _path(key)
    return p.read_bytes() if p.is_file() else None

def get_image_url(key: str) -> str:
    return URL_PREFIX + key
