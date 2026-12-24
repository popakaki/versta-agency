import fs from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { build as esbuild } from 'esbuild';
import { cases, filters, packages, promotionPlans } from '../src/cases-data.mjs';

const root = process.cwd();
const iconCache = new Map();
const SITE = {
  brand: 'diboard',
  email: 'hello@diboard.ru',
  origin: 'https://diboard.ru',
};

function loadIcon(name) {
  if (iconCache.has(name)) return iconCache.get(name);
  const file = path.join(root, 'node_modules', 'lucide-static', 'icons', `${name}.svg`);
  let raw;
  try {
    raw = readFileSync(file, 'utf8');
  } catch (error) {
    throw new Error(`Иконка «${name}» не найдена в lucide-static`);
  }
  const opening = raw.match(/<svg[\s\S]*?>/)?.[0];
  if (!opening) throw new Error(`Повреждённый SVG иконки «${name}»`);
  const viewBox = opening.match(/viewBox="([^"]+)"/)?.[1] || '0 0 24 24';
  const fill = opening.match(/\bfill="([^"]+)"/)?.[1] || 'none';
  const strokeWidth = opening.match(/stroke-width="([^"]+)"/)?.[1] || '2';
  const cleaned = raw
    .replace(opening, `<svg class="icon" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" fill="${fill}" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">`)
    .replace(/<!--[\s\S]*?-->/g, '')
    .trim();
  iconCache.set(name, cleaned);
  return cleaned;
}

const icon = (name) => loadIcon(name);

async function preloadIcons(html) {
  const names = new Set();
  for (const match of html.matchAll(/\{\{icon:([a-z0-9-]+)\}\}/g)) names.add(match[1]);
  for (const name of names) await loadIcon(name);
}

function resolveIcons(html) {
  const output = html.replace(/\{\{icon:([a-z0-9-]+)\}\}/g, (_, name) => {
    const svg = icon(name);
    if (!svg) throw new Error(`Не загружена иконка «${name}»`);
    return svg;
  });
  const leftover = output.match(/\{\{[^}]+\}\}/g);
  if (leftover) throw new Error(`Не заменены шаблонные токены: ${leftover.join(', ')}`);
  return output;
}

const logoSvg = () => `
  <svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
    <rect width="40" height="40" rx="11" fill="#0B1220"/>
    <rect x="7" y="7" width="26" height="26" rx="7" fill="#D8FF3E"/>
    <circle cx="18.4" cy="21.6" r="6.2" fill="#0B1220"/>
    <circle cx="18.4" cy="21.6" r="2.7" fill="#1F4BFF"/>
    <rect x="22.2" y="10.5" width="4.2" height="18" rx="2.1" fill="#0B1220"/>
  </svg>`;

const brandHtml = () => `<span class="brand__mark">${logoSvg()}</span>
        <span class="brand__text"><span class="brand__dib">dib</span>oard</span>`;

const navItems = [
  ['#cases', 'Кейсы'],
  ['#services', 'Услуги'],
  ['#three-d', '3D-графика'],
  ['#process', 'Процесс'],
  ['#pricing', 'Стоимость'],
  ['#faq', 'Вопросы'],
];

function renderHeader({ prefix = '', isHome = true } = {}) {
  const base = isHome ? '' : `${prefix}index.html`;
  const href = (hash) => `${base}${hash}`;
  const brandHref = isHome ? '#top' : base;
  return `
  <header class="site-header" id="siteHeader">
    <div class="wrap header-inner">
      <a class="brand" href="${brandHref}" aria-label="${SITE.brand} — на главную">
        ${brandHtml()}
      </a>
      <nav class="main-nav" aria-label="Основная навигация">
        ${navItems.map(([hash, label]) => `<a href="${href(hash)}">${label}</a>`).join('\n        ')}
      </nav>
      <div class="header-actions">
        <a class="btn btn--primary btn--sm header-cta" href="${href('#contact')}">Обсудить проект ${icon('arrow-up-right')}</a>
        <button class="menu-toggle" type="button" aria-label="Открыть меню" aria-expanded="false" aria-controls="mobileMenu">
          <span></span><span></span>
        </button>
      </div>
    </div>
  </header>

  <div class="mobile-menu" id="mobileMenu" role="dialog" aria-modal="true" aria-label="Меню сайта" hidden>
    <nav class="mobile-menu__nav" aria-label="Мобильная навигация">
      ${navItems.map(([hash, label]) => `<a href="${href(hash)}">${label} ${icon('arrow-up-right')}</a>`).join('\n      ')}
    </nav>
    <div class="mobile-menu__foot">
      <a class="mobile-menu__mail" href="mailto:${SITE.email}">${SITE.email}</a>
      <p class="mobile-menu__note">Digital-агентство полного цикла · Россия и СНГ</p>
      <a class="btn btn--primary" href="${href('#contact')}">Обсудить проект ${icon('arrow-up-right')}</a>
    </div>
  </div>`;
}

