#!/usr/bin/env python3
"""diboard lead notifier: accepts the site contact form and delivers it to Telegram.

The service listens on loopback only. nginx proxies POST /api/lead to it.
Configuration comes from environment variables (systemd EnvironmentFile);
secrets are never stored in the repository or exposed by the health endpoint.
"""

from __future__ import annotations

import hashlib
import html
import json
import os
import re
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

SERVICE_NAME = "diboard-lead"
MAX_BODY_BYTES = 24 * 1024
ALLOWED_SERVICES = {
    "Новый сайт",
    "Редизайн сайта",
    "Дизайн и брендинг",
    "Интернет-магазин",
    "3D-графика и модели",
    "Продвижение и реклама",
    "Поддержка и доработки",
    "Пока не определился",
}
ALLOWED_BUDGETS = {
    "",
    "До 150 000 ₽",
    "150–300 тыс. ₽",
    "300–600 тыс. ₽",
    "Более 600 тыс. ₽",
    "Нужна помощь с оценкой",
}
EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$")
TELEGRAM_RE = re.compile(r"^@[A-Za-z0-9_]{4,32}$")
PHONE_RE = re.compile(r"^\+?[0-9][0-9\s\-()]{8,22}$")
HEX_IP_RE = re.compile(r"^[0-9a-fA-F:.]{2,64}$")


def log(message: str) -> None:
    stamp = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    print(f"{stamp} {SERVICE_NAME}: {message}", flush=True)


def read_settings() -> dict[str, Any]:
    def env(name: str, default: str = "") -> str:
        return os.environ.get(name, default).strip()

    origins = {
        item.strip().rstrip("/")
        for item in env(
            "DIBOARD_LEAD_ALLOWED_ORIGINS",
            "https://diboard.ru,https://www.diboard.ru",
        ).split(",")
        if item.strip()
    }
    try:
        port = int(env("DIBOARD_LEAD_PORT", "8787"))
    except ValueError:
        port = 8787
    try:
        rate_seconds = max(0, int(env("DIBOARD_LEAD_RATE_SECONDS", "20")))
    except ValueError:
        rate_seconds = 20
    return {
        "host": env("DIBOARD_LEAD_HOST", "127.0.0.1"),
        "port": port,
        "token": env("DIBOARD_TG_TOKEN"),
        "chat_id": env("DIBOARD_TG_CHAT_ID"),
        "api_base": env("DIBOARD_TELEGRAM_API_BASE", "https://api.telegram.org").rstrip("/"),
        "allowed_origins": origins,
        "rate_file": env("DIBOARD_LEAD_RATE_FILE", "/tmp/diboard-lead-rate.json"),
        "rate_seconds": rate_seconds,
        "rate_hourly": 12,
    }


SETTINGS = read_settings()


def telegram_configured() -> bool:
    token = SETTINGS.get("token", "")
    chat_id = SETTINGS.get("chat_id", "")
    if not token or not chat_id:
        return False
    if token.lower() in {"changeme", "placeholder"} or ":" not in token:
        return False
    return bool(re.match(r"^[0-9]{5,}:[A-Za-z0-9_-]{20,}$", token))


def text_value(value: Any) -> str:
    if not isinstance(value, str):
        return ""
    value = value.replace("\r\n", "\n").replace("\r", "\n")
    value = "".join(ch for ch in value if ch in "\n\t" or ord(ch) >= 32)
    return value.strip()


def one_line(value: Any) -> str:
    return re.sub(r"\s+", " ", text_value(value)).strip()


def valid_contact(value: str) -> bool:
    if not value or len(value) > 120 or "\n" in value:
        return False
    if EMAIL_RE.fullmatch(value) or TELEGRAM_RE.fullmatch(value):
        return True
    if PHONE_RE.fullmatch(value):
        return True
    return False


def validate_payload(payload: dict[str, Any]) -> tuple[dict[str, Any], dict[str, str]]:
    errors: dict[str, str] = {}
    name = one_line(payload.get("name"))
    if len(name) < 2:
        errors["name"] = "Напишите, как к вам обращаться."
    elif len(name) > 80:
        errors["name"] = "Имя должно быть короче 80 символов."

    contact = one_line(payload.get("contact"))
    if not contact:
        errors["contact"] = "Оставьте email или ник в Telegram."
    elif not valid_contact(contact):
        errors["contact"] = "Укажите email, телефон или Telegram-ник, начинающийся с @."

    service = one_line(payload.get("service"))
    if not service:
        errors["service"] = "Выберите, что нужно сделать."
    elif service not in ALLOWED_SERVICES:
        errors["service"] = "Неизвестный тип задачи."

    budget = one_line(payload.get("budget"))
    if budget not in ALLOWED_BUDGETS:
        errors["budget"] = "Неизвестный вариант бюджета."

    message = text_value(payload.get("message"))
    if len(message) < 10:
        errors["message"] = "Опишите задачу хотя бы в одном предложении."
    elif len(message) > 3000:
        errors["message"] = "Описание задачи должно быть короче 3000 символов."

    consent = payload.get("consent")
    if consent not in (True, "true", "on", "1", 1):
        errors["consent"] = "Нужно согласие на обработку данных."

    page = one_line(payload.get("page"))
    if page and (len(page) > 300 or not re.match(r"^https?://", page)):
        page = ""

    data = {
        "name": name,
        "contact": contact,
        "service": service,
        "budget": budget,
        "message": message,
        "page": page,
    }
    return data, errors


