import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const root = process.cwd();
const shotsDir = path.join(root, '.impeccable', 'review');
await fs.mkdir(shotsDir, { recursive: true });
await fs.mkdir(path.join(root, 'preview'), { recursive: true });

const port = 4187;
const base = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['scripts/serve.mjs', String(port)], { cwd: root, stdio: 'ignore' });
await new Promise((resolve) => setTimeout(resolve, 700));

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--force-color-profile=srgb', '--hide-scrollbars', '--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader'],
});

const issues = [];
const logIssue = (page, message) => issues.push(`${page}: ${message}`);

async function newPage(width, height, options = {}) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    locale: 'ru-RU',
    ...options,
  });
  const page = await context.newPage();
  page.on('console', (msg) => {
    if (msg.type() === 'error') logIssue(page.url(), `console error: ${msg.text()}`);
  });
  page.on('pageerror', (error) => logIssue(page.url(), `page error: ${error.message}`));
  page.on('response', (res) => {
    if (res.status() >= 400) logIssue(page.url(), `HTTP ${res.status()} ${res.url()}`);
  });
  return { context, page };
}

async function settle(page, waitForLazy = false) {
  await page.evaluate(async (includeLazy) => {
    await document.fonts.ready;
    const pending = Array.from(document.images).filter(
      (img) => !img.complete && (includeLazy || img.loading !== 'lazy'),
    );
    const waitImages = Promise.all(pending.map((img) => new Promise((resolve) => {
      img.addEventListener('load', resolve, { once: true });
      img.addEventListener('error', resolve, { once: true });
      setTimeout(resolve, 4000);
    })));
    await Promise.race([waitImages, new Promise((resolve) => setTimeout(resolve, 4500))]);
  }, waitForLazy);
  await page.waitForTimeout(450);
}

async function scrollThrough(page) {
  await page.evaluate(async () => {
    const step = Math.max(320, window.innerHeight * 0.72);
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 130));
    }
    await new Promise((resolve) => setTimeout(resolve, 450));
    window.scrollTo(0, 0);
    await new Promise((resolve) => setTimeout(resolve, 180));
  });
}

async function auditPage(page, label) {
  const data = await page.evaluate(() => {
    const doc = document.documentElement;
    const ids = new Set(Array.from(document.querySelectorAll('[id]')).map((el) => el.id));
    const brokenAnchors = Array.from(document.querySelectorAll('a[href]'))
      .map((a) => a.getAttribute('href'))
      .filter((href) => href && href.startsWith('#') && href.length > 1 && !ids.has(href.slice(1)));
    const images = Array.from(document.images).map((img) => ({ src: img.getAttribute('src'), loaded: img.complete && img.naturalWidth > 0 }));
    const fonts = {
      unbounded: document.fonts.check('500 40px Unbounded'),
      onest: document.fonts.check('400 16px Onest'),
    };
    const sections = Array.from(document.querySelectorAll('main > section, main > .ticker')).map((el) => {
      const r = el.getBoundingClientRect();
      return {
        id: el.id || el.className,
        top: Math.round(r.top + window.scrollY),
        bottom: Math.round(r.bottom + window.scrollY),
        height: Math.round(r.height),
      };
    });
    return {
      title: document.title,
      viewport: { w: window.innerWidth, h: window.innerHeight, cw: doc.clientWidth },
      scrollWidth: doc.scrollWidth,
      scrollHeight: doc.scrollHeight,
      overflowX: doc.scrollWidth > doc.clientWidth + 1 || window.innerWidth > doc.clientWidth + 1,
      brokenAnchors,
      brokenImages: images.filter((img) => !img.loaded),
      fonts,
      sections,
      h1: document.querySelectorAll('h1').length,
    };
  });
  if (data.overflowX) logIssue(label, `horizontal overflow: scrollWidth ${data.scrollWidth} > ${data.viewport.w}`);
  if (data.brokenAnchors.length) logIssue(label, `broken anchors: ${data.brokenAnchors.join(', ')}`);
  if (data.brokenImages.length) logIssue(label, `unloaded images: ${data.brokenImages.map((i) => i.src).join(', ')}`);
  if (!data.fonts.unbounded || !data.fonts.onest) logIssue(label, `fonts not loaded: ${JSON.stringify(data.fonts)}`);
  if (data.h1 !== 1) logIssue(label, `expected 1 h1, found ${data.h1}`);
  return data;
}

async function saveShot(page, filename, fullPage = true) {
  const buffer = await page.screenshot({ fullPage, type: 'png' });
  await fs.writeFile(path.join(shotsDir, filename), buffer);
  return buffer;
}

