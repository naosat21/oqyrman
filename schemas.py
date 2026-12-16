import re
import unicodedata
from typing import Annotated, Literal

from fastapi import Path
from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StrictInt, StringConstraints, TypeAdapter, model_validator

UUID_PATTERN = r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"
EMAIL_RE = re.compile(r"^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$")
CONTROL_RE = re.compile(r"[\x00-\x08\x0b-\x1f\x7f​-‏‪-‮⁦-⁩﻿]")
MULTILINE_CONTROL_RE = re.compile(r"[\x00-\x09\x0b-\x1f\x7f​-‏‪-‮⁦-⁩﻿]")

Kind = Literal["spine", "cover", "back"]
Facing = Literal["spine", "cover"]
NoteKind = Literal["note", "quote"]
Character = Literal["flame", "owl", "cat", "fox", "leopard", "leaf"]
DailyGoal = Literal[10, 15, 20, 30, 45, 60]
Reaction = Literal["clap", "fire", "book", "heart"]
CHARACTERS: tuple[str, ...] = Character.__args__
DURATIONS = (15, 30, 60)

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
})

def password(value: str) -> str:
    if len(value) < 8:
        raise ValueError("не короче 8 символов")
    if not value.strip():
        raise ValueError("не может состоять из пробелов")
    if value.lower() in COMMON_PASSWORDS or len(set(value)) < 4:
        raise ValueError("слишком простой, придумайте другой")
    return value

Id = Annotated[str, StringConstraints(pattern=UUID_PATTERN)]
PathId = Annotated[str, Path(pattern=UUID_PATTERN)]
Line200 = Annotated[str, Field(max_length=400), AfterValidator(single_line), StringConstraints(max_length=200)]
Name40 = Annotated[str, Field(max_length=120), AfterValidator(single_line), StringConstraints(max_length=40)]
NoteText = Annotated[str, Field(max_length=10000), AfterValidator(multi_line), AfterValidator(non_empty), StringConstraints(max_length=5000)]
Page = Annotated[int, Field(ge=1, le=100000)]
ShelfName = Annotated[str, Field(max_length=120), AfterValidator(single_line), AfterValidator(non_empty), StringConstraints(max_length=40)]
Email = Annotated[str, Field(max_length=320), AfterValidator(email)]
Password = Annotated[str, Field(max_length=200), AfterValidator(password)]

class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=False, frozen=True)

class BookPatch(Strict):
    title: Line200 | None = None
    author: Line200 | None = None
    scale: Annotated[float, Field(ge=0.5, le=1.6, allow_inf_nan=False)] | None = None
    facing: Facing | None = None
    shelf_id: Id | None = None

class ShelfIn(Strict):
    name: ShelfName

class ShelfLayout(Strict):
    id: Id
    books: list[Id] = Field(max_length=5000)

class Layout(Strict):
    shelves: list[ShelfLayout] = Field(min_length=1, max_length=50)

class NoteIn(Strict):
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
    def password_not_email(self):
        local = self.email.split("@")[0]
        if len(local) >= 4 and local in self.password.lower():
            raise ValueError("Пароль не должен содержать email")
        return self

class GoogleCredential(Strict):
    credential: Annotated[str, Field(min_length=20, max_length=4096, pattern=r"^[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+$")]

class ProfilePatch(Strict):
    name: Name40 | None = None
    character: Character | None = None
    daily_goal: DailyGoal | None = None

class ViewMessage(Strict):
    type: Literal["view"]
    room: Annotated[int, Field(ge=0, le=1000, strict=True)]

class SitMessage(Strict):
    type: Literal["sit"]
    book_id: Id
    minutes: Annotated[StrictInt, AfterValidator(duration)]

class LeaveMessage(Strict):
    type: Literal["leave"]

class AckMessage(Strict):
    type: Literal["ack"]
    session_id: Id

class ReactMessage(Strict):
    type: Literal["react"]
    to: Id
    emoji: Reaction

HallMessage = TypeAdapter(Annotated[ViewMessage | SitMessage | LeaveMessage | AckMessage | ReactMessage, Field(discriminator="type")])