function renderFooter({ prefix = '', isHome = true } = {}) {
  const base = isHome ? '' : `${prefix}index.html`;
  const href = (hash) => `${base}${hash}`;
  const privacyHref = isHome ? 'privacy.html' : `${prefix}privacy.html`;
  return `
  <footer class="site-footer" aria-label="Подвал сайта">
    <div class="wrap">
      <div class="footer-main">
        <div class="footer-brand">
          <a class="brand" href="${isHome ? '#top' : base}" aria-label="${SITE.brand} — наверх">
            ${brandHtml().replace('\n        ', '\n            ')}
          </a>
          <p>Digital-агентство полного цикла: сайты, дизайн, SEO и реклама. Работаем удалённо по России и СНГ.</p>
        </div>
        <nav class="footer-nav" aria-label="Разделы сайта">
          <span class="footer-label">Разделы</span>
          ${navItems.map(([hash, label]) => `<a href="${href(hash)}">${label}</a>`).join('\n          ')}
        </nav>
        <div class="footer-contact">
          <span class="footer-label">Связаться</span>
          <a href="mailto:${SITE.email}">${SITE.email}</a>
          <button class="copy-btn" type="button" data-copy="${SITE.email}">${icon('copy')}<span>Скопировать</span></button>
          <p>Отвечаем по будням, 10:00–19:00 (МСК).</p>
        </div>
      </div>
      <div class="footer-bottom">
        <span>© 2026 ${SITE.brand}. Демо-сайт агентства.</span>
        <span>Кейсы, цены и сроки — демонстрационные материалы.</span>
        <div class="footer-links">
          <a href="${privacyHref}">Политика конфиденциальности</a>
          <a class="footer-top-link" href="#top">Наверх ${icon('arrow-up')}</a>
        </div>
      </div>
    </div>
  </footer>`;
}

function renderFilters() {
  return filters
    .map(
      (filter) =>
        `<button class="filter-btn" type="button" data-filter="${filter.id}" aria-pressed="${filter.id === 'all' ? 'true' : 'false'}">${filter.label}</button>`,
    )
    .join('\n          ');
}

function renderCaseCards() {
  const sizes = ['wide', 'narrow', 'narrow', 'wide', 'half', 'half'];
  const cardAlt = (item) => `Скриншот главной страницы концепта «${item.name}» — ${item.categoryLabel.toLowerCase()}`;
  return cases
    .map(
      (item, index) => `
          <a class="case-card case-card--${sizes[index]}" href="cases/${item.slug}.html" data-category="${item.filter}">
            <span class="case-card__media">
              <span class="case-card__chrome">
                <span class="case-card__dots" aria-hidden="true"><i></i><i></i><i></i></span>
                <span class="case-card__url">${item.url}</span>
              </span>
              <span class="case-card__img">
                <img src="assets/cases/${item.slug}-cover.webp" width="1440" height="1024" alt="${cardAlt(item)}" loading="lazy" decoding="async">
              </span>
            </span>
            <span class="case-card__body">
              <span class="case-card__meta">
                <span class="case-card__cat">${item.categoryLabel}</span>
                <span class="case-card__dot" aria-hidden="true">·</span>
                <span>${item.category}</span>
                <span class="case-card__demo">демо-концепт</span>
              </span>
              <span class="case-card__title-row">
                <h3>${item.name}</h3>
                <span class="case-card__arrow">${icon('arrow-up-right')}</span>
              </span>
              <span class="case-card__desc">${item.summary}</span>
              <span class="case-card__tags">${item.cardTags.map((tag) => `<span>${tag}</span>`).join('')}</span>
            </span>
          </a>`,
    )
    .join('');
}