// ---------- Desktop home ----------
{
  const { context, page } = await newPage(1440, 900, { permissions: ['clipboard-read', 'clipboard-write'] });
  await page.goto(`${base}/index.html`, { waitUntil: 'networkidle' });
  await settle(page, true);
  const topShot = await saveShot(page, 'desktop.png', false);
  await sharp(topShot).resize({ width: 1440 }).jpeg({ quality: 90 }).toFile(path.join(root, 'preview', 'desktop-home.jpg'));
  await scrollThrough(page);
  await settle(page, true);
  const audit = await auditPage(page, 'index 1440');
  await saveShot(page, 'desktop-full.png', true);
  console.log('DESKTOP AUDIT', JSON.stringify(audit, null, 2));

  // filter interactions
  await page.locator('.filter-btn[data-filter="ecommerce"]').click();
  const visibleEcom = await page.locator('.case-card:not([hidden])').count();
  if (visibleEcom !== 2) logIssue('index filter', `expected 2 ecommerce cards, got ${visibleEcom}`);
  await page.locator('.filter-btn[data-filter="b2b"]').click();
  const visibleB2b = await page.locator('.case-card:not([hidden])').count();
  if (visibleB2b !== 1) logIssue('index filter', `expected 1 b2b card, got ${visibleB2b}`);
  await saveShot(page, 'desktop-filter-b2b.png', false);
  await page.locator('.filter-btn[data-filter="all"]').click();
  if ((await page.locator('.case-card:not([hidden])').count()) !== 6) logIssue('index filter', 'all filter did not restore 6 cards');

  // FAQ accordion
  const secondFaq = page.locator('.faq-item').nth(1);
  await secondFaq.locator('summary').click();
  if (!(await secondFaq.evaluate((el) => el.open))) logIssue('index faq', 'second FAQ did not open');
  if (await page.locator('.faq-item').first().evaluate((el) => el.open)) logIssue('index faq', 'first FAQ stayed open');

  // Copy email
  await page.locator('.faq-contact .copy-btn').click();
  await page.waitForTimeout(120);
  const copyLabel = await page.locator('.faq-contact .copy-btn span').textContent();
  if (copyLabel !== 'Скопировано') logIssue('index copy', `expected copied label, got '${copyLabel}'`);
  const clipboardValue = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
  if (clipboardValue !== 'hello@diboard.ru') logIssue('index copy', `clipboard value mismatch: '${clipboardValue}'`);

  // Preset click
  await page.locator('[data-plan="corporate"]').click();
  const presetService = await page.locator('#service').inputValue();
  if (presetService !== 'Новый сайт') logIssue('index preset', `expected 'Новый сайт', got '${presetService}'`);
  await page.locator('[data-preset-service="Продвижение и реклама"]').click();
  const promoPreset = await page.locator('#service').inputValue();
  if (promoPreset !== 'Продвижение и реклама') logIssue('index preset', `expected promo preset, got '${promoPreset}'`);
  await page.locator('[data-preset-service="3D-графика и модели"]').click();
  const threePreset = await page.locator('#service').inputValue();
  if (threePreset !== '3D-графика и модели') logIssue('index preset', `expected 3D preset, got '${threePreset}'`);

  // Empty form errors
  await page.locator('#service').selectOption('');
  await page.locator('#project-form button[type="submit"]').click();
  const errorCount = await page.locator('.field-error:not(:empty)').count();
  if (errorCount < 5) logIssue('index form', `expected 5 validation errors, got ${errorCount}`);
  await page.locator('#contact').scrollIntoViewIfNeeded();
  await saveShot(page, 'desktop-form-errors.png', false);

  // Invalid contact
  await page.locator('#name').fill('Анна');
  await page.locator('#contact-info').fill('не-почта');
  await page.locator('#service').selectOption('Новый сайт');
  await page.locator('#message').fill('Нужен новый сайт для студии с блогом и записью.');
  await page.locator('#consent').check();
  await page.locator('#project-form button[type="submit"]').click();
  const contactErr = await page.locator('#contact-error').textContent();
  if (!contactErr || !contactErr.includes('email')) logIssue('index form', 'invalid contact did not produce message');

  // Успешная отправка: подменяем серверный /api/lead и проверяем payload и состояние формы.
  await page.locator('#contact-info').fill('anna@example.com');
  let leadPayload = null;
  const leadRoute = '**/api/lead';
  await page.route(leadRoute, async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    leadPayload = JSON.parse(route.request().postData() || '{}');
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) });
  });
  await page.locator('#project-form button[type="submit"]').click();
  await page.waitForFunction(() => {
    const node = document.getElementById('formStatus');
    return node && !node.hidden && node.textContent.includes('Заявка отправлена');
  }, null, { timeout: 5000 }).catch(() => {});
  const statusVisible = await page.locator('#formStatus').isVisible().catch(() => false);
  const statusText = statusVisible ? await page.locator('#formStatus').textContent() : '';
  if (!statusVisible || !statusText.includes('Заявка отправлена')) logIssue('index form', `valid submit did not show status: ${statusText}`);
  if (!leadPayload || leadPayload.name !== 'Анна' || leadPayload.contact !== 'anna@example.com' || leadPayload.service !== 'Новый сайт' || leadPayload.consent !== true || typeof leadPayload.startedAt !== 'number' || !leadPayload.message.includes('студии')) {
    logIssue('index form', `unexpected payload sent to /api/lead: ${JSON.stringify(leadPayload)}`);
  }
  if (leadPayload && leadPayload.website !== '') logIssue('index form', 'honeypot field must be empty in normal submission');
  const afterSuccess = await page.evaluate(() => ({
    name: document.getElementById('name').value,
    message: document.getElementById('message').value,
    disabled: document.querySelector('#project-form button[type="submit"]').disabled,
  }));
  if (afterSuccess.name || afterSuccess.message || afterSuccess.disabled) logIssue('index form', `form was not reset after success: ${JSON.stringify(afterSuccess)}`);
  await saveShot(page, 'desktop-form-success.png', false);

  // Если сервер не настроен или недоступен — показываем ошибку и запасной mailto.
  await page.unroute(leadRoute);
  await page.route(leadRoute, (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ ok: false, code: 'not_configured', message: 'Автоматическая отправка временно недоступна. Напишите нам на hello@diboard.ru.' }),
  }));
  await page.locator('#name').fill('Анна');
  await page.locator('#contact-info').fill('anna@example.com');
  await page.locator('#service').selectOption('Дизайн и брендинг');
  await page.locator('#message').fill('Нужна айдентика для новой линейки продуктов.');
  await page.locator('#consent').check();
  await page.locator('#project-form button[type="submit"]').click();
  await page.waitForFunction(() => document.getElementById('formStatus')?.classList.contains('is-error'), null, { timeout: 5000 }).catch(() => {});
  const errorState = await page.evaluate(() => {
    const node = document.getElementById('formStatus');
    const link = node.querySelector('a');
    return {
      isError: node.classList.contains('is-error'),
      text: node.textContent,
      href: link ? link.getAttribute('href') : '',
      disabled: document.querySelector('#project-form button[type="submit"]').disabled,
    };
  });
  if (!errorState.isError || !errorState.text.includes('Не удалось отправить заявку') || !errorState.href.startsWith('mailto:hello@diboard.ru?subject=') || errorState.disabled) {
    logIssue('index form', `server error fallback failed: ${JSON.stringify(errorState)}`);
  }
  await context.close();
}