def build_telegram_message(data: dict[str, Any]) -> str:
    msk = timezone(timedelta(hours=3))
    stamp = datetime.now(msk).strftime("%d.%m.%Y, %H:%M МСК")
    lines = [
        "<b>Новая заявка с сайта diboard.ru</b>",
        "",
        f"<b>Имя:</b> {html.escape(data['name'], quote=False)}",
        f"<b>Контакт:</b> {html.escape(data['contact'], quote=False)}",
        f"<b>Задача:</b> {html.escape(data['service'], quote=False)}",
        f"<b>Бюджет:</b> {html.escape(data['budget'] or 'не указан', quote=False)}",
        "",
        "<b>Описание задачи:</b>",
        html.escape(data["message"], quote=False),
        "",
        f"<i>{stamp}</i>",
    ]
    return "\n".join(lines)


def send_telegram(text: str) -> tuple[bool, str]:
    if not telegram_configured():
        return False, "not_configured"
    url = f"{SETTINGS['api_base']}/bot{SETTINGS['token']}/sendMessage"
    payload = json.dumps(
        {
            "chat_id": SETTINGS["chat_id"],
            "text": text,
            "parse_mode": "HTML",
            "disable_web_page_preview": True,
        },
        ensure_ascii=False,
    ).encode("utf-8")
    request = urllib.request.Request(
        url,
        data=payload,
        headers={"Content-Type": "application/json; charset=utf-8"},
        method="POST",
    )
    status = 0
    raw = b""
    try:
        with urllib.request.urlopen(request, timeout=14) as response:
            status = response.status
            raw = response.read(65536)
    except urllib.error.HTTPError as error:
        status = error.code
        raw = error.read(65536)
    except Exception as error:  # noqa: BLE001 - network errors must not leak secrets
        log(f"telegram network error: {type(error).__name__}")
        return False, "network"
    try:
        result = json.loads(raw.decode("utf-8", "replace"))
    except (ValueError, UnicodeError):
        result = {}
    if 200 <= status < 300 and isinstance(result, dict) and result.get("ok") is True:
        return True, "ok"
    description = result.get("description") if isinstance(result, dict) else ""
    log(f"telegram api error: status={status} description={str(description)[:160]}")
    return False, "api"


_RATE_LOCK = threading.Lock()
_RATE_MEMORY: dict[str, list[float]] = {}


def rate_key(ip: str) -> str:
    return hashlib.sha256(ip.encode("utf-8", "replace")).hexdigest()[:24]


def check_rate_limit(ip: str) -> int:
    """Return 0 if allowed, otherwise seconds to wait. Thread-safe, persisted in temp."""
    now = time.time()
    key = rate_key(ip)
    with _RATE_LOCK:
        stamps: list[float] = []
        path = Path(SETTINGS["rate_file"])
        try:
            stored = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(stored, dict):
                stamps = [float(v) for v in stored.get(key, []) if isinstance(v, (int, float))]
        except (OSError, ValueError, TypeError):
            stamps = []
        stamps = [v for v in stamps if now - v < 3600]
        last = max(stamps) if stamps else 0.0
        if SETTINGS["rate_seconds"] and now - last < SETTINGS["rate_seconds"]:
            return max(1, int(SETTINGS["rate_seconds"] - (now - last)) + 1)
        if len(stamps) >= SETTINGS["rate_hourly"]:
            return max(1, int(3600 - (now - min(stamps))))
        stamps.append(now)
        _RATE_MEMORY[key] = stamps
        try:
            all_stamps: dict[str, list[float]] = {}
            if path.exists():
                loaded = json.loads(path.read_text(encoding="utf-8"))
                if isinstance(loaded, dict):
                    all_stamps = loaded
            all_stamps = {
                k: [float(v) for v in vals if isinstance(v, (int, float)) and now - float(v) < 3600]
                for k, vals in all_stamps.items()
                if isinstance(vals, list)
            }
            all_stamps = {k: v for k, v in all_stamps.items() if v}
            all_stamps[key] = stamps
            tmp = path.with_name(path.name + f".{os.getpid()}.tmp")
            tmp.write_text(json.dumps(all_stamps), encoding="utf-8")
            os.replace(tmp, path)
        except (OSError, ValueError, TypeError) as error:
            log(f"rate store warning: {type(error).__name__}")
        return 0