function renderPackages() {
  return packages
    .map(
      (plan) => `
          <article class="plan${plan.featured ? ' plan--featured' : ''}">
            <div class="plan__top">
              <h3>${plan.name}</h3>
              ${plan.featured ? '<span class="plan__badge">Оптимально для роста</span>' : ''}
            </div>
            <p class="plan__desc">${plan.description}</p>
            <div class="plan__price">
              <strong>${plan.price}</strong>
              <span>Срок: ${plan.term}</span>
            </div>
            <a class="btn ${plan.featured ? 'btn--lime' : 'btn--primary'} btn--full" href="#contact" data-plan="${plan.id}">Обсудить проект ${icon('arrow-up-right')}</a>
            <ul class="plan__features">
              ${plan.features.map((feature) => `<li>${icon('check')}<span>${feature}</span></li>`).join('\n              ')}
            </ul>
          </article>`,
    )
    .join('');
}

function renderPromotionPlans() {
  return promotionPlans
    .map(
      (plan) => `
            <article class="promo-plan">
              <h4>${plan.name}</h4>
              <span class="promo-plan__price">${plan.price}</span>
              <p>${plan.text}</p>
            </article>`,
    )
    .join('');
}

const faqs = [
  {
    q: 'Сколько времени занимает разработка сайта?',
    a: 'Лендинг занимает 3–4 недели, корпоративный сайт — 6–8 недель, интернет-магазин — 8–12 недель. Точный срок фиксируем в плане работ после брифа.',
  },
  {
    q: 'Что нужно для старта?',
    a: 'Короткий бриф и материалы, которые уже есть: логотип, тексты, фото, примеры сайтов, которые нравятся. Если чего-то нет, поможем собрать структуру и контент.',
  },
  {
    q: 'Вы пишете тексты и делаете фото?',
    a: 'Да, структура и текстовая упаковка входят в проектирование. Для предметной съёмки подключаем проверенных фотографов, а иллюстрации и графику делаем сами.',
  },
  {
    q: 'Делаете ли вы 3D-графику и модели?',
    a: 'Да. Разрабатываем 3D-модели для сайтов и карточек товаров, интерактивные вьюеры с вращением и сменой палитры, студийные рендеры и анимацию. Модели оптимизируем для WebGL и передаём в формате GLB.',
  },
  {
    q: 'Как вы продвигаете сайт?',
    a: 'Начинаем с технической SEO-базы и аналитики, затем собираем семантику, контент-план и рекламные кампании. Каждый месяц сверяем результаты с планом и корректируем стратегию.',
  },
  {
    q: 'Смогу ли я сам управлять сайтом?',
    a: 'Да. Передаём доступ к CMS, записываем короткие видеоинструкции и остаёмся на связи в течение гарантийного периода.',
  },
  {
    q: 'Что происходит после запуска?',
    a: 'Следим за стабильностью, обновляем системы и помогаем с доработками. Продолжить можно по ежемесячной поддержке или отдельными задачами.',
  },
];

function renderFaq() {
  return faqs
    .map(
      (item, index) => `
          <details class="faq-item"${index === 0 ? ' open' : ''}>
            <summary><span>${item.q}</span><span class="faq-icon">${icon('plus')}</span></summary>
            <div class="faq-answer"><p>${item.a}</p></div>
          </details>`,
    )
    .join('');
}

