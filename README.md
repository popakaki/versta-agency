# diboard — сайт digital-агентства

Готовый статический сайт агентства разработки сайтов, 3D-графики и продвижения: главная страница с интерактивной 3D-студией, шесть страниц кейсов с крупными скриншотами и описаниями, политика конфиденциальности и полностью локальные шрифты, иконки, модели и изображения.

> Бренд сайта — **diboard**, рабочий домен — [diboard.ru](https://diboard.ru/). Кейсы, цены и сроки — демонстрационные материалы; на сайте они явно помечены как демо-концепты и ориентиры. Почта для заявок — `hello@diboard.ru`.

## Быстрый запуск

```powershell
npm install
npm run preview
```

Откройте [http://127.0.0.1:4173](http://127.0.0.1:4173).

## Ссылки проекта

- **Боевой сайт:** [diboard.ru](https://diboard.ru/) — размещён на сервере FastPanel: `82.146.17.141`, nginx 1.26.1, корень `/var/www/diboard_ru/data/www/diboard.ru`, SSL Let's Encrypt, редирект с `www` и HTTP на HTTPS.
- **Репозиторий GitHub:** [github.com/popakaki/versta-agency](https://github.com/popakaki/versta-agency)
- **Зеркало GitHub Pages:** [popakaki.github.io/versta-agency](https://popakaki.github.io/versta-agency/) — автообновляется из ветки `main`; canonical и `og:url` при этом указывают на `diboard.ru`. Файл `.nojekyll` отключает обработку Jekyll.

Для публикации на статическом хостинге выкладываются `index.html`, `privacy.html`, `robots.txt`, `sitemap.xml`, `assets/` и `cases/`; исходники, скрипты, макеты, `node_modules/` и `.impeccable/` на сервер не нужны. Сборка не требует бэкенда.

## Что внутри

| Путь | Назначение |
|---|---|
| [index.html](index.html) | Главная: первый экран с витриной работ, фильтруемое портфолио, услуги, радиальная схема Digital Identity Brand с переводами по наведению, интерактивная 3D-студия, процесс, стоимость, FAQ, контактная форма |
| [cases/lesnaya-12.html](cases/lesnaya-12.html) | Кейс загородного отеля «Лесная 12» |
| [cases/pulse.html](cases/pulse.html) | Кейс фитнес-пространства «Пульс» |
| [cases/par.html](cases/par.html) | Кейс кофейни и обжарки «Пар» |
| [cases/orbita.html](cases/orbita.html) | Кейс B2B-платформы «Орбита» |
| [cases/nit.html](cases/nit.html) | Кейс интернет-магазина одежды «Нить» |
| [cases/smena.html](cases/smena.html) | Кейс онлайн-школы «Смена» |
| [privacy.html](privacy.html) | Демонстрационная политика конфиденциальности |
| [sitemap.xml](sitemap.xml) + [robots.txt](robots.txt) | Карта сайта для Яндекса и Google, разрешение индексации и ссылка на sitemap |
| [assets/css/styles.css](assets/css/styles.css) | Вся дизайн-система и адаптивность |
| [assets/js/main.js](assets/js/main.js) | Меню, фильтры, FAQ, копирование почты, валидация формы и отправка заявки на `/api/lead` с запасным `mailto:` |
| [assets/js/three-viewer.min.js](assets/js/three-viewer.min.js) | Собранный ES-модуль 3D-вьюера (Three.js, OrbitControls, GLTFLoader), подгружается лениво |
| [assets/models/](assets/models) | Четыре GLB-модели: `board.glb` («Цифровая доска»), `layers.glb`, `orbita.glb`, `coffee-pack.glb` (сжаты квантизацией) |
| [assets/3d/](assets/3d) | Студийные рендеры-постеры для вьюера и три 3D-рендера упаковки кофе для кейса «Пар» |
| [assets/cases/](assets/cases) | 18 скриншотов: обложка, второй экран и мобильная версия для каждого концепта |
| [assets/fonts/](assets/fonts) | Локальные файлы Unbounded и Onest для сайта, Prata / Oswald / Golos Text для макетов |
| [src/cases-data.mjs](src/cases-data.mjs) | Тексты кейсов, тарифов и планов продвижения |
| [src/index.template.html](src/index.template.html) | Исходный шаблон главной страницы |
| [src/three/](src/three) | Исходники 3D: палитры, процедурные модели, генератор GLB и рендеров, интерактивный вьюер |
| [mockups/](mockups) | Шесть самостоятельных HTML-макетов сайтов для кейсов |
| [scripts/build.mjs](scripts/build.mjs) | Генерация `index.html`, страниц кейсов, политики и бандла 3D-вьюера |
| [scripts/build-3d-models.mjs](scripts/build-3d-models.mjs) | Сборка GLB-моделей, постеров и рендеров упаковки, оптимизация через glTF Transform |
| [scripts/shot-mockups.mjs](scripts/shot-mockups.mjs) | Съёмка скриншотов из HTML-макетов через Chrome и Sharp |
| [scripts/check-site.mjs](scripts/check-site.mjs) | Автопроверка вёрстки, адаптивности, ссылок и интерактива в headless Chrome |
| [server/](server) | Сервис приёма заявок и доставки в Telegram: `lead_service.py`, systemd-юнит, nginx-блок, инструкция |
| [scripts/check-lead-service.mjs](scripts/check-lead-service.mjs) | Интеграционный тест цепочки «форма → API → Telegram» с mock Bot API |
| [server/bot_responder.py](server/bot_responder.py) | Ответчик команд @diboard_bot (`/start`, `/site`, `/contact`, `/help`), systemd-юнит `diboard-bot` |
| [scripts/check-bot-responder.mjs](scripts/check-bot-responder.mjs) | Тест команд и ответов бота через mock Telegram Bot API (`npm run test:bot`) |
| [preview/bot-avatar.png](preview/bot-avatar.png), [preview/bot-description.jpg](preview/bot-description.jpg) | Аватар и обложка профиля @diboard_bot |
| [preview/](preview) | Превью готовых экранов, в том числе [Digital Identity Brand на десктопе](preview/identity-desktop.jpg), [на смартфоне](preview/identity-mobile.jpg), [3D-студии на десктопе](preview/3d-studio-desktop.jpg), [на смартфоне](preview/3d-studio-mobile.jpg), [трёх моделей](preview/3d-models.jpg) и [3D-упаковки в кейсе «Пар»](preview/3d-coffee-packaging.jpg) |
| [brand/dib-logos/](brand/dib-logos) | Логотип-эксплорейшн «dib»: [18 концептов](brand/dib-logos/all-variants.jpg), [интерактивная галерея](brand/dib-logos/index.html) и векторные SVG |
| [brand/dib-information-board/](brand/dib-information-board) | Концепция **DIB = Digital Information Board**, версия 2: два оригинальных направления «Синтез» и «Точка-доска» — [лист](brand/dib-information-board/sheet-information-board.jpg), [галерея](brand/dib-information-board/index.html) и 6 SVG |
| [PRODUCT.md](PRODUCT.md), [DESIGN.md](DESIGN.md) | Краткое описание продукта и визуальной системы |
| [SKILLS.md](SKILLS.md) | Какие дизайн-скиллы применены, результаты проверок и что осталось advisory |

## Команды

```powershell
npm run build    # пересобрать HTML из src/ и cases-data
npm run build:3d # перегенерировать 3D-модели, GLB и рендеры из src/three/
npm run logos     # перегенерировать 18 вариантов логотипа dib, листы и галерею
npm run logos:board # перегенерировать концепцию DIB — Digital Information Board
npm run shots    # переснять все скриншоты кейсов из mockups/*.html
npm run check    # запустить браузерную проверку и сохранить скриншоты в .impeccable/review
npm run preview  # локальный статический сервер на 127.0.0.1:4173
```

Для `npm run shots` и `npm run check` нужен установленный Google Chrome в стандартном пути `C:/Program Files/Google/Chrome/Application/chrome.exe` (путь задан в начале скриптов). Самостоятельный просмотр сайта Chrome не требует.

## Дизайн-система

- **Мир:** цифровая типографская мастерская. Вместо абстрактных иллюстраций — настоящие интерфейсы концептов в окнах браузера.
- **Палитра:** холодный бумажный фон `#E8EFF9`, чернила `#0B1220`, электрический синий `#1F4BFF`, сигнальный лайм `#D8FF3E`.
- **Типографика:** Unbounded 500/600 для заголовков и логотипа, Onest 400–600 для текста. Кириллица и латиница загружаются локально, без Google Fonts CDN.
- **Компоненты:** карточки 24–28 px, единая форма кнопок, окна браузера с адресной строкой, метки «Демо-концепт» у всех примеров.
- **Анимация:** один вход первого экрана, бегущая строка направлений (пауза при наведении, отключается при `prefers-reduced-motion`), подъём карточек на 4 px и увеличение скриншота при наведении, аккордеон без библиотек.
- **Доступность:** контраст текста по WCAG AA, видимый фокус, skip-link, `aria-expanded` у меню, `aria-pressed` у фильтров, `aria-live` у статуса формы и фильтра, подписи у всех полей и осмысленные `alt`.
- **3D-студия:** тёмная секция `#three-d` с интерактивным вьюером на светлой сцене. Три модели: «Цифровая доска» (объёмное слово `dib`, курсор, облако диалога и модульные плитки на светлом планшете), «Слои сайта» и «Орбита». Четыре палитры, режим каркаса, автоповорот, сброс ракурса, управление перетаскиванием, колесом и стрелками клавиатуры, скачивание GLB. При недоступности WebGL показывается студийный рендер, а вкладки продолжают переключать постеры и ссылки.

## Как заменить демо-контент на реальный

### 1. Название, почта, домен

- Бренд, почта и origin собраны в объекте `SITE` в начале [scripts/build.mjs](scripts/build.mjs): `brand: 'diboard'`, `email: 'hello@diboard.ru'`, `origin: 'https://diboard.ru'`.
- Логотип и знак: `logoSvg()` и `brandHtml()` в `scripts/build.mjs`, стили `.brand__text` / `.brand__dib` в [assets/css/styles.css](assets/css/styles.css), иконка [assets/favicon.svg](assets/favicon.svg).
- Почта также указана в `src/index.template.html` и `assets/js/main.js` (формирование `mailto:` в форме).
- После правок выполните `npm run build`.

### 2. Кейсы и портфолио

1. Тексты, метаданные, SEO-запросы и планы продвижения лежат в [src/cases-data.mjs](src/cases-data.mjs).
2. Скриншоты имеют имена `assets/cases/<slug>-cover.webp` (1440×1024), `<slug>-detail.webp` (1440×1024) и `<slug>-mobile.webp` (780×1688). Замените файлы своими в тех же пропорциях или поправьте пути в `scripts/build.mjs`.
3. Чтобы сделать новые концепты в текущем стиле, отредактируйте `mockups/*.html` и запустите `npm run shots`.
4. Для реальных проектов уберите пометки «Демо-концепт»: классы `.case-card__demo`, `.badge--demo`, `.shot__tag`, `.browser__tag` и текст дисклеймера в `renderCasePage()`.

### 3. 3D-модели, палитры и вьюер

- Геометрия и композиции моделей описаны в [src/three/models.js](src/three/models.js), цвета и материалы ролей — в [src/three/palettes.js](src/three/palettes.js), метаданные — в [src/three/manifest.js](src/three/manifest.js).
- 3D-упаковка кофе и её этикетки (CanvasTexture) собираются в [src/three/build-entry.js](src/three/build-entry.js). Там же настраиваются студийный свет, камера и рендеры.
- После правок выполните `npm run build:3d` — скрипт пересоберёт `assets/models/*.glb`, постеры `assets/3d/*-poster.webp` и рендеры `assets/3d/coffee-*.webp`. Затем `npm run build` обновит HTML и бандл вьюера.
- Новые модели подключаются в `MODEL_META` / `MODEL_ORDER` и в `buildModel()`; вкладки и ссылки на скачивание добавляются в `src/index.template.html` в секции `#three-d`.
- Интерактив вьюера живёт в [src/three/viewer.js](src/three/viewer.js): загрузка GLB, палитры, каркас, камера, клавиатура, ленивый цикл рендера и fallback.
- Чтобы заменить демо-цены 3D-услуг, отредактируйте блок `.three-d__pricing` в `src/index.template.html`.

### 4. Цены и тарифы

Пакеты и блок продвижения находятся в `packages` и `promotionPlans` в [src/cases-data.mjs](src/cases-data.mjs). После изменения не забудьте убрать или скорректировать примечание о демо-ориентирах в `src/index.template.html` (`.fineprint`) и в подвале.

### 5. Форма заявок и Telegram

1. Форма валидирует имя, email или Telegram-ник, задачу, описание и согласие, показывает ошибки под каждым полем и переводит фокус на первое невалидное поле.
2. После проверки браузер отправляет JSON на `POST /api/lead`. В запросе есть honeypot-поле `website` и метка времени `startedAt`.
3. nginx на `diboard.ru` проксирует `/api/lead` на локальный сервис [server/lead_service.py](server/lead_service.py) (`127.0.0.1:8787`). Сервис проверяет Origin, поля, rate-limit по хэшу IP и отправляет экранированное сообщение в Telegram Bot API `sendMessage`.
4. При успехе форма показывает «Заявка отправлена» и очищается. Если сервис недоступен, не настроен или Telegram вернул ошибку, показывается сообщение об ошибке и запасная ссылка `mailto:hello@diboard.ru` с уже заполненным письмом. На GitHub Pages, где нет backend, автоматически работает этот же запасной вариант.

Токен бота и `chat_id` задаются только в `/home/popakaki/.config/diboard-telegram.env` на сервере (chmod 600) и не хранятся в репозитории. Пошаговая установка, переменные окружения и проверка — в [server/README.md](server/README.md). После получения токена и ID чата сервис включается без изменения фронтенда.

### 6. Домен и SEO

- Домен `diboard.ru` и `www.diboard.ru` указывают на `82.146.17.141`; nginx и сертификат Let's Encrypt уже настроены.
- `scripts/build.mjs` генерирует абсолютные `canonical`, `og:url`, `og:image` для `https://diboard.ru/` и страниц кейсов, а также `sitemap.xml`.
- `robots.txt` разрешает индексацию и ссылается на `https://diboard.ru/sitemap.xml`; `privacy.html` закрыта от индексации (`noindex`).
- После изменения домена обновите `SITE.origin` в `scripts/build.mjs`, `robots.txt` и пересоберите сайт.
- Деплой на сервер: изменения коммитятся и отправляются в GitHub, затем на сервере из свежего клона репозитория синхронизируются `assets/`, `cases/`, `index.html`, `privacy.html`, `robots.txt`, `sitemap.xml` в `/var/www/diboard_ru/data/www/diboard.ru`. Для формы заявок отдельно устанавливаются `server/lead_service.py` (в `/home/popakaki/diboard-lead/`), systemd-юнит `diboard-lead` и location `/api/lead` в nginx по инструкции [server/README.md](server/README.md).

## Проверка

`npm run check` проверяет:

- главную и все шесть страниц кейсов на ширинах 1440, 1024, 768, 390 и 320 px;
- отсутствие горизонтального переполнения и расширения layout viewport на мобильных;
- загрузку шрифтов и изображений, корректность внутренних ссылок и якорей;
- фильтры портфолио, аккордеон FAQ, копирование почты, открытие/закрытие мобильного меню, пресеты услуг, валидацию формы, состав JSON-запроса на `/api/lead` (через mock), успешную отправку и ошибку с запасным `mailto:`;
- 3D-вьюер: загрузка всех трёх моделей, переключение вкладок мышью и клавиатурой, смена палитры, каркас, автоповорот, сброс ракурса, вращение перетаскиванием, обновление ссылки на GLB, доступность на ширине 390 px и fallback при отключённом WebGL;
- Digital Identity Brand: восемь узлов вокруг центра, перевод подписи на русский при наведении, возврат английской после ухода курсора, перевод самого центра «Digital Identity Brand → Цифровая айдентика бренда» по hover и фокусу, закрепление по клику и касанию, снятие по Escape и повторному клику, фокус с клавиатуры, сенсорное переключение на 390 px, отсутствие пересечений и переполнения, пресет «Дизайн и брендинг» в форме;
- наличие одного `h1`, статус ответа локального сервера и ошибки консоли.

`npm run test:lead` запускает Python-сервис заявок с mock Telegram Bot API и проверяет доставку, экранирование HTML, honeypot, серверную валидацию, Origin, rate-limit, ошибку Telegram, форму `application/x-www-form-urlencoded` и режим без токена.

`npm run test:bot` проверяет ответчика команд @diboard_bot: `/start` с кнопками, `/site`, `/contact`, `/help`, ответ на свободный текст в личном чате, игнорирование обычных сообщений в группе и ответ на команду с упоминанием `@diboard_bot`.

Дополнительно сайт проверялся на ширинах 320–1920 px (включая 360, 414, 480, 600, 641, 820, 900, 901, 1040, 1041, 1100, 1180, 1366). Также был запущен статический детектор Impeccable: контраст и размеры интерактивного текста исправлены; оставшиеся предупреждения относятся к декоративной бегущей строке, теням и декоративным «окнам браузера» внутри карточек.

## Материалы и лицензии

- **Фотографии:** Unsplash (лицензия Unsplash), используются только внутри демонстрационных макетов кейсов. На самом сайте агентства стоковых фото нет — только собственные скриншоты концептов. Использованы изображения сообщества Unsplash: `photo-1470770841072-f978cf4d019e`, `photo-1540518614846-7eded433c457`, `photo-1542718610-a1d656d1884c`, `photo-1441974231531-c6227db76b6e`, `photo-1534438327276-14e5300c3a48`, `photo-1518611012118-696072aa579a`, `photo-1495474472287-4d71bcdd2085`, `photo-1442512595331-e89e73853f31`, `photo-1447933601403-0c6688de566e`, `photo-1539109136881-3be0616acf4b`, `photo-1434389677669-e08b4cac3105`, `photo-1558769132-cb1aea458c5e`, `photo-1483985988355-763728e1935b`, `photo-1490481651871-ab68de25d43d`, `photo-1522202176988-66273c2fd55f`.
- **Иконки:** Lucide Icons (ISC), встроены в итоговый HTML как inline SVG.
- **Шрифты:** Unbounded, Onest, Prata, Oswald, Golos Text — SIL Open Font License, файлы лежат локально в `assets/fonts/`.
- **3D-модели и рендеры:** оригинальная процедурная графика проекта, созданная в Three.js r187 (MIT). Для сборки и оптимизации используются `@gltf-transform/core`, `@gltf-transform/functions`, `@gltf-transform/extensions` (MIT), `esbuild` (MIT), `sharp` (Apache-2.0) и `playwright-core` (Apache-2.0). Сторонние 3D-модели и HDR-карты не используются: окружение генерируется `RoomEnvironment` из Three.js.
- **Скриншоты кейсов и графика сайта:** созданы для этого проекта; исходники — в `mockups/`, `src/three/` и `assets/`.

Перед коммерческим запуском проверьте лицензии на фотографии и замените демонстрационные материалы на собственные.
