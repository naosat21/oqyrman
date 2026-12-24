import base64
import binascii
import re
import unicodedata
from datetime import date
from typing import Annotated, Literal
from urllib.parse import urlsplit

from fastapi import Path
from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StrictInt, StringConstraints, TypeAdapter, model_validator

UUID_PATTERN = r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"
EMAIL_RE = re.compile(r"^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$")
CONTROL_RE = re.compile(r"[\x00-\x08\x0b-\x1f\x7f​-‏‪-‮⁦-⁩﻿]")
MULTILINE_CONTROL_RE = re.compile(r"[\x00-\x09\x0b-\x1f\x7f​-‏‪-‮⁦-⁩﻿]")

Kind = Literal["spine", "cover", "back"]
Facing = Literal["spine", "cover"]
ReadStatus = Literal["want", "reading", "read"]
ShelfStyle = Literal["classic", "oak", "walnut", "white", "loft", "library", "brick"]
NoteKind = Literal["note", "quote"]
Character = Literal["flame", "owl", "cat", "fox", "leopard", "leaf"]
DailyGoal = Literal[10, 15, 20, 30, 45, 60]
Reaction = Literal["clap", "fire", "book", "heart"]
Lang = Literal["ru", "kk"]
Sticker = Literal["hello", "reading", "great", "quiet", "thanks", "tea", "wow", "bye", "done"]
HomeWall = Literal["sage", "cream", "sky", "rose", "graphite"]
HomeFloor = Literal["oak", "walnut", "ash", "carpet", "tile"]
HomeItem = Literal["rug", "desk", "chair", "lamp", "shelf", "plant", "bed", "armchair", "bookcase", "globe", "picture", "telescope",
                   "piano", "fireplace", "candles", "cat", "garland", "aquarium", "dombra", "table", "clock", "tent"]
RewardItem = Literal["takiya", "medal", "lantern", "crown", "pin", "cap", "backpack", "wings"]
CHARACTERS: tuple[str, ...] = Character.__args__
DURATIONS = (15, 30, 60)
PUSH_HOSTS = ("fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com")
PUSH_SUFFIXES = (".push.apple.com", ".notify.windows.com", ".push.services.mozilla.com")

def single_line(value: str) -> str:
    value = unicodedata.normalize("NFC", value)
    return " ".join(CONTROL_RE.sub("", value).split())

def multi_line(value: str) -> str:
    value = unicodedata.normalize("NFC", value).replace("\r\n", "\n").replace("\r", "\n")
    value = MULTILINE_CONTROL_RE.sub("", value)
    value = "\n".join(line.rstrip() for line in value.split("\n"))
    return re.sub(r"\n{3,}", "\n\n", value).strip()

def non_empty(value: str) -> str:
    if not value:
        raise ValueError("не может быть пустым")
    return value

def duration(value: int) -> int:
    if value not in DURATIONS:
        raise ValueError("допустимо 15, 30 или 60 минут")
    return value

def push_endpoint(value: str) -> str:
    try:
        url = urlsplit(value)
        port = url.port
    except ValueError:
        raise ValueError("неверный формат") from None
    host = (url.hostname or "").lower()
    if url.scheme != "https" or url.username or url.password or port not in (None, 443) or url.fragment:
        raise ValueError("неверный формат")
    if host not in PUSH_HOSTS and not host.endswith(PUSH_SUFFIXES):
        raise ValueError("недопустимое значение")
    return value

def _b64url_bytes(value: str, size: int) -> str:
    try:
        raw = base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))
    except (binascii.Error, ValueError):
        raise ValueError("неверный формат") from None
    if len(raw) != size or (size == 65 and raw[0] != 4):
        raise ValueError("неверный формат")
    return value.rstrip("=")

def p256dh_key(value: str) -> str:
    return _b64url_bytes(value, 65)

def auth_secret(value: str) -> str:
    return _b64url_bytes(value, 16)

