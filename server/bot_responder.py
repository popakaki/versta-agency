#!/usr/bin/env python3
"""diboard Telegram bot responder.

Answers the basic public commands of @diboard_bot:
/start, /site, /contact, /help. Lead notifications are handled separately
by lead_service.py; this process only makes the bot's command menu useful.
"""

from __future__ import annotations

import json
import os
import time
import urllib.error
import urllib.request
from pathlib import Path

SITE = "https://diboard.ru/"
CONTACT = "https://diboard.ru/#contact"
CASES = "https://diboard.ru/#cases"
EMAIL = "hello@diboard.ru"
BOT_USERNAME = "diboard_bot"

COMMANDS = [
    {"command": "start", "description": "Открыть меню и ссылки"},
    {"command": "site", "description": "Перейти на diboard.ru"},
    {"command": "contact", "description": "Обсудить проект"},
    {"command": "help", "description": "Помощь по боту"},
]

WELCOME = (
    "Здравствуйте! Это официальный бот diboard — digital-агентства.\n\n"
    "Создаём сайты, разрабатываем айдентику, делаем 3D-графику и помогаем с продвижением.\n\n"
    "Через бота приходят уведомления о новых заявках с сайта diboard.ru. "
    "Выберите, что открыть:"
)
SITE_TEXT = (
    "Сайт diboard: https://diboard.ru/\n"
    "Услуги, кейсы, 3D-студия и контакты — на главной."
)
CONTACT_TEXT = (
    "Обсудить проект можно на сайте: https://diboard.ru/#contact\n"
    f"Или напишите на {EMAIL} — ответим в течение рабочего дня."
)
HELP_TEXT = (
    "Что умеет бот:\n"
    "• /start — меню и ссылки\n"
    "• /site — открыть сайт\n"
    "• /contact — связаться с нами\n"
    "• /help — эта подсказка\n\n"
    "Уведомления о новых заявках с сайта приходят сюда автоматически. "
    f"Вопросы по проекту — на {EMAIL}."
)
FALLBACK_TEXT = (
    "Я бот diboard и отвечаю на команды /start, /site, /contact и /help.\n\n"
    f"Чтобы обсудить проект, оставьте заявку: {CONTACT} или напишите на {EMAIL}."
)

KEYBOARDS = {
    "start": {
        "inline_keyboard": [
            [{"text": "Открыть сайт", "url": SITE}, {"text": "Кейсы", "url": CASES}],
            [{"text": "Обсудить проект", "url": CONTACT}],
        ]
    },
    "site": {"inline_keyboard": [[{"text": "Открыть diboard.ru", "url": SITE}]]},
    "contact": {"inline_keyboard": [[{"text": "Оставить заявку", "url": CONTACT}]]},
}

TOKEN = os.environ.get("DIBOARD_TG_TOKEN", "").strip()
API_BASE = os.environ.get("DIBOARD_TELEGRAM_API_BASE", "https://api.telegram.org").rstrip("/")
STATE_FILE = Path(os.environ.get("DIBOARD_BOT_STATE_FILE", "/tmp/diboard-bot-offset.json"))


def log(message: str) -> None:
    print(f"{time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())} diboard-bot: {message}", flush=True)


