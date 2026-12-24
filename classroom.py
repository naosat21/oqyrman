"""A teacher's class: a club where books have deadlines and questions, and only the teacher sees everyone's progress.

Rules for children: a minor becomes a member only after a parent agrees by a separate link. The teacher sees the
books given in this class and nothing else of a pupil's library; classmates see neither progress nor answers.
Leaving the class, or a parent taking the consent back, erases everything the class knew (db.drop_member).
"""
import csv
import io
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Cookie, Depends, HTTPException, Query, Request
from fastapi.responses import Response
from starlette.concurrency import run_in_threadpool

import auth
import db
from auth import OPERATOR, current_user_id
from csvsafe import cell
from hall import ANONYMOUS, hall
from library import now_iso
from push import notifier
from ratelimit import RateLimiter
from schemas import AnswerCheck, AnswerIn, ConsentCode, ConsentIn, ParentConsent, PathId, QuestionIn, ReadMine, TaskIn

router = APIRouter()
RULES = "2026-12-24"  # change it together with static/js/class-rules.js: new members agree to the new text
MAX_TASKS = 40
MAX_QUESTIONS = 40
MAX_UNCHECKED = 100
DONE = 99.5
answering = RateLimiter(limit=120, window=10 * 60)
consent_tries = RateLimiter(limit=300, window=15 * 60)


def check_rules(version: str | None) -> str:
    if version != RULES:
        raise HTTPException(409, "Правила класса обновились. Обновите страницу и прочитайте их ещё раз")
    return version


def consent_of(data: ConsentIn) -> dict:
    return {"full_name": data.name, "child": data.child, "rules": check_rules(data.rules),
            "code": secrets.token_urlsafe(24) if data.child else None}


def _class(conn, club_id: str, user_id: str, teacher: bool = False) -> dict:
    row = conn.execute("SELECT c.id, c.name, m.role FROM clubs c JOIN club_members m ON m.club_id = c.id AND m.user_id = %s "
                       "WHERE c.id = %s AND c.kind = 'class'", (user_id, club_id)).fetchone()
    if not row:
        raise HTTPException(404, "Класс не найден")
    if teacher and row["role"] != "owner":
        raise HTTPException(403, "Это может сделать только учитель")
    return row