def email(value: str) -> str:
    value = value.strip().lower()
    if len(value) > 254 or not EMAIL_RE.match(value):
        raise ValueError("неверный формат")
    return value

COMMON_PASSWORDS = frozenset({
    "12345678", "123456789", "1234567890", "12345678910", "123123123", "11111111", "00000000", "87654321",
    "password", "password1", "password123", "passw0rd", "qwertyui", "qwerty123", "qwertyuiop", "1q2w3e4r",
    "1q2w3e4r5t", "asdfghjk", "zxcvbnm1", "iloveyou", "sunshine", "princess", "football", "baseball",
    "abc12345", "aa123456", "admin123", "welcome1", "letmein1", "11223344", "12341234", "qazwsxedc",
    "йцукенгш", "пароль123", "qwerty12", "123qweasd", "q1w2e3r4", "1qaz2wsx", "superman", "starwars",
    "qwerty", "pass", "admin", "welcome", "letmein", "monkey", "dragon", "master", "shadow", "michael",
    "пароль", "привет", "любовь", "солнышко", "qazwsx", "zaq12wsx", "trustno1", "freedom", "whatever",
})

SEQUENCES = (
    "01234567890", "abcdefghijklmnopqrstuvwxyz", "qwertyuiopasdfghjklzxcvbnm", "qazwsxedcrfvtgbyhnujmikolp",
    "абвгдеёжзийклмнопрстуфхцчшщъыьэюя", "йцукенгшщзхъфывапролджэячсмитьбю",
)

TRAILER_RE = re.compile(r"[\W\d_]+$")

def _weak(text: str) -> bool:
    if text in COMMON_PASSWORDS or len(set(text)) < 4:
        return True
    if any(text in seq or text in seq[::-1] for seq in SEQUENCES):
        return True
    return any(len(text) % k == 0 and text == text[:k] * (len(text) // k) for k in range(1, len(text) // 2 + 1))

def trivial_password(value: str) -> bool:
    low = value.lower()
    core = TRAILER_RE.sub("", low)
    return _weak(low) or (len(core) >= 4 and _weak(core) and len(low) - len(core) <= 6)

def password(value: str) -> str:
    if len(value) < 8:
        raise ValueError("не короче 8 символов")
    if not value.strip():
        raise ValueError("не может состоять из пробелов")
    if trivial_password(value):
        raise ValueError("слишком простой, придумайте другой")
    return value

def contains_identity(password: str, email: str, name: str = "") -> bool:
    low = password.lower()
    parts = [email.split("@")[0], *name.lower().split()]
    return any(len(p) >= 4 and p in low for p in parts)

Id = Annotated[str, StringConstraints(pattern=UUID_PATTERN)]
PathId = Annotated[str, Path(pattern=UUID_PATTERN)]
Line200 = Annotated[str, Field(max_length=400), AfterValidator(single_line), StringConstraints(max_length=200)]
Name40 = Annotated[str, Field(max_length=120), AfterValidator(single_line), StringConstraints(max_length=40)]
NoteText = Annotated[str, Field(max_length=10000), AfterValidator(multi_line), AfterValidator(non_empty), StringConstraints(max_length=5000)]
Page = Annotated[int, Field(ge=1, le=100000)]
ShelfName = Annotated[str, Field(max_length=120), AfterValidator(single_line), AfterValidator(non_empty), StringConstraints(max_length=40)]
Email = Annotated[str, Field(max_length=320), AfterValidator(email)]
ClubName = ShelfName
InviteCode = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_\-]{16}$")]
PushEndpoint = Annotated[str, Field(min_length=20, max_length=1024), AfterValidator(push_endpoint)]
TzOffset = Annotated[int, Field(ge=-840, le=840, strict=True)]
Password = Annotated[str, Field(max_length=200), AfterValidator(password)]

class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=False, frozen=True)

class BookPatch(Strict):
    title: Line200 | None = None
    author: Line200 | None = None
    scale: Annotated[float, Field(ge=0.5, le=1.6, allow_inf_nan=False)] | None = None
    facing: Facing | None = None
    status: ReadStatus | None = None
    shelf_id: Id | None = None
    page: Page | None = None
    pages: Page | None = None

