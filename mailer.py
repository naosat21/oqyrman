import html
import logging
import os
import smtplib
import ssl
from email.message import EmailMessage
from email.utils import formataddr, formatdate, make_msgid, parseaddr
from urllib.parse import urlsplit

log = logging.getLogger("mailer")

LOOPBACK = {"127.0.0.1", "localhost", "::1"}


def _env(name: str, default: str = "") -> str:
    return os.environ.get(name, default).strip()


def _app_url(raw: str) -> str:
    parts = urlsplit(raw)
    secure = parts.scheme == "https" or (parts.scheme == "http" and parts.hostname in LOOPBACK)
    if not secure or not parts.hostname or parts.query or parts.fragment or parts.username:
        return ""
    return f"{parts.scheme}://{parts.netloc}{parts.path.rstrip('/')}"


HOST = _env("SMTP_HOST")
PORT = int(_env("SMTP_PORT", "587") or 587)
USER = _env("SMTP_USER")
PASSWORD = os.environ.get("SMTP_PASSWORD", "")
SECURITY = _env("SMTP_SECURITY", "ssl" if PORT == 465 else "starttls").lower()
SENDER = parseaddr(_env("SMTP_FROM", USER))[1]
APP_URL = _app_url(_env("APP_URL"))
TIMEOUT = 15

ready = bool(
    HOST and SENDER and "@" in SENDER and APP_URL
    and (SECURITY in ("ssl", "starttls") or (SECURITY == "none" and HOST in LOOPBACK))
)

TEXTS = {
    "ru": {
        "subject": "Сброс пароля в Oqyrman",
        "lead": "Мы получили запрос на сброс пароля для вашего аккаунта Oqyrman.",
        "action": "Задать новый пароль",
        "ttl": "Ссылка действительна {n} минут и может быть использована только один раз.",
        "ignore": "Если вы не запрашивали сброс, просто проигнорируйте это письмо — пароль останется прежним.",
    },
    "kk": {
        "subject": "Oqyrman құпиясөзін қалпына келтіру",
        "lead": "Oqyrman аккаунтыңыздың құпиясөзін қалпына келтіру туралы сұраныс алдық.",
        "action": "Жаңа құпиясөз орнату",
        "ttl": "Сілтеме {n} минут жарамды және тек бір рет қолданылады.",
        "ignore": "Егер сұранысты сіз жібермесеңіз, бұл хатқа мән бермеңіз — құпиясөз өзгермейді.",
    },
}


def _message(to: str, link: str, lang: str, ttl_minutes: int) -> EmailMessage:
    t = TEXTS.get(lang, TEXTS["ru"])
    ttl = t["ttl"].format(n=ttl_minutes)
    msg = EmailMessage()
    msg["Subject"] = t["subject"]
    msg["From"] = formataddr(("Oqyrman", SENDER))
    msg["To"] = to
    msg["Date"] = formatdate(localtime=False)
    msg["Message-ID"] = make_msgid(domain=SENDER.rsplit("@", 1)[1])
    msg["Auto-Submitted"] = "auto-generated"
    msg.set_content(f"{t['lead']}\n\n{t['action']}: {link}\n\n{ttl}\n{t['ignore']}\n")
    safe_link = html.escape(link, quote=True)
    msg.add_alternative(
        f"""<!doctype html><html><body style="margin:0;padding:24px;background:#f5f1ea;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#2b2622">
<div style="max-width:480px;margin:0 auto;background:#fff;border-radius:16px;padding:28px">
<h1 style="margin:0 0 12px;font-size:22px">Oqyrman</h1>
<p style="margin:0 0 20px;font-size:15px;line-height:1.5">{html.escape(t['lead'])}</p>
<p style="margin:0 0 20px"><a href="{safe_link}" style="display:inline-block;padding:12px 22px;border-radius:12px;background:#2a7766;color:#fff;text-decoration:none;font-weight:600">{html.escape(t['action'])}</a></p>
<p style="margin:0 0 6px;font-size:13px;color:#7a6f66">{html.escape(ttl)}</p>
<p style="margin:0;font-size:13px;color:#7a6f66">{html.escape(t['ignore'])}</p>
</div></body></html>""",
        subtype="html",
    )
    return msg


def _send(msg: EmailMessage) -> None:
    context = ssl.create_default_context()
    if SECURITY == "ssl":
        server = smtplib.SMTP_SSL(HOST, PORT, timeout=TIMEOUT, context=context)
    else:
        server = smtplib.SMTP(HOST, PORT, timeout=TIMEOUT)
    with server:
        if SECURITY == "starttls":
            server.starttls(context=context)
        if USER:
            server.login(USER, PASSWORD)
        server.send_message(msg)


def send_password_reset(to: str, token: str, lang: str, ttl_minutes: int) -> None:
    try:
        _send(_message(to, f"{APP_URL}/#reset={token}", lang, ttl_minutes))
    except (OSError, smtplib.SMTPException):
        log.exception("Password reset email was not delivered")