def _task(conn, task_id: str, user_id: str, teacher: bool = False) -> dict:
    row = conn.execute("SELECT * FROM club_reads WHERE id = %s", (task_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Задание не найдено")
    return {**row, "role": _class(conn, row["club_id"], user_id, teacher)["role"]}


def _question(conn, question_id: str, user_id: str, teacher: bool = False) -> dict:
    row = conn.execute("SELECT * FROM class_questions WHERE id = %s", (question_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Вопрос не найден")
    task = _task(conn, row["read_id"], user_id, teacher)
    return {**row, "club_id": task["club_id"], "role": task["role"]}


def _progress(conn, club_id: str, task_id: str | None = None, pupil_id: str | None = None) -> list[dict]:
    rows = conn.execute(
        f"SELECT r.id AS read_id, p.user_id, m.book_id, b.page, b.pages, b.opened_at, COALESCE({db.PROGRESS}, 0) AS percent, "
        "(b.page IS NOT NULL AND b.pages IS NOT NULL) AS counted "
        "FROM club_reads r JOIN club_members p ON p.club_id = r.club_id AND p.role = 'member' "
        "LEFT JOIN club_read_members m ON m.read_id = r.id AND m.user_id = p.user_id LEFT JOIN books b ON b.id = m.book_id "
        "WHERE r.club_id = %s AND (%s::text IS NULL OR r.id = %s) AND (%s::text IS NULL OR p.user_id = %s)",
        (club_id, task_id, task_id, pupil_id, pupil_id),
    ).fetchall()
    return [{**r, "percent": round(float(r["percent"]), 1)} for r in rows]


def _tasks(conn, club_id: str) -> list[dict]:
    return conn.execute(
        "SELECT r.id, r.title, r.author, r.due_on, r.created_at, (SELECT COUNT(*) FROM class_questions q WHERE q.read_id = r.id) AS questions "
        "FROM club_reads r WHERE r.club_id = %s ORDER BY r.due_on NULLS LAST, r.created_at", (club_id,),
    ).fetchall()


def _pupils(conn, club_id: str) -> list[dict]:
    week = (datetime.now(timezone.utc) - timedelta(days=7)).isoformat(timespec="milliseconds")
    return conn.execute(
        "SELECT m.user_id AS id, COALESCE(x.full_name, u.name) AS name, u.character, m.joined_at, COALESCE(x.child, FALSE) AS child, "
        "x.parent_name AS parent, x.given_at, COALESCE(s.minutes, 0)::int AS minutes, s.last FROM club_members m JOIN users u ON u.id = m.user_id "
        "LEFT JOIN class_consents x ON x.club_id = m.club_id AND x.user_id = m.user_id "
        "LEFT JOIN LATERAL (SELECT SUM(z.minutes) FILTER (WHERE z.finished_at >= %s) AS minutes, MAX(z.finished_at) AS last "
        "  FROM reading_sessions z WHERE z.user_id = m.user_id AND z.status = 'completed' AND z.book_id IN "
        "  (SELECT k.book_id FROM club_read_members k JOIN club_reads r ON r.id = k.read_id WHERE k.user_id = m.user_id AND r.club_id = m.club_id)"
        ") s ON TRUE WHERE m.club_id = %s AND m.role = 'member' ORDER BY lower(COALESCE(x.full_name, u.name))", (week, club_id),
    ).fetchall()


def _answer_api(a: dict) -> dict:
    return {"choice": a["choice"], "text": a["text"], "correct": a["correct"], "comment": a["comment"], "at": a["created_at"]}


def _pupil_tasks(conn, club: dict, pupil_id: str, task_id: str | None = None, teacher: bool = False) -> list[dict]:
    """Tasks as the pupil sees them: a question further in the book than they have read comes without its text."""
    reached = {r["read_id"]: r for r in _progress(conn, club["id"], task_id, pupil_id)}
    questions = conn.execute(
        "SELECT q.*, a.user_id AS answered, a.choice, a.text AS answer, a.correct AS ok, a.comment, a.created_at AS at FROM class_questions q "
        "LEFT JOIN class_answers a ON a.question_id = q.id AND a.user_id = %s WHERE q.read_id = ANY(%s) ORDER BY q.percent, q.created_at",
        (pupil_id, list(reached)),
    ).fetchall()
    out = []
    for task in _tasks(conn, club["id"]):
        mine = reached.get(task["id"])
        if not mine:
            continue
        items = []
        for q in questions:
            if q["read_id"] != task["id"]:
                continue
            answered = q["answered"] is not None
            opened = teacher or answered or mine["percent"] >= q["percent"]
            items.append({
                "id": q["id"], "percent": q["percent"], "chapter": q["chapter"], "open": opened,
                "text": q["text"] if opened else None, "options": q["options"] if opened else None,
                "correct": q["correct"] if teacher or answered else None,
                "answer": _answer_api({"choice": q["choice"], "text": q["answer"], "correct": q["ok"], "comment": q["comment"],
                                       "created_at": q["at"]}) if answered else None,
            })
        out.append({
            "id": task["id"], "club_id": club["id"], "club": club["name"], "title": task["title"], "author": task["author"],
            "due_on": task["due_on"], "percent": mine["percent"], "page": mine["page"], "pages": mine["pages"], "counted": mine["counted"],
            "questions": items, **({} if teacher else {"book_id": mine["book_id"]}),
        })
    return out


def _teacher_task(conn, task: dict) -> dict:
    progress = {r["user_id"]: r for r in _progress(conn, task["club_id"], task["id"])}
    pupils = [{**{k: p[k] for k in ("id", "name", "character")}, **{k: progress[p["id"]][k] for k in ("percent", "counted", "page", "pages")}}
              for p in _pupils(conn, task["club_id"]) if p["id"] in progress]
    names = {p["id"]: p for p in pupils}
    questions = conn.execute("SELECT * FROM class_questions WHERE read_id = %s ORDER BY percent, created_at", (task["id"],)).fetchall()
    answers = conn.execute("SELECT * FROM class_answers WHERE question_id = ANY(%s) ORDER BY created_at", ([q["id"] for q in questions],)).fetchall()
    return {
        **{k: task[k] for k in ("id", "club_id", "title", "author", "due_on")}, "pupils": pupils,
        "questions": [{**{k: q[k] for k in ("id", "percent", "chapter", "text", "options", "correct")},
                       "answers": [{"user_id": a["user_id"], "name": names[a["user_id"]]["name"], "character": names[a["user_id"]]["character"], **_answer_api(a)}
                                   for a in answers if a["question_id"] == q["id"] and a["user_id"] in names]} for q in questions],
    }


def _view(conn, task_id: str, user_id: str) -> dict:
    task = _task(conn, task_id, user_id)
    if task["role"] == "owner":
        return _teacher_task(conn, task)
    club = _class(conn, task["club_id"], user_id)
    return _pupil_tasks(conn, club, user_id, task_id)[0]


def _overview(conn, club_id: str) -> dict:
    db.drop_stale_consents(conn, club_id)
    pupils, tasks = _pupils(conn, club_id), _tasks(conn, club_id)
    cells: dict[str, dict] = {p["id"]: {} for p in pupils}
    last = {p["id"]: [p["last"]] for p in pupils}
    for r in _progress(conn, club_id):
        cells[r["user_id"]][r["read_id"]] = {"percent": r["percent"], "counted": r["counted"], "answered": 0, "right": 0, "unchecked": 0}
        last[r["user_id"]].append(r["opened_at"])
    for a in conn.execute(
        "SELECT q.read_id, a.user_id, COUNT(*) AS answered, COUNT(*) FILTER (WHERE a.correct) AS right, "
        "COUNT(*) FILTER (WHERE a.correct IS NULL) AS unchecked, MAX(a.created_at) AS last FROM class_answers a "
        "JOIN class_questions q ON q.id = a.question_id JOIN club_reads r ON r.id = q.read_id WHERE r.club_id = %s GROUP BY 1, 2", (club_id,),
    ).fetchall():
        if a["user_id"] in cells:
            cells[a["user_id"]][a["read_id"]].update({k: a[k] for k in ("answered", "right", "unchecked")})
            last[a["user_id"]].append(a["last"])
    unchecked = conn.execute(
        "SELECT a.question_id, a.user_id, COALESCE(x.full_name, u.name) AS name, u.character, r.title, q.chapter, q.text AS question, a.text, "
        "a.created_at AS at FROM class_answers a JOIN class_questions q ON q.id = a.question_id JOIN club_reads r ON r.id = q.read_id "
        "JOIN club_members m ON m.club_id = r.club_id AND m.user_id = a.user_id JOIN users u ON u.id = a.user_id "
        "LEFT JOIN class_consents x ON x.club_id = r.club_id AND x.user_id = a.user_id "
        "WHERE r.club_id = %s AND a.correct IS NULL ORDER BY a.created_at LIMIT %s", (club_id, MAX_UNCHECKED),
    ).fetchall()
    waiting = conn.execute("SELECT user_id AS id, full_name AS name, created_at AS at FROM class_consents "
                           "WHERE club_id = %s AND given_at IS NULL ORDER BY created_at", (club_id,)).fetchall()
    return {
        "tasks": tasks, "waiting": waiting, "unchecked": unchecked,
        "pupils": [{**p, "name": p["name"] or ANONYMOUS, "last": max((x for x in last[p["id"]] if x), default=None), "tasks": cells[p["id"]]} for p in pupils],
    }


# The class

@router.get("/clubs/{club_id}/class")
def overview(club_id: PathId, user_id: str = Depends(current_user_id)):
    with db.connect() as conn:
        club = _class(conn, club_id, user_id)
        if club["role"] == "owner":
            return _overview(conn, club_id)
        return {"tasks": _pupil_tasks(conn, club, user_id)}


@router.get("/clubs/{club_id}/pupils/{pupil_id}")
def pupil(club_id: PathId, pupil_id: PathId, user_id: str = Depends(current_user_id)):
    with db.connect() as conn:
        club = _class(conn, club_id, user_id, teacher=True)
        found = next((p for p in _pupils(conn, club_id) if p["id"] == pupil_id), None)
        if not found:
            raise HTTPException(404, "Ученик не найден")
        return {**found, "name": found["name"] or ANONYMOUS, "tasks": _pupil_tasks(conn, club, pupil_id, teacher=True)}


REPORT = {
    "ru": ["Ученик", "Книга", "Автор", "Срок", "Прочитано, %", "Состояние", "Ответов", "Вопросов", "Верных", "Минут за неделю"],
    "kk": ["Оқушы", "Кітап", "Автор", "Мерзімі", "Оқылғаны, %", "Күйі", "Жауап", "Сұрақ", "Дұрысы", "Аптадағы минут"],
}
STATES = {"ru": {"done": "прочитано", "late": "не успевает", "on": "читает"}, "kk": {"done": "оқылды", "late": "үлгермеді", "on": "оқып жүр"}}


@router.get("/clubs/{club_id}/report")
def report(club_id: PathId, lang: Literal["ru", "kk"] = "kk", tz: int = Query(0, ge=-840, le=840), user_id: str = Depends(current_user_id)):
    with db.connect() as conn:
        _class(conn, club_id, user_id, teacher=True)
        data = _overview(conn, club_id)
    today = (datetime.now(timezone.utc) - timedelta(minutes=tz)).date()
    out = io.StringIO()
    writer = csv.writer(out, delimiter=";")
    writer.writerow(REPORT[lang])
    for p in data["pupils"]:
        for task in data["tasks"]:
            c = p["tasks"][task["id"]]
            state = "done" if c["percent"] >= DONE else "late" if task["due_on"] and task["due_on"] < today else "on"
            writer.writerow([cell(p["name"]), cell(task["title"]), cell(task["author"]), task["due_on"] or "", round(c["percent"]), STATES[lang][state],
                             c["answered"], task["questions"], c["right"], p["minutes"]])
    return Response("\ufeff" + out.getvalue(), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": f'attachment; filename="class-{today}.csv"'})


# Books with deadlines

@router.get("/clubs/tasks")
def my_tasks(user_id: str = Depends(current_user_id)):
    with db.connect() as conn:
        classes = conn.execute("SELECT c.id, c.name FROM clubs c JOIN club_members m ON m.club_id = c.id AND m.user_id = %s AND m.role = 'member' "
                               "WHERE c.kind = 'class' ORDER BY m.joined_at", (user_id,)).fetchall()
        return [task for club in classes for task in _pupil_tasks(conn, club, user_id)]


@router.post("/clubs/{club_id}/tasks", status_code=201)
async def add_task(club_id: PathId, data: TaskIn, user_id: str = Depends(current_user_id)):
    task_id = str(uuid.uuid4())

    def save() -> dict:
        with db.connect() as conn:
            _class(conn, club_id, user_id, teacher=True)
            conn.execute("SELECT 1 FROM clubs WHERE id = %s FOR UPDATE", (club_id,))
            if conn.execute("SELECT COUNT(*) AS n FROM club_reads WHERE club_id = %s", (club_id,)).fetchone()["n"] >= MAX_TASKS:
                raise HTTPException(409, "В классе уже 40 книг. Удалите старые задания")
            conn.execute("INSERT INTO club_reads (id, club_id, title, author, due_on, created_by, created_at) VALUES (%s, %s, %s, %s, %s, %s, %s)",
                         (task_id, club_id, data.title, data.author, data.due_on, user_id, now_iso()))
            return _view(conn, task_id, user_id)

    task = await run_in_threadpool(save)
    await _tell(club_id, user_id)
    notifier.new_task(club_id, user_id, data.title)
    return task


async def _tell(club_id: str, teacher_id: str) -> None:
    """Pupils who are online reload their tasks."""
    members = await run_in_threadpool(db.club_members, club_id)
    await hall.notify([m["id"] for m in members if m["id"] != teacher_id], {"type": "class", "club": club_id})


@router.get("/clubs/tasks/{task_id}")
def get_task(task_id: PathId, user_id: str = Depends(current_user_id)):
    with db.connect() as conn:
        return _view(conn, task_id, user_id)


@router.put("/clubs/tasks/{task_id}")
def edit_task(task_id: PathId, data: TaskIn, user_id: str = Depends(current_user_id)):
    with db.connect() as conn:
        task = _task(conn, task_id, user_id, teacher=True)
        conn.execute("UPDATE club_reads SET title = %s, author = %s, due_on = %s WHERE id = %s", (data.title, data.author, data.due_on, task_id))
        if data.due_on != task["due_on"]:
            conn.execute("UPDATE club_read_members SET reminded = FALSE WHERE read_id = %s", (task_id,))
        return _view(conn, task_id, user_id)


@router.delete("/clubs/tasks/{task_id}", status_code=204)
def delete_task(task_id: PathId, user_id: str = Depends(current_user_id)):
    with db.connect() as conn:
        _task(conn, task_id, user_id, teacher=True)
        conn.execute("DELETE FROM club_reads WHERE id = %s", (task_id,))


@router.put("/clubs/tasks/{task_id}/me")
def my_progress(task_id: PathId, data: ReadMine, user_id: str = Depends(current_user_id)):
    fields = data.model_dump(exclude_unset=True)
    if fields.get("percent", 0) is None:
        raise HTTPException(422, "Поле не может быть пустым")
    with db.connect() as conn:
        if _task(conn, task_id, user_id)["role"] == "owner":
            raise HTTPException(409, "Это задание для учеников")
        if data.book_id and not conn.execute("SELECT 1 FROM books WHERE id = %s AND user_id = %s", (data.book_id, user_id)).fetchone():
            raise HTTPException(404, "Книга не найдена")
        conn.execute("INSERT INTO club_read_members (read_id, user_id, joined_at) VALUES (%s, %s, %s) ON CONFLICT DO NOTHING",
                     (task_id, user_id, now_iso()))
        for name, value in fields.items():
            conn.execute(f"UPDATE club_read_members SET {name} = %s WHERE read_id = %s AND user_id = %s", (value, task_id, user_id))
        return _view(conn, task_id, user_id)


# Questions

@router.post("/clubs/tasks/{task_id}/questions", status_code=201)
def add_question(task_id: PathId, data: QuestionIn, user_id: str = Depends(current_user_id)):
    with db.connect() as conn:
        _task(conn, task_id, user_id, teacher=True)
        conn.execute("SELECT 1 FROM club_reads WHERE id = %s FOR UPDATE", (task_id,))
        if conn.execute("SELECT COUNT(*) AS n FROM class_questions WHERE read_id = %s", (task_id,)).fetchone()["n"] >= MAX_QUESTIONS:
            raise HTTPException(409, "К книге уже есть 40 вопросов")
        conn.execute("INSERT INTO class_questions (id, read_id, percent, chapter, text, options, correct, created_at) "
                     "VALUES (%s, %s, %s, %s, %s, %s, %s, %s)",
                     (str(uuid.uuid4()), task_id, data.percent, data.chapter, data.text, data.options, data.correct, now_iso()))
        return _view(conn, task_id, user_id)


@router.put("/clubs/questions/{question_id}")
def edit_question(question_id: PathId, data: QuestionIn, user_id: str = Depends(current_user_id)):
    with db.connect() as conn:
        question = _question(conn, question_id, user_id, teacher=True)
        conn.execute("SELECT 1 FROM class_questions WHERE id = %s FOR UPDATE", (question_id,))
        if conn.execute("SELECT 1 FROM class_answers WHERE question_id = %s LIMIT 1", (question_id,)).fetchone():
            raise HTTPException(409, "На вопрос уже ответили, изменить его нельзя")
        conn.execute("UPDATE class_questions SET percent = %s, chapter = %s, text = %s, options = %s, correct = %s WHERE id = %s",
                     (data.percent, data.chapter, data.text, data.options, data.correct, question_id))
        return _view(conn, question["read_id"], user_id)


@router.delete("/clubs/questions/{question_id}")
def delete_question(question_id: PathId, user_id: str = Depends(current_user_id)):
    with db.connect() as conn:
        question = _question(conn, question_id, user_id, teacher=True)
        conn.execute("DELETE FROM class_questions WHERE id = %s", (question_id,))
        return _view(conn, question["read_id"], user_id)


@router.put("/clubs/questions/{question_id}/answer")
def answer(question_id: PathId, data: AnswerIn, user_id: str = Depends(current_user_id)):
    retry = answering.retry_after(user_id)
    if retry:
        raise auth._too_many(retry)
    answering.hit(user_id)
    with db.connect() as conn:
        # The lock keeps the teacher from changing the question between the check and the answer.
        conn.execute("SELECT 1 FROM class_questions WHERE id = %s FOR SHARE", (question_id,))
        q = _question(conn, question_id, user_id)
        if q["role"] == "owner":
            raise HTTPException(409, "Это задание для учеников")
        if _progress(conn, q["club_id"], q["read_id"], user_id)[0]["percent"] < q["percent"]:
            raise HTTPException(409, "Вопрос откроется, когда вы дочитаете до этого места")
        if q["options"]:
            if data.choice is None or data.text is not None or data.choice >= len(q["options"]):
                raise HTTPException(422, "Выберите вариант ответа")
        elif data.text is None or data.choice is not None:
            raise HTTPException(422, "Напишите ответ")
        # Only a written answer that the teacher has returned may be given again.
        saved = conn.execute(
            "INSERT INTO class_answers (question_id, user_id, choice, text, correct, created_at) VALUES (%s, %s, %s, %s, %s, %s) "
            "ON CONFLICT (question_id, user_id) DO UPDATE SET text = EXCLUDED.text, correct = NULL, created_at = EXCLUDED.created_at "
            "WHERE class_answers.text IS NOT NULL AND class_answers.correct IS NOT TRUE",
            (question_id, user_id, data.choice, data.text, data.choice == q["correct"] if q["options"] else None, now_iso()),
        ).rowcount
        if not saved:
            raise HTTPException(409, "Вы уже ответили на этот вопрос")
        return _view(conn, q["read_id"], user_id)


def _check(question_id: str, pupil_id: str, data: AnswerCheck, user_id: str) -> dict:
    with db.connect() as conn:
        q = _question(conn, question_id, user_id, teacher=True)
        if q["options"]:
            raise HTTPException(409, "Ответы с вариантами проверяются сами")
        if not conn.execute("UPDATE class_answers SET correct = %s, comment = %s WHERE question_id = %s AND user_id = %s",
                            (data.correct, data.comment, question_id, pupil_id)).rowcount:
            raise HTTPException(404, "Ответ не найден")
        return q


@router.put("/clubs/questions/{question_id}/answers/{pupil_id}", status_code=204)
async def check_answer(question_id: PathId, pupil_id: PathId, data: AnswerCheck, user_id: str = Depends(current_user_id)):
    q = await run_in_threadpool(_check, question_id, pupil_id, data, user_id)
    await hall.notify([pupil_id], {"type": "class", "club": q["club_id"], "task": q["read_id"]})


# Consent of a parent. The link is the key: a parent needs no account.

@router.get("/clubs/waiting")
def my_waiting(user_id: str = Depends(current_user_id)):
    with db.connect() as conn:
        return conn.execute("SELECT x.club_id AS id, c.name, x.code, x.created_at AS at FROM class_consents x JOIN clubs c ON c.id = x.club_id "
                            "WHERE x.user_id = %s AND x.given_at IS NULL ORDER BY x.created_at", (user_id,)).fetchall()


def _by_code(conn, code: str) -> dict:
    row = conn.execute(
        "SELECT x.*, c.name AS club, c.owner_id, t.name AS teacher FROM class_consents x JOIN clubs c ON c.id = x.club_id "
        "JOIN users t ON t.id = c.owner_id WHERE x.code = %s FOR UPDATE OF x", (code,),
    ).fetchone()
    if not row:
        raise HTTPException(404, "Ссылка не действует: согласие отозвано или класс закрыт")
    return row


def _consent_api(row: dict) -> dict:
    return {"pupil": row["full_name"], "class": row["club"], "teacher": row["teacher"] or ANONYMOUS, "rules": RULES, "operator": OPERATOR,
            "parent": row["parent_name"], "given_at": row["given_at"]}


def _limit_consent(request: Request) -> None:
    key = request.client.host if request.client else "unknown"
    retry = consent_tries.retry_after(key)
    if retry:
        raise auth._too_many(retry)
    consent_tries.hit(key)


@router.get("/consent/{code}")
def consent_page(code: ConsentCode, request: Request):
    _limit_consent(request)
    with db.connect() as conn:
        return _consent_api(_by_code(conn, code))


def _give(code: str, data: ParentConsent, viewer: str | None) -> dict:
    check_rules(data.rules)
    with db.connect() as conn:
        row = _by_code(conn, code)
        if viewer == row["user_id"]:
            raise HTTPException(403, "Согласие даёт взрослый. Откройте ссылку на телефоне мамы или папы")
        if row["given_at"]:
            raise HTTPException(409, "Согласие уже дано")
        now = now_iso()
        conn.execute("UPDATE class_consents SET parent_name = %s, rules = %s, given_at = %s WHERE code = %s", (data.parent, data.rules, now, code))
        conn.execute("INSERT INTO club_members (club_id, user_id, role, joined_at) VALUES (%s, %s, 'member', %s) ON CONFLICT DO NOTHING",
                     (row["club_id"], row["user_id"], now))
        return {**row, "parent_name": data.parent, "given_at": now}


@router.post("/consent/{code}")
async def give_consent(code: ConsentCode, data: ParentConsent, request: Request, token: str | None = Cookie(None, alias=auth.COOKIE)):
    _limit_consent(request)
    viewer = await run_in_threadpool(auth.user_id_from_token, token)
    row = await run_in_threadpool(_give, code, data, viewer)
    await hall.notify([row["user_id"], row["owner_id"]], {"type": "class", "club": row["club_id"], "joined": row["user_id"]})
    return _consent_api(row)


def _withdraw(code: str) -> dict:
    with db.connect() as conn:
        row = _by_code(conn, code)
        db.drop_member(conn, row["club_id"], row["user_id"])
        return row


@router.delete("/consent/{code}", status_code=204)
async def withdraw_consent(code: ConsentCode, request: Request):
    _limit_consent(request)
    row = await run_in_threadpool(_withdraw, code)
    await hall.revoke(row["club_id"], {row["user_id"]})
    await hall.notify([row["user_id"], row["owner_id"]], {"type": "class", "club": row["club_id"]})