// ---------- Digital Identity Brand section ----------
{
  const { context, page } = await newPage(1440, 900);
  await page.goto(`${base}/index.html`, { waitUntil: 'load' });
  await settle(page);
  await page.evaluate(() => {
    const section = document.querySelector('#identity');
    window.scrollTo({ top: section.getBoundingClientRect().top + window.scrollY - 78, left: 0, behavior: 'instant' });
  });
  await page.waitForTimeout(500);
  await saveShot(page, 'identity-desktop.png', false);

  const identityInfo = await page.evaluate(() => {
    const nodes = Array.from(document.querySelectorAll('.identity-node'));
    const hub = document.querySelector('.identity-hub');
    const hubRect = hub.getBoundingClientRect();
    const rects = nodes.map((node) => node.getBoundingClientRect());
    const overlapsHub = rects.some((r) => !(r.right <= hubRect.left || r.left >= hubRect.right || r.bottom <= hubRect.top || r.top >= hubRect.bottom));
    let overlapsNodes = false;
    for (let i = 0; i < rects.length; i += 1) {
      for (let j = i + 1; j < rects.length; j += 1) {
        const a = rects[i];
        const b = rects[j];
        if (!(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom)) overlapsNodes = true;
      }
    }
    return {
      count: nodes.length,
      center: hub.innerText.replace(/\s+/g, ' ').trim(),
      overlapsHub,
      overlapsNodes,
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    };
  });
  if (identityInfo.count !== 8) logIssue('identity', `expected 8 nodes, got ${identityInfo.count}`);
  if (!identityInfo.center.includes('Digital Identity Brand')) logIssue('identity', `center copy mismatch: ${identityInfo.center}`);
  if (identityInfo.overlapsHub || identityInfo.overlapsNodes) logIssue('identity', 'nodes overlap the hub or each other');
  if (identityInfo.overflow) logIssue('identity', 'horizontal overflow at 1440');

  const nodeState = (selector) => page.locator(selector).evaluate((node) => ({
    active: node.classList.contains('is-active'),
    pressed: node.getAttribute('aria-pressed'),
    en: getComputedStyle(node.querySelector('.identity-node__en')).opacity,
    ru: getComputedStyle(node.querySelector('.identity-node__ru')).opacity,
    ruText: node.querySelector('.identity-node__ru').textContent.trim(),
  }));
  const hubState = () => page.locator('.identity-hub').evaluate((node) => ({
    active: node.classList.contains('is-active'),
    pressed: node.getAttribute('aria-pressed'),
    en: getComputedStyle(node.querySelector('.identity-hub__title--en')).opacity,
    ru: getComputedStyle(node.querySelector('.identity-hub__title--ru')).opacity,
    ruText: node.querySelector('.identity-hub__title--ru').innerText.replace(/\s+/g, ' ').trim(),
    enText: node.querySelector('.identity-hub__title--en').innerText.replace(/\s+/g, ' ').trim(),
    subEn: getComputedStyle(node.querySelector('.identity-hub__sub--en')).opacity,
    subRu: getComputedStyle(node.querySelector('.identity-hub__sub--ru')).opacity,
  }));

  // Наведение на центр тоже переводит надпись и меняет подпись на английский оригинал.
  await page.locator('.identity-hub').hover();
  await page.waitForTimeout(300);
  const hubHover = await hubState();
  if (hubHover.en !== '0' || hubHover.ru !== '1' || hubHover.ruText !== 'Цифровая айдентика бренда' || hubHover.subEn !== '1' || hubHover.subRu !== '0') {
    logIssue('identity hub', `hover translation failed: ${JSON.stringify(hubHover)}`);
  }
  await saveShot(page, 'identity-hub-hover.png', false);
  await page.mouse.move(20, 160);
  await page.waitForTimeout(300);
  const hubLeft = await hubState();
  if (hubLeft.en !== '1' || hubLeft.ru !== '0' || hubLeft.subEn !== '0' || hubLeft.subRu !== '1') {
    logIssue('identity hub', `label did not return after mouse leave: ${JSON.stringify(hubLeft)}`);
  }

  // Hover переводит подпись на русский и возвращает английскую после ухода курсора.
  await page.locator('.identity-node--top').hover();
  await page.waitForTimeout(280);
  const hovered = await nodeState('.identity-node--top');
  if (hovered.en !== '0' || hovered.ru !== '1' || hovered.ruText !== 'Коммуникация') logIssue('identity', `hover translation failed: ${JSON.stringify(hovered)}`);
  await saveShot(page, 'identity-hover.png', false);
  await page.mouse.move(20, 160);
  await page.waitForTimeout(280);
  const left = await nodeState('.identity-node--top');
  if (left.en !== '1' || left.ru !== '0') logIssue('identity', `label did not return after mouse leave: ${JSON.stringify(left)}`);

  // Клик закрепляет перевод, Escape снимает.
  await page.locator('.identity-node--r').click();
  await page.mouse.move(20, 160);
  await page.waitForTimeout(280);
  const pinned = await nodeState('.identity-node--r');
  if (!pinned.active || pinned.pressed !== 'true' || pinned.ru !== '1' || pinned.ruText !== 'Поведение') logIssue('identity', `click pin failed: ${JSON.stringify(pinned)}`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(260);
  const unpinned = await nodeState('.identity-node--r');
  if (unpinned.active || unpinned.pressed !== 'false') logIssue('identity', `Escape did not clear pinned translation: ${JSON.stringify(unpinned)}`);
  // После Escape фокус остаётся на кнопке и :focus-visible честно показывает перевод; вне фокуса возвращается английский.
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.waitForTimeout(260);
  const blurred = await nodeState('.identity-node--r');
  if (blurred.en !== '1' || blurred.ru !== '0') logIssue('identity', `label did not return after blur: ${JSON.stringify(blurred)}`);

  // Клавиатурный фокус тоже показывает перевод.
  await page.locator('.identity-foot .btn').focus();
  await page.keyboard.press('Shift+Tab');
  await page.waitForTimeout(260);
  const focused = await page.evaluate(() => {
    const node = document.activeElement;
    return {
      isNode: node.classList.contains('identity-node'),
      focusVisible: node.matches(':focus-visible'),
      ru: getComputedStyle(node.querySelector('.identity-node__ru')).opacity,
      ruText: node.querySelector('.identity-node__ru').textContent.trim(),
    };
  });
  if (!focused.isNode || !focused.focusVisible || focused.ru !== '1' || focused.ruText !== 'Дизайн') logIssue('identity', `keyboard translation failed: ${JSON.stringify(focused)}`);

  // CTA подставляет тему «Дизайн и брендинг» в форму.
  await page.locator('.identity-foot .btn').click();
  await page.waitForTimeout(250);
  const identityPreset = await page.locator('#service').inputValue();
  if (identityPreset !== 'Дизайн и брендинг') logIssue('identity', `CTA preset failed: '${identityPreset}'`);
  console.log('IDENTITY', JSON.stringify({ ...identityInfo, hubHovered: hubHover.ruText, hovered: hovered.ruText, pinned: pinned.ruText, keyboard: focused.ruText, preset: identityPreset }));
  await context.close();
}

// ---------- Desktop 3D studio ----------
{
  const { context, page } = await newPage(1440, 900);
  await page.goto(`${base}/index.html`, { waitUntil: 'load' });
  await settle(page);
  await page.evaluate(() => {
    const section = document.querySelector('#three-d');
    window.scrollTo({ top: section.getBoundingClientRect().top + window.scrollY - 82, left: 0, behavior: 'instant' });
  });
  try {
    await page.waitForSelector('#threeViewer.is-ready', { timeout: 20000 });
  } catch (error) {
    logIssue('three-d', 'viewer did not become ready');
  }
  await page.waitForTimeout(500);
  await saveShot(page, 'three-desktop.png', false);
  const firstModel = await page.locator('#modelName').textContent();
  if (firstModel !== 'Цифровая доска') logIssue('three-d', `unexpected first model: ${firstModel}`);
  const readyState = await page.evaluate(() => ({
    cardClass: document.querySelector('#threeViewer').className,
    loadingHidden: document.querySelector('#viewerLoading').hidden,
    busy: document.querySelector('#threeViewer').getAttribute('aria-busy'),
    download: document.querySelector('#modelDownload').getAttribute('href'),
    canvasOpacity: getComputedStyle(document.querySelector('#threeCanvas')).opacity,
  }));
  if (!readyState.cardClass.includes('is-ready') || !readyState.loadingHidden || readyState.busy !== 'false') {
    logIssue('three-d', `unexpected ready state: ${JSON.stringify(readyState)}`);
  }
  if (!readyState.download || !readyState.download.includes('/assets/models/board.glb')) {
    logIssue('three-d', `unexpected download href: ${readyState.download}`);
  }
  if (Number(readyState.canvasOpacity) < 0.9) logIssue('three-d', `canvas opacity is ${readyState.canvasOpacity}`);

  const expectedNames = { layers: 'Слои сайта', orbita: 'Орбита', board: 'Цифровая доска' };
  for (const [slug, expectedName] of Object.entries(expectedNames)) {
    await page.locator(`[data-model-tab="${slug}"]`).click();
    await page.waitForFunction(
      (name) => document.querySelector('#threeViewer').classList.contains('is-ready') && document.querySelector('#modelName').textContent === name,
      expectedName,
      { timeout: 20000 },
    ).catch(() => logIssue('three-d', `model ${slug} did not load`));
    await page.waitForTimeout(350);
    const href = await page.locator('#modelDownload').getAttribute('href');
    if (!href || !href.includes(`/assets/models/${slug}.glb`)) logIssue('three-d', `download href not updated for ${slug}: ${href}`);
    if (slug === 'layers') await saveShot(page, 'three-desktop-layers.png', false);
    if (slug === 'orbita') await saveShot(page, 'three-desktop-orbita.png', false);
  }

  // Palette, wireframe, auto-rotate and reset.
  await page.locator('.palette-btn[data-palette="coral"]').click();
  const paletteState = await page.locator('.palette-btn[data-palette="coral"]').getAttribute('aria-pressed');
  if (paletteState !== 'true') logIssue('three-d', 'palette button did not become active');
  await page.locator('[data-action="wireframe"]').click();
  if ((await page.locator('[data-action="wireframe"]').getAttribute('aria-pressed')) !== 'true') logIssue('three-d', 'wireframe did not toggle');
  await saveShot(page, 'three-desktop-wire.png', false);
  await page.locator('[data-action="wireframe"]').click();
  const rotateBefore = await page.locator('[data-action="rotate"]').getAttribute('aria-pressed');
  await page.locator('[data-action="rotate"]').click();
  const rotateAfter = await page.locator('[data-action="rotate"]').getAttribute('aria-pressed');
  if (rotateBefore === rotateAfter) logIssue('three-d', 'auto-rotate toggle did not change state');
  await page.locator('[data-action="reset"]').click();
  const resetStatus = await page.locator('#viewerStatus').textContent();
  if (!resetStatus.includes('сброшен')) logIssue('three-d', `reset status not announced: ${resetStatus}`);
  await page.locator('[data-action="rotate"]').click(); // остановить автоповорот для стабильного сравнения

  // Drag to rotate should change the canvas pixels.
  const canvas = page.locator('#threeCanvas');
  const box = await canvas.boundingBox();
  if (box) {
    await page.waitForTimeout(250);
    const before = await canvas.screenshot();
    await page.mouse.move(box.x + box.width * 0.52, box.y + box.height * 0.48);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.72, box.y + box.height * 0.42, { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(550);
    const after = await canvas.screenshot();
    if (Buffer.compare(before, after) === 0) logIssue('three-d', 'drag did not rotate the model');
    await page.locator('#threeCanvas').focus();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Home');
  }

  // Keyboard tab navigation.
  await page.locator('#three-tab-board').focus();
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(
    () => document.querySelector('.viewer-tab[aria-selected="true"]')?.dataset.modelTab === 'layers' && document.querySelector('#threeViewer').classList.contains('is-ready'),
    null,
    { timeout: 15000 },
  ).catch(() => logIssue('three-d', 'keyboard tab navigation failed'));
  await page.waitForTimeout(300);
  const activeTab = await page.locator('.viewer-tab[aria-selected="true"]').getAttribute('data-model-tab');
  if (activeTab !== 'layers') logIssue('three-d', `expected layers tab after ArrowRight, got ${activeTab}`);

  // Download target responds.
  const downloadHref = await page.locator('#modelDownload').getAttribute('href');
  const downloadRes = await page.request.get(downloadHref);
  if (!downloadRes.ok()) logIssue('three-d', `GLB download failed: ${downloadRes.status()}`);
  console.log('3D DESKTOP', JSON.stringify({ ready: readyState.cardClass, firstModel, tab: activeTab, download: downloadHref.split('/').pop() }));
  await context.close();
}

// ---------- Tablet home ----------
for (const [w, h, name] of [[1024, 768, 'tablet-1024'], [768, 1024, 'tablet-768']]) {
  const { context, page } = await newPage(w, h);
  await page.goto(`${base}/index.html`, { waitUntil: 'networkidle' });
  await settle(page, true);
  await saveShot(page, `${name}.png`, false);
  await scrollThrough(page);
  await settle(page, true);
  const audit = await auditPage(page, `index ${w}`);
  await saveShot(page, `${name}-full.png`, true);
  console.log(`${name.toUpperCase()} AUDIT`, JSON.stringify({ overflowX: audit.overflowX, scrollHeight: audit.scrollHeight, sections: audit.sections }, null, 2));
  await context.close();
}

// ---------- Mobile home ----------
{
  const { context, page } = await newPage(390, 844, { deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(`${base}/index.html`, { waitUntil: 'networkidle' });
  await settle(page);
  const mobileTop = await saveShot(page, 'mobile.png', false);
  await sharp(mobileTop).resize({ width: 780 }).jpeg({ quality: 90 }).toFile(path.join(root, 'preview', 'mobile-home.jpg'));
  await scrollThrough(page);
  await settle(page);
  const audit = await auditPage(page, 'index 390');
  await saveShot(page, 'mobile-full.png', true);
  console.log('MOBILE AUDIT', JSON.stringify({ overflowX: audit.overflowX, scrollHeight: audit.scrollHeight, sections: audit.sections }, null, 2));

  // Mobile menu open / close
  await page.locator('.menu-toggle').click();
  await page.waitForTimeout(150);
  if (!(await page.locator('#mobileMenu').isVisible())) logIssue('index mobile menu', 'menu did not open');
  const expanded = await page.locator('.menu-toggle').getAttribute('aria-expanded');
  if (expanded !== 'true') logIssue('index mobile menu', 'aria-expanded not true after open');
  await saveShot(page, 'mobile-menu.png', false);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
  if (await page.locator('#mobileMenu').isVisible()) logIssue('index mobile menu', 'menu did not close on Escape');

  // Digital Identity Brand: на сенсорном экране перевод закрепляется нажатием.
  await page.evaluate(() => {
    const section = document.querySelector('#identity');
    window.scrollTo({ top: section.getBoundingClientRect().top + window.scrollY - 70, left: 0, behavior: 'instant' });
  });
  await page.waitForTimeout(450);
  await saveShot(page, 'identity-mobile.png', false);
  const mobileIdentity = await page.evaluate(() => {
    const nodes = Array.from(document.querySelectorAll('.identity-node'));
    return {
      count: nodes.length,
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      columns: getComputedStyle(document.querySelector('.identity-nodes')).gridTemplateColumns.split(' ').length,
      hubVisible: document.querySelector('.identity-hub').getBoundingClientRect().width > 200,
    };
  });
  if (mobileIdentity.count !== 8) logIssue('identity mobile', `expected 8 nodes, got ${mobileIdentity.count}`);
  if (mobileIdentity.overflowX) logIssue('identity mobile', 'horizontal overflow on 390');
  if (mobileIdentity.columns !== 2) logIssue('identity mobile', `expected 2 columns, got ${mobileIdentity.columns}`);
  await page.locator('.identity-node--top').tap();
  await page.waitForTimeout(300);
  const mobileTapped = await page.locator('.identity-node--top').evaluate((node) => ({
    active: node.classList.contains('is-active'),
    pressed: node.getAttribute('aria-pressed'),
    ru: getComputedStyle(node.querySelector('.identity-node__ru')).opacity,
    ruText: node.querySelector('.identity-node__ru').textContent.trim(),
  }));
  if (!mobileTapped.active || mobileTapped.pressed !== 'true' || mobileTapped.ru !== '1' || mobileTapped.ruText !== 'Коммуникация') {
    logIssue('identity mobile', `tap translation failed: ${JSON.stringify(mobileTapped)}`);
  }
  await saveShot(page, 'identity-mobile-active.png', false);
  await page.locator('.identity-node--top').tap();
  await page.waitForTimeout(250);
  if (await page.locator('.identity-node--top').evaluate((node) => node.classList.contains('is-active'))) logIssue('identity mobile', 'second tap did not reset translation');
  await page.locator('.identity-hub').tap();
  await page.waitForTimeout(300);
  const mobileHubTapped = await page.locator('.identity-hub').evaluate((node) => ({
    active: node.classList.contains('is-active'),
    pressed: node.getAttribute('aria-pressed'),
    ru: getComputedStyle(node.querySelector('.identity-hub__title--ru')).opacity,
    ruText: node.querySelector('.identity-hub__title--ru').innerText.replace(/\s+/g, ' ').trim(),
  }));
  if (!mobileHubTapped.active || mobileHubTapped.pressed !== 'true' || mobileHubTapped.ru !== '1' || mobileHubTapped.ruText !== 'Цифровая айдентика бренда') {
    logIssue('identity mobile', `hub tap translation failed: ${JSON.stringify(mobileHubTapped)}`);
  }
  await page.locator('.identity-hub').tap();
  await page.waitForTimeout(250);
  if (await page.locator('.identity-hub').evaluate((node) => node.classList.contains('is-active'))) logIssue('identity mobile', 'second hub tap did not reset translation');
  console.log('IDENTITY MOBILE', JSON.stringify({ ...mobileIdentity, tapped: mobileTapped.ruText, hubTapped: mobileHubTapped.ruText }));

  // Mobile 3D studio.
  await page.evaluate(() => {
    const section = document.querySelector('#three-d');
    window.scrollTo({ top: section.getBoundingClientRect().top + window.scrollY - 76, left: 0, behavior: 'instant' });
  });
  try {
    await page.waitForSelector('#threeViewer.is-ready', { timeout: 25000 });
  } catch (error) {
    logIssue('three-d mobile', 'viewer did not become ready');
  }
  await page.waitForTimeout(500);
  await saveShot(page, 'three-mobile.png', false);
  const mobile3d = await page.evaluate(() => {
    const card = document.querySelector('#threeViewer');
    const rect = card.getBoundingClientRect();
    const toolbar = card.querySelector('.viewer-toolbar').getBoundingClientRect();
    return {
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1 || window.innerWidth > document.documentElement.clientWidth + 1,
      cardClass: card.className,
      cardWidth: Math.round(rect.width),
      cardHeight: Math.round(rect.height),
      toolbarInside: toolbar.left >= rect.left - 1 && toolbar.right <= rect.right + 1,
      labelsHidden: getComputedStyle(card.querySelector('.tool-label')).display === 'none',
    };
  });
  if (mobile3d.overflowX) logIssue('three-d mobile', 'horizontal overflow on 390');
  if (!mobile3d.cardClass.includes('is-ready')) logIssue('three-d mobile', `viewer not ready: ${mobile3d.cardClass}`);
  if (!mobile3d.toolbarInside) logIssue('three-d mobile', 'toolbar overflows viewer card');
  await page.locator('[data-model-tab="orbita"]').click();
  await page.waitForFunction(
    () => document.querySelector('#threeViewer').classList.contains('is-ready') && document.querySelector('#modelName').textContent === 'Орбита',
    null,
    { timeout: 20000 },
  ).catch(() => logIssue('three-d mobile', 'orbita model did not load'));
  await page.waitForTimeout(400);
  await saveShot(page, 'three-mobile-orbita.png', false);
  console.log('3D MOBILE', JSON.stringify(mobile3d));
  await context.close();
}

// ---------- Extra mobile width 320 ----------
{
  const { context, page } = await newPage(320, 690, { isMobile: true, hasTouch: true });
  await page.goto(`${base}/index.html`, { waitUntil: 'networkidle' });
  await settle(page);
  await scrollThrough(page);
  await settle(page);
  const audit = await auditPage(page, 'index 320');
  console.log('SMALL MOBILE AUDIT', JSON.stringify({ overflowX: audit.overflowX, scrollWidth: audit.scrollWidth, scrollHeight: audit.scrollHeight }));
  await context.close();
}

// ---------- Case pages ----------
const slugs = ['lesnaya-12', 'pulse', 'par', 'orbita', 'nit', 'smena'];
for (const [i, slug] of slugs.entries()) {
  const { context, page } = await newPage(1440, 900);
  await page.goto(`${base}/cases/${slug}.html`, { waitUntil: 'networkidle' });
  await settle(page);
  if (i === 0) await saveShot(page, 'case-desktop.png', false);
  await scrollThrough(page);
  await settle(page);
  const audit = await auditPage(page, `case ${slug} 1440`);
  if (i === 0) await saveShot(page, 'case-desktop-full.png', true);
  console.log(`CASE ${slug}`, JSON.stringify({ overflowX: audit.overflowX, scrollHeight: audit.scrollHeight, h1: audit.h1 }));
  await context.close();

  const mobile = await newPage(390, 844, { deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await mobile.page.goto(`${base}/cases/${slug}.html`, { waitUntil: 'networkidle' });
  await settle(mobile.page, true);
  if (i === 0) await saveShot(mobile.page, 'case-mobile.png', false);
  await scrollThrough(mobile.page);
  await settle(mobile.page);
  const mAudit = await auditPage(mobile.page, `case ${slug} 390`);
  console.log(`CASE ${slug} MOBILE`, JSON.stringify({ overflowX: mAudit.overflowX, scrollWidth: mAudit.scrollWidth, scrollHeight: mAudit.scrollHeight }));
  if (i === 0) await saveShot(mobile.page, 'case-mobile-full.png', true);
  await mobile.context.close();
}

// ---------- 3D fallback when WebGL is unavailable ----------
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ru-RU' });
  const page = await context.newPage();
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function patched(type, ...args) {
      if (typeof type === 'string' && /webgl/i.test(type)) return null;
      return original.call(this, type, ...args);
    };
  });
  await page.goto(`${base}/index.html`, { waitUntil: 'load' });
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    const section = document.querySelector('#three-d');
    window.scrollTo({ top: section.getBoundingClientRect().top + window.scrollY - 82, left: 0, behavior: 'instant' });
  });
  await page.waitForTimeout(1800);
  const fallback = await page.evaluate(() => {
    const card = document.querySelector('#threeViewer');
    const note = document.querySelector('#viewerNote');
    const img = document.querySelector('#viewerFallback');
    return {
      cardClass: card.className,
      noteHidden: note.hidden,
      noteText: note.textContent,
      imgLoaded: img.complete && img.naturalWidth > 0,
      imgSrc: img.getAttribute('src'),
      loadingHidden: document.querySelector('#viewerLoading').hidden,
      controlsDisabled: Array.from(document.querySelectorAll('.palette-btn, [data-action]')).every((el) => el.disabled),
    };
  });
  await page.locator('[data-model-tab="layers"]').click();
  await page.waitForTimeout(250);
  const fallbackSwitch = await page.evaluate(() => ({
    src: document.querySelector('#viewerFallback').getAttribute('src'),
    name: document.querySelector('#modelName').textContent,
    download: document.querySelector('#modelDownload').getAttribute('href'),
  }));
  if (!fallback.cardClass.includes('is-fallback')) logIssue('three-d fallback', `fallback class missing: ${fallback.cardClass}`);
  if (fallback.noteHidden || !fallback.noteText.includes('WebGL')) logIssue('three-d fallback', 'fallback note missing');
  if (!fallback.imgLoaded || !fallback.loadingHidden) logIssue('three-d fallback', 'poster not shown or loader still visible');
  if (!fallback.controlsDisabled) logIssue('three-d fallback', 'controls not disabled in fallback');
  if (!fallbackSwitch.src.includes('layers-poster.webp') || !fallbackSwitch.download.includes('layers.glb')) {
    logIssue('three-d fallback', `tabs do not switch fallback poster: ${JSON.stringify(fallbackSwitch)}`);
  }
  await saveShot(page, 'three-fallback.png', false);
  console.log('3D FALLBACK', JSON.stringify({ class: fallback.cardClass, img: fallback.imgLoaded, switchedTo: fallbackSwitch.name }));
  await context.close();
}

// ---------- Privacy page + internal file links ----------
{
  const { context, page } = await newPage(1280, 900);
  await page.goto(`${base}/privacy.html`, { waitUntil: 'networkidle' });
  await settle(page);
  const audit = await auditPage(page, 'privacy 1280');
  console.log('PRIVACY', JSON.stringify({ overflowX: audit.overflowX, title: audit.title }));
  await context.close();
}

await browser.close();
server.kill();

// ---------- Static local link / hash check ----------
{
  const pageFiles = [
    'index.html',
    'privacy.html',
    ...slugs.map((slug) => `cases/${slug}.html`),
  ];
  const fileCache = new Map();
  for (const pageFile of pageFiles) {
    const html = await fs.readFile(path.join(root, pageFile), 'utf8');
    const refs = Array.from(html.matchAll(/(?:href|src)="([^"]+)"/g), (match) => match[1]);
    for (const ref of refs) {
      if (/^(https?:|mailto:|tel:|data:|javascript:)/i.test(ref)) continue;
      const [refPath, hash] = ref.split('#');
      const target = refPath
        ? path.resolve(root, path.dirname(pageFile), refPath.split('?')[0])
        : path.resolve(root, pageFile);
      try {
        await fs.access(target);
      } catch (error) {
        logIssue(pageFile, `local link target missing: ${ref}`);
        continue;
      }
      if (hash) {
        if (!fileCache.has(target)) fileCache.set(target, await fs.readFile(target, 'utf8'));
        const targetHtml = fileCache.get(target);
        const idPattern = new RegExp(`id=["']${hash.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']`);
        if (!idPattern.test(targetHtml)) logIssue(pageFile, `anchor target missing: ${ref}`);
      }
    }
  }
  console.log(`Checked local links and anchors across ${pageFiles.length} pages.`);
}

await fs.writeFile(path.join(shotsDir, 'issues.json'), JSON.stringify(issues, null, 2), 'utf8');
if (issues.length) {
  console.log('\nISSUES FOUND:');
  for (const issue of issues) console.log(`- ${issue}`);
  process.exitCode = 1;
} else {
  console.log('\nNO AUTOMATED ISSUES FOUND');
}