function renderCasePage(item, index) {
  const next = cases[(index + 1) % cases.length];
  const prefix = '../';
  const coverAlt = `Первый экран концепта «${item.name}» — ${item.categoryLabel.toLowerCase()}`;
  const detailAlt = `Второй экран концепта «${item.name}»: ключевые блоки и интерфейсные решения`;
  const mobileAlt = `Мобильная версия концепта «${item.name}»`;
  const stackItems = item.meta.stack.split(', ').map((part) => `<span>${part}</span>`).join('');
  return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${item.h1} — демо-кейс агентства ${SITE.brand}</title>
  <meta name="description" content="${item.summary} Демонстрационный концепт агентства ${SITE.brand}.">
  <meta name="theme-color" content="#E8EFF9">
  <meta property="og:type" content="article">
  <meta property="og:locale" content="ru_RU">
  <meta property="og:title" content="${item.h1} — демо-концепт ${SITE.brand}">
  <meta property="og:description" content="${item.summary}">
  <meta property="og:url" content="${SITE.origin}/cases/${item.slug}.html">
  <meta property="og:image" content="${SITE.origin}/assets/cases/${item.slug}-cover.webp">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="canonical" href="${SITE.origin}/cases/${item.slug}.html">
  <link rel="icon" href="${prefix}assets/favicon.svg" type="image/svg+xml">
  <link rel="preload" href="${prefix}assets/fonts/unbounded-cyrillic.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="${prefix}assets/css/styles.css?v=20261224-1">
  <script src="${prefix}assets/js/main.js?v=20261224-1" defer></script>
</head>
<body class="case-page case-page--${item.theme}" id="top">
  <a class="skip-link" href="#main">Перейти к содержанию</a>
  ${renderHeader({ prefix, isHome: false })}

  <main id="main">
    <nav class="wrap breadcrumbs" aria-label="Хлебные крошки">
      <a href="${prefix}index.html">Главная</a>
      ${icon('chevron-right')}
      <a href="${prefix}index.html#cases">Кейсы</a>
      ${icon('chevron-right')}
      <span aria-current="page">${item.name}</span>
    </nav>

    <header class="case-hero">
      <div class="wrap case-hero__grid">
        <div class="case-hero__copy">
          <div class="case-badges">
            <span class="badge badge--category">${item.categoryLabel}</span>
            <span class="badge badge--demo">Демо-концепт · ${item.year}</span>
          </div>
          <h1>${item.h1}</h1>
          <p class="case-hero__lead">${item.lead}</p>
        </div>
        <dl class="case-meta">
          <div><dt>Тип проекта</dt><dd>${item.meta.type}</dd></div>
          <div><dt>Наша роль</dt><dd>${item.meta.role}</dd></div>
          <div><dt>Технологии</dt><dd>${item.meta.stack}</dd></div>
          <div><dt>Срок концепта</dt><dd>${item.meta.term}</dd></div>
        </dl>
      </div>
    </header>

    <section class="wrap case-cover-section" aria-label="Первый экран проекта">
      <div class="case-stage">
        <div class="browser browser--large">
          <div class="browser__bar">
            <span class="browser__dots" aria-hidden="true"><i></i><i></i><i></i></span>
            <span class="browser__url">${item.url}</span>
            <span class="browser__tag">Демо-концепт</span>
          </div>
          <img src="${prefix}assets/cases/${item.slug}-cover.webp" width="1440" height="1024" alt="${coverAlt}" fetchpriority="high">
        </div>
      </div>
    </section>

    <section class="section case-story" aria-label="Задача и решение">
      <div class="wrap">
        <div class="case-two-col">
          <div class="case-block">
            <h2>Задача</h2>
            <p>${item.task}</p>
          </div>
          <div class="case-block">
            <h2>Решение</h2>
            <p>${item.solution}</p>
          </div>
        </div>
        <h2 class="sr-only">Ключевые решения</h2>
        <div class="decisions-grid">
          ${item.decisions
            .map(
              (decision, i) => `
          <article class="decision-card">
            <span class="decision-num">0${i + 1}</span>
            <h3>${decision.title}</h3>
            <p>${decision.text}</p>
          </article>`,
            )
            .join('')}
        </div>
      </div>
    </section>

    <section class="section case-detail" aria-label="Интерфейс проекта крупным планом">
      <div class="wrap">
        <div class="browser browser--wide">
          <div class="browser__bar">
            <span class="browser__dots" aria-hidden="true"><i></i><i></i><i></i></span>
            <span class="browser__url">${item.url}/showcase</span>
            <span class="browser__tag">Демо-концепт</span>
          </div>
          <img src="${prefix}assets/cases/${item.slug}-detail.webp" width="1440" height="1024" alt="${detailAlt}" loading="lazy" decoding="async">
        </div>
      </div>
    </section>

    <section class="section case-mobile" aria-labelledby="mobile-title">
      <div class="wrap case-mobile__grid">
        <div class="case-mobile__copy">
          <h2 id="mobile-title">Удобно на смартфоне</h2>
          <p>${item.mobileText}</p>
          <ul class="check-list">
            ${item.mobilePoints.map((point) => `<li>${icon('check')}<span>${point}</span></li>`).join('\n            ')}
          </ul>
          <div class="tech-stack">
            <span>Технологии концепта</span>
            <div class="chips">${stackItems}</div>
          </div>
        </div>
        <div class="phone-stage">
          <div class="phone-frame">
            <img src="${prefix}assets/cases/${item.slug}-mobile.webp" width="780" height="1688" alt="${mobileAlt}" loading="lazy" decoding="async">
          </div>
        </div>
      </div>
    </section>

    <section class="section case-promo" aria-labelledby="promo-title">
      <div class="wrap">
        <div class="case-promo__box">
          <div class="case-promo__head">
            <h2 id="promo-title">Как продвигаем проект</h2>
            <p>${item.promotion.lead}</p>
          </div>
          <div class="case-promo__grid">
            <div class="seo-panel">
              <span class="seo-label">SEO-запросы, под которые собрана структура</span>
              <ul class="query-list">
                ${item.promotion.seoQueries.map((query) => `<li>${icon('search')}<span>${query}</span></li>`).join('\n                ')}
              </ul>
            </div>
            <div class="channel-list">
              ${item.promotion.channels
                .map(
                  (channel, i) => `
              <div class="channel-item">
                <span class="channel-num">0${i + 1}</span>
                <div>
                  <h3>${channel.title}</h3>
                  <p>${channel.text}</p>
                </div>
              </div>`,
                )
                .join('')}
            </div>
          </div>
          <p class="case-disclaimer">План продвижения — часть демонстрационного концепта. Показатели не приводятся: для реального проекта они зависят от ниши, региона и бюджета.</p>
        </div>
      </div>
    </section>

    <section class="section case-next" aria-label="Следующий проект">
      <div class="wrap">
        <a class="next-case" href="${next.slug}.html">
          <div>
            <span class="next-case__label">Следующий кейс</span>
            <span class="next-case__name">${next.name}</span>
            <span class="next-case__desc">${next.categoryLabel} · демо-концепт</span>
          </div>
          <span class="next-case__arrow">${icon('arrow-up-right')}</span>
        </a>
      </div>
    </section>

    <section class="section case-cta" aria-label="Обсудить похожий проект">
      <div class="wrap case-cta__inner">
        <div>
          <h2>Нужен сайт, который решает задачу?</h2>
          <p>Расскажите о проекте — предложим структуру, дизайн-решение и план продвижения.</p>
        </div>
        <a class="btn btn--primary btn--lg" href="${prefix}index.html#contact">Обсудить проект ${icon('arrow-up-right')}</a>
      </div>
    </section>
  </main>

  ${renderFooter({ prefix, isHome: false })}
</body>
</html>
`;
}

function renderPrivacyPage() {
  const header = renderHeader({ prefix: '', isHome: false });
  const footer = renderFooter({ prefix: '', isHome: false });
  return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Политика конфиденциальности — ${SITE.brand}</title>
  <meta name="description" content="Как демо-сайт агентства ${SITE.brand} обращается с данными, которые вы указываете в форме обратной связи.">
  <meta name="theme-color" content="#E8EFF9">
  <meta name="robots" content="noindex">
  <link rel="canonical" href="${SITE.origin}/privacy.html">
  <link rel="icon" href="assets/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="assets/css/styles.css?v=20261224-1">
  <script src="assets/js/main.js?v=20261224-1" defer></script>
</head>
<body class="legal-page" id="top">
  <a class="skip-link" href="#main">Перейти к содержанию</a>
  ${header}
  <main id="main">
    <section class="legal">
      <div class="wrap">
        <a class="legal__back" href="index.html">${icon('arrow-left')} Вернуться на сайт</a>
        <h1>Политика конфиденциальности</h1>
        <p class="legal__lead">Это демонстрационная версия сайта агентства ${SITE.brand}. Ниже описано, как обрабатываются данные, которые вы добровольно указываете в форме обратной связи.</p>
        <div class="legal__body">
          <h2>1. Какие данные вы передаёте</h2>
          <p>В форме заявки вы указываете имя, email, телефон или ник в Telegram, интересующую услугу, ориентир по бюджету и описание задачи. Дополнительно сервер получает технические данные запроса: дату и время, IP-адрес и страницу, с которой отправлена форма. Не отправляйте через форму пароли, платёжные данные и другие чувствительные сведения.</p>
          <h2>2. Как работает форма</h2>
          <p>После проверки полей браузер отправляет данные формы на сервер сайта ${SITE.brand}. Сервер пересылает текст заявки в Telegram — мессенджер доставляет уведомление менеджеру. Заявка считается переданной после успешного ответа сервера. База данных на сайте не используется: заявки не сохраняются на сайте, но остаются в переписке Telegram, пока сообщение не удалят администраторы чата. Если автоматическая отправка недоступна, сайт предлагает отправить письмо на ${SITE.email} через ваш почтовый клиент.</p>
          <h2>3. Для чего используются данные</h2>
          <ul>
            <li>чтобы ответить на обращение и обсудить задачу;</li>
            <li>чтобы подготовить предложение по составу работ, срокам и стоимости;</li>
            <li>чтобы связаться с вами по указанному email или в Telegram.</li>
          </ul>
          <h2>4. Передача третьим лицам</h2>
          <p>Данные из заявки не продаются и не передаются третьим лицам, кроме доставки уведомления через Telegram (Telegram Messenger Inc.) и случаев, предусмотренных законодательством.</p>
          <h2>5. Ваши права</h2>
          <p>Вы можете запросить уточнение или удаление данных, которые отправили через форму или по почте, написав на <a href="mailto:${SITE.email}">${SITE.email}</a>. Мы ответим в течение рабочего дня.</p>
          <h2>6. Изменения политики</h2>
          <p>Перед реальным запуском сайта агентству необходимо заменить демонстрационный текст на действующую политику с реквизитами оператора персональных данных.</p>
          <p class="legal__note">Редакция от 24 декабря 2026 года. Документ носит демонстрационный характер и не является юридической консультацией.</p>
        </div>
      </div>
    </section>
  </main>
  ${footer}
</body>
</html>
`;
}