def api_call(method: str, payload: dict | None = None, timeout: int = 20) -> dict | None:
    if not TOKEN:
        return None
    url = f"{API_BASE}/bot{TOKEN}/{method}"
    data = json.dumps(payload, ensure_ascii=False).encode("utf-8") if payload is not None else None
    request = urllib.request.Request(
        url,
        data=data,
        headers={"Content-Type": "application/json; charset=utf-8"} if data is not None else {},
        method="POST" if data is not None else "GET",
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            result = json.loads(response.read(65536).decode("utf-8", "replace"))
            return result if isinstance(result, dict) else None
    except urllib.error.HTTPError as error:
        try:
            detail = error.read(1024).decode("utf-8", "replace")
        except Exception:  # noqa: BLE001
            detail = ""
        log(f"api error {method}: HTTP {error.code} {detail[:160]}")
    except Exception as error:  # noqa: BLE001 - keep polling after network blips
        log(f"api network error {method}: {type(error).__name__}")
    return None


def send_message(chat_id: int | str, text: str, reply_markup: dict | None = None) -> bool:
    payload: dict = {"chat_id": chat_id, "text": text, "disable_web_page_preview": True}
    if reply_markup:
        payload["reply_markup"] = reply_markup
    result = api_call("sendMessage", payload)
    return bool(result and result.get("ok") is True)


def answer_for(text: str, chat_type: str, bot_username: str = BOT_USERNAME) -> tuple[str, dict | None] | None:
    """Return (reply text, keyboard) or None when the bot should stay silent."""
    raw = (text or "").strip()
    if not raw:
        return None
    first = raw.split()[0]
    command = ""
    if first.startswith("/"):
        command = first[1:].split("@", 1)[0].lower()
        addressed = "@" in first and first.split("@", 1)[1].lower() == bot_username.lower()
    else:
        command = ""
        addressed = False

    if chat_type != "private":
        # In groups and channels respond only to commands explicitly addressed to this bot.
        if not (addressed and command):
            return None
    if command == "start":
        return WELCOME, KEYBOARDS["start"]
    if command == "site":
        return SITE_TEXT, KEYBOARDS["site"]
    if command == "contact":
        return CONTACT_TEXT, KEYBOARDS["contact"]
    if command == "help":
        return HELP_TEXT, None
    if command:
        return FALLBACK_TEXT, None
    return (FALLBACK_TEXT, None) if chat_type == "private" else None


def load_offset() -> int:
    try:
        value = json.loads(STATE_FILE.read_text(encoding="utf-8")).get("offset", 0)
        return int(value)
    except (OSError, ValueError, TypeError, AttributeError):
        return 0


def save_offset(offset: int) -> None:
    try:
        tmp = STATE_FILE.with_name(STATE_FILE.name + ".tmp")
        tmp.write_text(json.dumps({"offset": offset}), encoding="utf-8")
        os.replace(tmp, STATE_FILE)
    except OSError as error:
        log(f"state write warning: {type(error).__name__}")


def handle_update(update: dict, bot_username: str) -> bool:
    message = update.get("message")
    if not isinstance(message, dict):
        return False
    sender = message.get("from") or {}
    if sender.get("is_bot"):
        return False
    chat = message.get("chat") or {}
    chat_id = chat.get("id")
    chat_type = chat.get("type", "")
    if chat_id is None:
        return False
    text = message.get("text") or message.get("caption") or ""
    reply = answer_for(text, chat_type, bot_username)
    if reply is None:
        return False
    body, keyboard = reply
    sent = send_message(chat_id, body, keyboard)
    command = (text.strip().split()[0] if text.strip() else "")[:24]
    log(f"reply {'sent' if sent else 'failed'} chat_type={chat_type} command={command}")
    return sent


def main() -> int:
    if not TOKEN:
        log("DIBOARD_TG_TOKEN is empty; responder stopped")
        return 2
    me = api_call("getMe")
    bot_username = ((me or {}).get("result") or {}).get("username") or BOT_USERNAME
    log(f"started as @{bot_username}")
    # Keep the command list in sync with the responder (idempotent).
    api_call("setMyCommands", {"commands": COMMANDS})
    api_call("setChatMenuButton", {"menu_button": {"type": "commands"}})
    offset = load_offset()
    while True:
        result = api_call(
            "getUpdates",
            {"offset": offset, "timeout": 25, "allowed_updates": ["message"]},
            timeout=40,
        )
        if result is None:
            time.sleep(3)
            continue
        if result.get("ok") is not True:
            log(f"getUpdates error: {str(result.get('description', ''))[:160]}")
            time.sleep(3)
            continue
        updates = result.get("result") or []
        for update in updates:
            if not isinstance(update, dict):
                continue
            update_id = int(update.get("update_id", offset))
            offset = max(offset, update_id + 1)
            save_offset(offset)
            try:
                handle_update(update, bot_username)
            except Exception as error:  # noqa: BLE001 - one bad update must not kill polling
                log(f"update handling warning: {type(error).__name__}")


if __name__ == "__main__":
    raise SystemExit(main())
