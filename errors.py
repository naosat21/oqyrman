from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

FIELD_NAMES = {
    "email": "Email", "password": "Пароль", "name": "Имя", "title": "Название", "author": "Автор",
    "text": "Текст", "page": "Страница", "scale": "Размер", "facing": "Сторона", "kind": "Тип",
    "character": "Персонаж", "ids": "Порядок", "shelves": "Полки", "books": "Книги", "shelf_id": "Полка", "image": "Фото", "type": "Тип", "book_id": "Книга", "note_id": "Заметка", "current": "Текущий пароль", "new": "Новый пароль", "token": "Ссылка", "lang": "Язык", "code": "Приглашение", "endpoint": "Подписка", "p256dh": "Ключ", "keys": "Ключ", "reminder_minute": "Время напоминания", "notify_clubs": "Уведомления клубов", "tz_offset": "Часовой пояс", "id": "Идентификатор", "status": "Статус", "shelf_style": "Оформление полок",
    "pages": "Число страниц", "items": "Награды",
}
ERROR_TEXT = {
    "missing": "обязательное поле",
    "string_too_long": "слишком длинное значение",
    "string_too_short": "слишком короткое значение",
    "string_pattern_mismatch": "неверный формат",
    "literal_error": "недопустимое значение",
    "extra_forbidden": "лишнее поле",
    "greater_than_equal": "слишком маленькое значение",
    "less_than_equal": "слишком большое значение",
    "too_long": "слишком много элементов",
    "multiple_of": "недопустимое значение",
}

async def validation_error(_: Request, exc: RequestValidationError):
    errors = []
    for err in exc.errors():
        field = next((str(p) for p in reversed(err["loc"]) if isinstance(p, str) and p not in ("body", "query", "path")), "")
        if err["type"] == "value_error":
            text = str(err.get("ctx", {}).get("error", err["msg"]))
        else:
            text = ERROR_TEXT.get(err["type"], "неверное значение")
        errors.append({"field": field, "message": text})
    first = errors[0] if errors else {"field": "", "message": "неверный запрос"}
    label = FIELD_NAMES.get(first["field"], first["field"])
    detail = f"{label}: {first['message']}" if label else first["message"]
    return JSONResponse({"detail": detail[:1].upper() + detail[1:], "errors": errors}, status_code=422)