class ShelfIn(Strict):
    name: ShelfName

class ShelfLayout(Strict):
    id: Id
    books: list[Id] = Field(max_length=5000)

class Layout(Strict):
    shelves: list[ShelfLayout] = Field(min_length=1, max_length=50)

class NoteIn(Strict):
    id: Id | None = None
    kind: NoteKind = "note"
    text: NoteText
    page: Page | None = None

class NotePatch(Strict):
    kind: NoteKind | None = None
    text: NoteText | None = None
    page: Page | None = None

class Credentials(Strict):
    email: Email
    password: Annotated[str, Field(min_length=1, max_length=200)]

class Registration(Strict):
    email: Email
    password: Password
    name: Name40 = ""

    @model_validator(mode="after")
    def password_not_identity(self):
        if contains_identity(self.password, self.email, self.name):
            raise ValueError("Пароль не должен содержать email или имя")
        return self

class PasswordChange(Strict):
    current: Annotated[str, Field(min_length=1, max_length=200)]
    new: Password

    @model_validator(mode="after")
    def differs(self):
        if self.current == self.new:
            raise ValueError("Новый пароль должен отличаться от текущего")
        return self

class AccountDelete(Strict):
    password: Annotated[str, Field(min_length=1, max_length=200)] | None = None
    email: Email | None = None

class PasswordResetRequest(Strict):
    email: Email
    lang: Lang = "ru"

class PasswordReset(Strict):
    token: Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_\-]{43}$")]
    password: Password

class GoogleCredential(Strict):
    credential: Annotated[str, Field(min_length=20, max_length=4096, pattern=r"^[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+$")]

class ProfilePatch(Strict):
    name: Name40 | None = None
    character: Character | None = None
    daily_goal: DailyGoal | None = None
    reminder_minute: Annotated[int, Field(ge=0, le=1425, multiple_of=15, strict=True)] | None = None
    notify_clubs: bool | None = None
    tz_offset: TzOffset | None = None
    shelf_style: ShelfStyle | None = None
    welcomed: bool | None = None

RulesVersion = Annotated[str, StringConstraints(pattern=r"^20\d\d-\d\d-\d\d$")]
FullName = Annotated[str, Field(max_length=200), AfterValidator(single_line), StringConstraints(min_length=3, max_length=80)]
ConsentCode = Annotated[str, Path(pattern=r"^[A-Za-z0-9_\-]{32}$")]

class ClubIn(Strict):
    name: ClubName
    kind: Literal["club", "class"] = "club"
    rules: RulesVersion | None = None

class ConsentIn(Strict):
    name: FullName
    child: bool
    rules: RulesVersion

class ClubJoin(Strict):
    code: InviteCode
    consent: ConsentIn | None = None

class ParentConsent(Strict):
    parent: FullName
    rules: RulesVersion

PostText = Annotated[str, Field(max_length=4000), AfterValidator(multi_line), AfterValidator(non_empty), StringConstraints(max_length=1500)]
BookTitle = Annotated[str, Field(max_length=400), AfterValidator(single_line), AfterValidator(non_empty), StringConstraints(max_length=200)]
Percent = Annotated[float, Field(ge=0, le=100, allow_inf_nan=False)]

class ReadIn(Strict):
    title: BookTitle
    author: Line200 = ""
    book_id: Id | None = None

class ReadMine(Strict):
    book_id: Id | None = None
    percent: Percent | None = None

class PostIn(Strict):
    text: PostText

DueDate = Annotated[date, Field(ge=date(2020, 1, 1), le=date(2100, 1, 1))]
Option = Annotated[str, Field(max_length=400), AfterValidator(single_line), AfterValidator(non_empty), StringConstraints(max_length=200)]
Comment = Annotated[str, Field(max_length=2000), AfterValidator(multi_line), StringConstraints(max_length=500)]