// ---------- Build ----------
const template = await fs.readFile(path.join(root, 'src', 'index.template.html'), 'utf8');

// Preload all icons that can appear in templates + generated fragments.
const generatedFragments = [
  renderHeader({ prefix: '', isHome: true }),
  renderHeader({ prefix: '../', isHome: false }),
  renderFooter({ prefix: '', isHome: true }),
  renderFooter({ prefix: '../', isHome: false }),
  renderFilters(),
  renderCaseCards(),
  renderPackages(),
  renderPromotionPlans(),
  renderFaq(),
];
const privacyTemplate = renderPrivacyPage();
const caseTemplates = cases.map((item, index) => renderCasePage(item, index));
await preloadIcons([template, privacyTemplate, ...caseTemplates, ...generatedFragments].join('\n'));

const html = template
  .replace('<!--HEADER-->', renderHeader({ prefix: '', isHome: true }))
  .replace('<!--FOOTER-->', renderFooter({ prefix: '', isHome: true }))
  .replace('{{filters}}', renderFilters())
  .replace('{{cases_grid}}', renderCaseCards())
  .replace('{{packages}}', renderPackages())
  .replace('{{promo_plans}}', renderPromotionPlans())
  .replace('{{faq}}', renderFaq());

await fs.writeFile(path.join(root, 'index.html'), resolveIcons(html), 'utf8');
await fs.writeFile(path.join(root, 'privacy.html'), resolveIcons(renderPrivacyPage()), 'utf8');
await fs.mkdir(path.join(root, 'cases'), { recursive: true });
for (const [index, item] of cases.entries()) {
  await fs.writeFile(path.join(root, 'cases', `${item.slug}.html`), resolveIcons(renderCasePage(item, index)), 'utf8');
}

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[`${SITE.origin}/`, ...cases.map((item) => `${SITE.origin}/cases/${item.slug}.html`)].map((url) => `  <url><loc>${url}</loc></url>`).join('\n')}
</urlset>
`;
await fs.writeFile(path.join(root, 'sitemap.xml'), sitemap, 'utf8');

// Интерактивный 3D-вьюер собирается в один локальный ES-модуль и подгружается
// динамически только при приближении к секции 3D.
await esbuild({
  entryPoints: [path.join(root, 'src', 'three', 'viewer.js')],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2020',
  minify: true,
  legalComments: 'none',
  banner: {
    js: `/*! Three.js r187 (MIT) + OrbitControls, GLTFLoader, RoomEnvironment. Собрано для сайта ${SITE.brand}. */`,
  },
  outfile: path.join(root, 'assets', 'js', 'three-viewer.min.js'),
  logLevel: 'silent',
});

console.log(`Built index.html, privacy.html, ${cases.length} case pages and 3D viewer bundle.`);
