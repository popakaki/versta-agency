# Скиллы в разработке diboard

Проект использует локальные скиллы из `~/.dsh/skills`. Ниже — какие из них применены, что проверено и что осталось открытым.

## Применённые скиллы

| Скилл | Роль в проекте |
|---|---|
| **design-taste-frontend** | Правила вёрстки и копирайтинга, `copy-lint` для главной страницы, ориентир на один сценарий на экран и понятные действия |
| **impeccable** | `context`, механический детектор `detect`, проверка контраста, ритма, заголовков, состояний и доступности |
| **emil-design-eng** | Микровзаимодействия: press-состояния, `:focus-visible`, hover только на устройствах с курсором, `prefers-reduced-motion` |

Дополнительно доступны для следующих этапов: `animate`, `improve-animations`, `mobile-native`, `prototype`, `emil-design-eng`, `design-taste-frontend`, `impeccable`.

Внешний каталог также содержит `anthropics/skills@frontend-design` и `pbakaus/impeccable@frontend-design` (поиск: `npx skills find "frontend design"`). Устанавливать их не потребовалось: локальный набор уже покрывает фронтенд, дизайн-ревью и моушн.

## Проверки

### `design-taste-frontend/scripts/copy-lint.mjs`

```powershell
node "$HOME\.dsh\skills\design-taste-frontend\scripts\copy-lint.mjs" index.html --kind service
```

- `index.html`: **0 FAIL**, 2 WARN.
- WARN `copy-em-dash`: длинные тире в тексте при бюджете 2 — оставлено сознательно: это авторская редакционная интонация русского сайта.
- WARN `copy-numbered`: 9 номеров шагов — это реальная последовательность этапов процесса, а не декоративная нумерация.

### `impeccable context` и `impeccable detect`

Проверены главная, политика, страница кейса, CSS, JS и обе галереи логотипов. До исправлений в галереях было 2 предупреждения `skipped-heading` (`h1 → h3`) и 1 `cramped-padding`; после — только advisory-находки.

Исправлено:

- заголовки карточек в галереях переведены с `h3` на `h2` — иерархия `h1 → h2` без пропусков;
- тулбар фильтров в галерее `dib` получил внутренние отступы, рамку и радиус, а не прилипал к границам фона;
- ссылки скачивания и фильтры получили `:focus-visible`, press-состояние `scale(.97)` и плавные transitions по конкретным свойствам;
- hover-подъём карточек включён только внутри `@media (hover: hover) and (pointer: fine)`;
- добавлен `@media (prefers-reduced-motion: reduce)` — карточки и кнопки перестают двигаться;
- у галерей появились `meta description`, а декоративная иконка в шапке скрыта от скринридеров (`aria-hidden`), чтобы ссылка не озвучивалась дважды.
- в секции Digital Identity Brand подписи узлов и центральный круг меняются на русские по hover и `:focus-visible` (центр — «Digital Identity Brand → Цифровая айдентика бренда»), на сенсорных экранах — по нажатию; предусмотрены `aria-label` с обоими языками, `aria-pressed`, снятие закрепления по Escape и `prefers-reduced-motion`.

Остаются advisory-находки, не являющиеся дефектами:

- `shape-assembled-illustration` — детектор принимает векторные логотипы из примитивов за иллюстрации; это сами логотипы, а не сюжетные сцены;
- `em-dash-overuse` — редакционные тире в описаниях концептов;
- на главной: `cramped-padding`, `nested-cards`, `marquee`, `dark-glow`, `tiny-text`, `numbered-section-labels` — в основном намеренные элементы айдентики (бегущая строка, тёмные акценты, номера этапов, мелкий демо-дисклеймер). Блокирующих замечаний по контрасту и заголовкам нет.

## Что проверять после изменений

```powershell
npm run check                         # вёрстка, адаптивность, 3D, ссылки, скриншоты
npm run logos                         # 18 вариантов dib + листы
npm run logos:board                   # DIB — Digital Information Board + лист
& "$HOME\.dsh\skills\impeccable\scripts\impeccable.cmd" detect --json index.html privacy.html cases/par.html assets/css/styles.css assets/js/main.js brand/dib-information-board/index.html brand/dib-logos/index.html
node "$HOME\.dsh\skills\design-taste-frontend\scripts\copy-lint.mjs" index.html --kind service
```

Скиллы — часть процесса разработки, а не замена продуктовым требованиям: сначала задача и ограничения проекта, затем эвристики скилла, после — проверка на реальных размерах и живом взаимодействии.
