# Заявки diboard → Telegram

Форма на главной отправляет `POST /api/lead` (JSON). nginx на `diboard.ru` проксирует этот запрос на локальный сервис `lead_service.py`, а тот вызывает Telegram Bot API `sendMessage`. Токен бота и `chat_id` хранятся только на сервере.

Дополнительно `bot_responder.py` (systemd-юнит `diboard-bot`) отвечает в @diboard_bot на команды `/start`, `/site`, `/contact` и `/help`, а также регистрирует меню команд. Уведомления о заявках от этого не зависят. Профиль бота оформлен через Bot API: имя, краткое и полное описание, аватар, команды. Поля BotFather «Privacy Policy» и «Description Picture» через Bot API не задаются — их нужно добавить вручную в BotFather (`https://diboard.ru/privacy.html` и изображение `preview/bot-description.jpg`, ровно 640×360 px).

Проверка ответчика команд: `npm run test:bot` (mock Telegram Bot API, без реальных сообщений).

## Что нужно от владельца

1. Создать бота в Telegram через [@BotFather](https://t.me/BotFather): `/newbot` → имя и username → скопировать **токен** вида `123456789:AA…`.
2. Добавить бота в чат, куда должны приходить заявки:
   - личный чат: просто написать боту `/start`;
   - группа: добавить бота и дать ему право писать сообщения;
   - канал: добавить бота администратором с правом публикации.
3. Узнать **chat_id**:
   - для личного чата напишите боту и откройте `https://api.telegram.org/bot<ТОКЕН>/getUpdates` — в поле `chat.id` будет числовой ID;
   - для группы/канала удобно использовать [@userinfobot](https://t.me/userinfobot) или переслать сообщение из канала боту вроде [@getidsbot](https://t.me/getidsbot); ID группы/супергруппы/канала обычно отрицательный и начинается с `-100…`.
4. Передать токен и `chat_id` ответственному за сервер (или записать их самостоятельно в env-файл ниже).

## Файлы

- `server/lead_service.py` — HTTP-сервис без сторонних зависимостей (Python 3.8+), слушает `127.0.0.1:8787`.
- `server/diboard-lead.service` — systemd-юнит.
- `server/nginx-lead-location.conf` — location-блок для vhost `diboard.ru`.
- `server/diboard-telegram.env.example` — шаблон секретов.
- `scripts/check-lead-service.mjs` — интеграционный тест с mock Telegram Bot API (`npm run test:lead`).

## Установка на сервер

Выполняется под пользователем `popakaki`; команды с `sudo` — от root.

```bash
# 1. Каталог сервиса и файл с кодом
mkdir -p /home/popakaki/diboard-lead /home/popakaki/.config
install -m 755 /home/popakaki/diboard-deploy/server/lead_service.py /home/popakaki/diboard-lead/lead_service.py

# 2. Секреты (доступны только popakaki)
install -m 600 /home/popakaki/diboard-deploy/server/diboard-telegram.env.example /home/popakaki/.config/diboard-telegram.env
nano /home/popakaki/.config/diboard-telegram.env
# DIBOARD_TG_TOKEN=...
# DIBOARD_TG_CHAT_ID=...
# DIBOARD_LEAD_ALLOWED_ORIGINS=https://diboard.ru,https://www.diboard.ru

# 3. systemd
sudo install -m 644 /home/popakaki/diboard-deploy/server/diboard-lead.service /etc/systemd/system/diboard-lead.service
sudo systemctl daemon-reload
sudo systemctl enable --now diboard-lead
systemctl status diboard-lead --no-pager

# 4. nginx: вставить содержимое server/nginx-lead-location.conf
#    внутрь server-блока https://diboard.ru (файл /etc/nginx/conf.d/diboard.ru.conf)
sudo nginx -t && sudo systemctl reload nginx
```

Порт `8787` должен быть свободен; при необходимости его можно изменить в env (`DIBOARD_LEAD_PORT`) и в `nginx-lead-location.conf`.

## Проверка

```bash
# health (без секретов)
curl -s http://127.0.0.1:8787/health
# {"ok": true, "service": "diboard-lead", "configured": true}

# боевой POST через nginx
curl -sS -X POST https://diboard.ru/api/lead \
  -H 'Content-Type: application/json' \
  -H 'Origin: https://diboard.ru' \
  --data '{"name":"Тест","contact":"@test_user","service":"Новый сайт","budget":"","message":"Проверка доставки заявки в Telegram.","consent":true,"website":"","startedAt":0}'
# {"ok": true} — сообщение должно появиться в чате бота

sudo journalctl -u diboard-lead -n 30 --no-pager
```

`startedAt: 0` в ручном curl отключает проверку минимального времени заполнения; настоящая форма передаёт реальную метку и защищена от слишком быстрой отправки.

## Переменные окружения

| Переменная | Обязательна | Назначение |
|---|---|---|
| `DIBOARD_TG_TOKEN` | да | токен бота от @BotFather |
| `DIBOARD_TG_CHAT_ID` | да | числовой ID чата/канала получателя |
| `DIBOARD_LEAD_ALLOWED_ORIGINS` | нет | разрешённые Origin через запятую; по умолчанию `https://diboard.ru,https://www.diboard.ru` |
| `DIBOARD_LEAD_HOST` / `DIBOARD_LEAD_PORT` | нет | адрес и порт сервиса; по умолчанию `127.0.0.1:8787` |
| `DIBOARD_LEAD_RATE_FILE` | нет | файл для rate-limit (хэши IP, без самих адресов); по умолчанию `/tmp/diboard-lead-rate.json` |
| `DIBOARD_LEAD_RATE_SECONDS` | нет | минимальная пауза между заявками с одного IP; по умолчанию 20 секунд |
| `DIBOARD_TELEGRAM_API_BASE` | нет | подмена API только для тестов; по умолчанию `https://api.telegram.org` |

## Что уже защищено

- валидация всех полей на сервере (имя, контакт, услуга, бюджет, сообщение, согласие);
- honeypot-поле `website` — боты получают `200 OK`, но сообщение не отправляется;
- проверка Origin для браузерных запросов;
- rate-limit по IP: не чаще одной заявки в 20 секунд и не более 12 в час (IP хранится только как SHA-256-хэш);
- ограничение размера тела запроса (24 КБ) и длины сообщения (3000 символов);
- пользовательский текст экранируется перед отправкой в Telegram с `parse_mode: HTML`;
- токен не пишется в журналы и не возвращается в API;
- при недоступности сервиса или отсутствии токена фронтенд показывает понятную ошибку и запасную ссылку `mailto:hello@diboard.ru` с уже заполненным письмом.

Сайт не хранит заявки в базе данных. Доставленное уведомление остаётся в переписке Telegram, пока его не удалят администраторы чата. Токен и `chat_id` в репозиторий не коммитятся.
