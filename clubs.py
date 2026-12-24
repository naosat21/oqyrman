import secrets
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request
from starlette.concurrency import run_in_threadpool

import classroom
import db
from auth import current_user_id
from hall import hall
from ratelimit import RateLimiter
from schemas import ClubIn, ClubJoin, InviteCode, PathId

router = APIRouter(prefix="/clubs")
invite_lookups = RateLimiter(limit=30, window=15 * 60)
ip_lookups = RateLimiter(limit=400, window=15 * 60)  # a whole class joins from one school address
NOT_FOUND = "Клуб не найден"
BAD_INVITE = "Ссылка-приглашение недействительна"


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


def _code() -> str:
    return secrets.token_urlsafe(12)


def _limit(request: Request, user_id: str) -> None:
    ip = request.client.host if request.client else "unknown"
    retry = max(invite_lookups.retry_after(user_id), ip_lookups.retry_after(ip))
    if retry:
        minutes = max(1, (retry + 59) // 60)
        raise HTTPException(429, f"Слишком много попыток. Попробуйте через {minutes} мин", headers={"Retry-After": str(retry)})
    invite_lookups.hit(user_id)
    ip_lookups.hit(ip)


def _club(user_id: str, club_id: str) -> dict:
    club = db.get_club(user_id, club_id)
    if not club:
        raise HTTPException(404, NOT_FOUND)
    return club


def _owned(user_id: str, club_id: str) -> dict:
    club = _club(user_id, club_id)
    if club["role"] != "owner":
        raise HTTPException(403, "Это может сделать только владелец клуба")
    return club


@router.get("")
def list_clubs(user_id: str = Depends(current_user_id)):
    return db.list_clubs(user_id)


@router.post("", status_code=201)
def create_club(data: ClubIn, user_id: str = Depends(current_user_id)):
    club = {"id": str(uuid.uuid4()), "name": data.name, "owner_id": user_id, "invite_code": _code(),
            "kind": data.kind, "rules": classroom.check_rules(data.rules) if data.kind == "class" else None, "created_at": _now()}
    error = db.create_club(club)
    if error == "owned":
        raise HTTPException(409, "Можно создать не больше 10 клубов")
    if error == "joined":
        raise HTTPException(409, "Можно состоять не больше чем в 30 клубах")
    return db.get_club(user_id, club["id"])


@router.get("/invite/{code}")
def preview_invite(code: InviteCode, request: Request, user_id: str = Depends(current_user_id)):
    _limit(request, user_id)
    club = db.club_preview(code, user_id)
    if not club:
        raise HTTPException(404, BAD_INVITE)
    return club


@router.post("/join")
def join_club(data: ClubJoin, request: Request, user_id: str = Depends(current_user_id)):
    _limit(request, user_id)
    consent = classroom.consent_of(data.consent) if data.consent else None
    status, club_id = db.join_club(data.code, user_id, _now(), consent)
    if status == "consent":
        raise HTTPException(409, "Это класс. Сначала прочитайте его правила")
    if status == "waiting":
        return {"id": club_id, "waiting": True, "code": consent["code"]}
    if status == "missing":
        raise HTTPException(404, BAD_INVITE)
    if status == "full":
        raise HTTPException(409, "В клубе уже максимум участников")
    if status == "limit":
        raise HTTPException(409, "Можно состоять не больше чем в 30 клубах")
    return db.get_club(user_id, club_id)


@router.patch("/{club_id}")
def rename_club(club_id: PathId, data: ClubIn, user_id: str = Depends(current_user_id)):
    _owned(user_id, club_id)
    db.rename_club(club_id, user_id, data.name)
    return db.get_club(user_id, club_id)


@router.post("/{club_id}/invite")
def reset_invite(club_id: PathId, user_id: str = Depends(current_user_id)):
    _owned(user_id, club_id)
    db.set_invite(club_id, user_id, _code())
    return db.get_club(user_id, club_id)


@router.get("/{club_id}/members")
def members(club_id: PathId, user_id: str = Depends(current_user_id)):
    _club(user_id, club_id)
    return db.club_members(club_id)


@router.delete("/{club_id}/members/{member_id}", status_code=204)
async def remove_member(club_id: PathId, member_id: PathId, user_id: str = Depends(current_user_id)):
    if member_id == user_id:
        if not await run_in_threadpool(db.leave_club, club_id, user_id):
            raise HTTPException(409, "Владелец не может выйти из клуба — его можно только удалить")
    else:
        await run_in_threadpool(_owned, user_id, club_id)
        if not await run_in_threadpool(db.remove_member, club_id, user_id, member_id):
            raise HTTPException(404, "Участник не найден")
    await hall.revoke(club_id, {member_id})


@router.delete("/{club_id}", status_code=204)
async def delete_club(club_id: PathId, user_id: str = Depends(current_user_id)):
    await run_in_threadpool(_owned, user_id, club_id)
    await run_in_threadpool(db.delete_club, club_id, user_id)
    await hall.revoke(club_id, None)