class TaskIn(Strict):
    title: BookTitle
    author: Line200 = ""
    due_on: DueDate | None = None

class QuestionIn(Strict):
    percent: Percent
    chapter: Line200 = ""
    text: Annotated[str, Field(max_length=2000), AfterValidator(multi_line), AfterValidator(non_empty), StringConstraints(max_length=600)]
    options: list[Option] | None = Field(None, min_length=2, max_length=6)
    correct: Annotated[int, Field(ge=0, le=5)] | None = None

    @model_validator(mode="after")
    def _one_right_option(self):
        if (self.options is None) != (self.correct is None) or (self.options and self.correct >= len(self.options)):
            raise ValueError("отметьте правильный вариант")
        if self.options and len(set(self.options)) != len(self.options):
            raise ValueError("варианты не должны повторяться")
        return self

class AnswerIn(Strict):
    choice: Annotated[int, Field(ge=0, le=5)] | None = None
    text: PostText | None = None

class AnswerCheck(Strict):
    correct: bool
    comment: Comment = ""

class PlacedItem(Strict):
    item: HomeItem
    x: Annotated[float, Field(ge=-4, le=4, allow_inf_nan=False)]
    z: Annotated[float, Field(ge=-3.2, le=3.2, allow_inf_nan=False)]
    turn: Annotated[int, Field(ge=0, le=3)] = 0

class HomeIn(Strict):
    wall: HomeWall
    floor: HomeFloor
    items: list[PlacedItem] = Field(max_length=40)

class GearIn(Strict):
    items: list[RewardItem] = Field(max_length=8)

class PushKeys(Strict):
    p256dh: Annotated[str, Field(max_length=100), AfterValidator(p256dh_key)]
    auth: Annotated[str, Field(max_length=30), AfterValidator(auth_secret)]

class PushSubscribe(Strict):
    endpoint: PushEndpoint
    keys: PushKeys
    lang: Lang = "ru"
    tz_offset: TzOffset = 0

class PushUnsubscribe(Strict):
    endpoint: PushEndpoint

class ViewMessage(Strict):
    type: Literal["view"]
    room: Annotated[int, Field(ge=0, le=1000, strict=True)]
    club: Id | None = None
    home: Annotated[str, StringConstraints(pattern=r"^(me|[A-Za-z0-9_\-]{16})$")] | None = None

HALL_SEATS = 48
SeatIndex = Annotated[int, Field(ge=0, lt=HALL_SEATS, strict=True)]

class SitMessage(Strict):
    type: Literal["sit"]
    book_id: Id
    minutes: Annotated[StrictInt, AfterValidator(duration)]
    seat: SeatIndex | None = None

class MoveMessage(Strict):
    type: Literal["move"]
    seat: SeatIndex

class LeaveMessage(Strict):
    type: Literal["leave"]

class AckMessage(Strict):
    type: Literal["ack"]
    session_id: Id

class ReactMessage(Strict):
    type: Literal["react"]
    to: Id
    emoji: Reaction

HALL_X = (-14.6, 28.6)
HALL_Z = (-6.4, 18.4)

class WalkMessage(Strict):
    type: Literal["walk"]
    x: Annotated[float, Field(strict=True, ge=HALL_X[0], le=HALL_X[1], allow_inf_nan=False)]
    z: Annotated[float, Field(strict=True, ge=HALL_Z[0], le=HALL_Z[1], allow_inf_nan=False)]
    yaw: Annotated[float, Field(strict=True, ge=-7, le=7, allow_inf_nan=False)]

class StopMessage(Strict):
    type: Literal["stop"]

class StickerMessage(Strict):
    type: Literal["sticker"]
    sticker: Sticker

HallMessage = TypeAdapter(Annotated[
    ViewMessage | SitMessage | MoveMessage | LeaveMessage | AckMessage | ReactMessage | WalkMessage | StopMessage | StickerMessage,
    Field(discriminator="type"),
])
