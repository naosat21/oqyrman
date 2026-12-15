# Книжная полка (PWA-прототип)

Сфотографируйте корешок, потом обложку. Края книги находятся автоматически (OpenCV.js),
при необходимости их можно поправить, и книга встаёт на виртуальную полку. В карточке книги она показана в 3D,
её можно вращать пальцем и менять ей размер на полке. Распознавания текста нет. Пользователь пока один.

## Запуск

```bash
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000
```

Откройте http://localhost:8000. Данные хранятся в `data/` (`library.db` и `uploads/`).

**С телефона.** Камера и установка PWA работают только по HTTPS (или на `localhost`).
Проще всего поднять туннель, например `cloudflared tunnel --url http://localhost:8000` или `ngrok http 8000`,
и открыть выданный https-адрес. Дальше «Добавить на главный экран» (Safari) или «Установить приложение» (Chrome).

## Как устроено

| Файл | Назначение |
|---|---|
| `main.py` | FastAPI: API, валидация, раздача статики и картинок |
| `db.py` | SQLite через `sqlite3`, таблица `books` |
| `storage.py` | файлы картинок: `save_image`, `delete_image`, `get_image_url` |
| `static/app.js` | полка, мастер «корешок → обложка», редактор 4 точек с лупой, выравнивание перспективы на canvas, 3D-просмотр |
| `static/cv-worker.js` | автопоиск краёв книги: OpenCV.js с CDN в Web Worker, грузится один раз и кэшируется |
| `static/sw.js` | минимальный service worker (оболочка и картинки в кэше, API всегда из сети) |

API:

- `POST /books`: multipart с полями `image` и `type=spine|cover`. Создаёт книгу с первым фото.
- `PUT /books/{id}/images/{spine|cover}`: multipart `image`. Добавляет или заменяет второе фото, старый файл удаляется.
- `PATCH /books/{id}`: JSON `{"scale": 0.5…1.6}`, размер книги на полке.
- `GET /books`: книги пользователя по возрастанию `created_at`, у каждой `images.spine` и `images.cover` с `url`, `width`, `height`.
- `DELETE /books/{id}`: удаляет книгу и все её фото. Ответ 204, или 404, если книги нет.

Сервер принимает только JPEG, PNG или WebP размером до 10 МБ (проверка через Pillow, а не по расширению).
Затем снимает EXIF-поворот, уменьшает до 800 px по длинной стороне и сохраняет в WebP.
Браузер присылает уже выровненную картинку. Если браузер не умеет кодировать WebP (старый Safari), он шлёт JPEG.

## Схема данных

```sql
books (
  id          TEXT PRIMARY KEY,  -- UUID
  user_id     TEXT NOT NULL,     -- пока всегда 'default'
  scale       REAL NOT NULL,     -- размер на полке, по умолчанию 1
  created_at  TEXT NOT NULL      -- ISO 8601 UTC
)
book_images (                    -- не больше одного фото каждого вида на книгу
  id          TEXT PRIMARY KEY,  -- UUID, он же имя файла
  book_id     TEXT NOT NULL REFERENCES books ON DELETE CASCADE,
  user_id     TEXT NOT NULL,
  kind        TEXT NOT NULL,     -- 'spine' | 'cover'
  image_path  TEXT NOT NULL,     -- ключ хранилища: books/{user_id}/{id}.webp
  width       INTEGER NOT NULL,
  height      INTEGER NOT NULL,
  created_at  TEXT NOT NULL,
  UNIQUE (book_id, kind)
)
```

База первой версии (одна картинка в `books`) переносится в эту схему автоматически при запуске.

## Миграция на Supabase

1. **Таблица.** Создайте в Supabase:
   ```sql
   create table books (
     id uuid primary key,
     user_id uuid not null references auth.users on delete cascade,
     scale real not null default 1,
     created_at timestamptz not null default now()
   );
   create index on books (user_id, created_at);
   create table book_images (
     id uuid primary key,
     book_id uuid not null references books on delete cascade,
     user_id uuid not null references auth.users on delete cascade,
     kind text not null check (kind in ('spine','cover')),
     image_path text not null,
     width int not null, height int not null,
     created_at timestamptz not null default now(),
     unique (book_id, kind)
   );
   alter table books enable row level security;
   alter table book_images enable row level security;
   create policy "own books" on books for all
     using (auth.uid() = user_id) with check (auth.uid() = user_id);
   create policy "own images" on book_images for all
     using (auth.uid() = user_id) with check (auth.uid() = user_id);
   ```
2. **Хранилище.** Создайте bucket `books` (приватный) с политикой: доступ только к объектам, у которых
   первая папка пути равна `auth.uid()`. Ключи уже имеют вид `{user_id}/{id}.webp` внутри `books/`,
   поэтому структура путей не меняется.
3. **storage.py.** Перепишите три функции на `supabase-py`:
   `storage.from_("books").upload(...)`, `.remove([...])` и `.create_signed_url(...)` (или `get_public_url`).
   Остальной код не трогается.
4. **db.py.** Замените функции на запросы к Postgres (`psycopg` или `supabase-py`). Сигнатуры остаются прежними.
5. **Перенос данных.** Выгрузите строки из `data/library.db` и загрузите файлы из `data/uploads/books/default/`.
   Замените `default` на UUID реального пользователя и в `user_id`, и в `image_path`.

Для Firebase схема та же: документ `users/{uid}/books/{id}` с полем `images: {spine, cover}` в Firestore и пути `books/{uid}/{image_id}.webp` в Cloud Storage.

## Как добавить авторизацию

Пользователь определяется в одном месте: зависимость `current_user_id()` в `main.py`.
Сейчас она возвращает `"default"`. Для Supabase Auth:

1. На фронтенде подключите `supabase-js`, сделайте вход (magic link или OAuth)
   и добавляйте ко всем `fetch` заголовок `Authorization: Bearer <access_token>`.
   Все запросы собраны в объекте `api` в `app.js`.
2. В `current_user_id()` проверяйте JWT (`PyJWT` с JWT secret проекта или `supabase.auth.get_user(token)`)
   и возвращайте `sub`. Без токена отвечайте 401.
3. Эндпоинты, `db.py` и `storage.py` уже фильтруют по `user_id`, менять их не нужно.

Картинки сейчас раздаются публично по `/uploads/...`. С авторизацией переходите на signed URL,
которые возвращает `get_image_url`.