class LeadHandler(BaseHTTPRequestHandler):
    server_version = SERVICE_NAME
    sys_version = ""

    def log_message(self, fmt: str, *args: Any) -> None:  # noqa: A003
        # Never log request bodies or query strings (they may contain contacts).
        log(f"{self.command} {self.path.split('?', 1)[0]} -> {fmt % args}")

    def send_json(self, status: int, payload: dict[str, Any], extra_headers: dict[str, str] | None = None) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        if extra_headers:
            for key, value in extra_headers.items():
                self.send_header(key, value)
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:  # noqa: N802
        if self.path.split("?", 1)[0] == "/health":
            self.send_json(200, {"ok": True, "service": SERVICE_NAME, "configured": telegram_configured()})
            return
        if self.path.split("?", 1)[0] in ("/api/lead", "/lead"):
            self.send_json(405, {"ok": False, "code": "method_not_allowed", "message": "Используйте POST."}, {"Allow": "POST"})
            return
        self.send_json(404, {"ok": False, "code": "not_found", "message": "Not found"})

    def do_POST(self) -> None:  # noqa: N802
        if self.path.split("?", 1)[0] not in ("/api/lead", "/lead"):
            self.send_json(404, {"ok": False, "code": "not_found", "message": "Not found"})
            return

        origin = (self.headers.get("Origin") or "").strip().rstrip("/")
        if origin and origin not in SETTINGS["allowed_origins"]:
            self.send_json(403, {"ok": False, "code": "forbidden_origin", "message": "Запрос отклонён."})
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        if length <= 0:
            self.send_json(400, {"ok": False, "code": "empty_body", "message": "Пустой запрос."})
            return
        if length > MAX_BODY_BYTES:
            self.send_json(413, {"ok": False, "code": "too_large", "message": "Слишком большой запрос."})
            return
        raw = self.rfile.read(length)
        content_type = (self.headers.get("Content-Type") or "").lower()
        try:
            if "application/json" in content_type:
                payload = json.loads(raw.decode("utf-8"))
            elif "application/x-www-form-urlencoded" in content_type:
                parsed = urllib.parse.parse_qs(raw.decode("utf-8"), keep_blank_values=True)
                payload = {key: values[0] for key, values in parsed.items() if values}
                if "consent" in payload:
                    payload["consent"] = payload["consent"].lower() in ("on", "1", "true", "yes")
            else:
                self.send_json(415, {"ok": False, "code": "unsupported_media_type", "message": "Ожидается JSON."})
                return
        except (ValueError, UnicodeError):
            self.send_json(400, {"ok": False, "code": "bad_json", "message": "Некорректный формат запроса."})
            return
        if not isinstance(payload, dict):
            self.send_json(400, {"ok": False, "code": "bad_json", "message": "Некорректный формат запроса."})
            return

        # Honeypot: silently accept bot submissions without sending anything.
        if text_value(payload.get("website")):
            self.send_json(200, {"ok": True})
            return

        started = payload.get("startedAt")
        if isinstance(started, (int, float)) and started > 0:
            elapsed_ms = int(time.time() * 1000 - float(started))
            if elapsed_ms < 800:
                self.send_json(
                    422,
                    {"ok": False, "code": "too_fast", "message": "Проверьте поля и попробуйте отправить ещё раз."},
                )
                return

        data, errors = validate_payload(payload)
        if errors:
            self.send_json(
                422,
                {"ok": False, "code": "validation", "message": "Проверьте заполнение полей.", "errors": errors},
            )
            return

        ip = (self.headers.get("X-Real-IP") or "").strip()
        if not ip or not HEX_IP_RE.fullmatch(ip):
            ip = self.client_address[0] if self.client_address else "unknown"
        retry_after = check_rate_limit(ip)
        if retry_after > 0:
            self.send_json(
                429,
                {
                    "ok": False,
                    "code": "rate_limited",
                    "message": "Слишком много заявок подряд. Попробуйте через минуту или напишите на hello@diboard.ru.",
                },
                {"Retry-After": str(min(retry_after, 3600))},
            )
            return

        if not telegram_configured():
            log("telegram credentials are not configured; lead was not sent")
            self.send_json(
                503,
                {
                    "ok": False,
                    "code": "not_configured",
                    "message": "Автоматическая отправка временно недоступна. Напишите нам на hello@diboard.ru.",
                },
            )
            return

        sent, reason = send_telegram(build_telegram_message(data))
        if not sent:
            self.send_json(
                502,
                {
                    "ok": False,
                    "code": "telegram_failed",
                    "message": "Не удалось доставить заявку. Попробуйте ещё раз или напишите на hello@diboard.ru.",
                },
            )
            return
        log("lead delivered to telegram")
        self.send_json(200, {"ok": True})


class LeadServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def main() -> int:
    server = LeadServer((SETTINGS["host"], SETTINGS["port"]), LeadHandler)
    log(f"listening on {SETTINGS['host']}:{SETTINGS['port']} (telegram configured: {telegram_configured()})")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
