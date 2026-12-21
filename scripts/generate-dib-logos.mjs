// Генератор логотип-эксплорейшна «dib»: строит 18 SVG-концептов,
// интерактивную галерею и обзорные листы для презентации.
import fs from 'node:fs/promises';
import path from 'node:path';
import opentype from 'opentype.js';
import wawoff2 from 'wawoff2';
import sharp from 'sharp';
import { chromium } from 'playwright-core';

const root = process.cwd();
const outDir = path.join(root, 'brand', 'dib-logos');
const svgDir = path.join(outDir, 'svg');
const tmpDir = path.join(root, '.impeccable', 'logos');
await fs.mkdir(svgDir, { recursive: true });
await fs.mkdir(tmpDir, { recursive: true });

const INK = '#0B1220';
const LIME = '#D8FF3E';
const BLUE = '#1F4BFF';
const BLUE_ON_DARK = '#4B78FF';
const PAPER = '#E8EFF9';
const WHITE = '#FFFFFF';

// ---------- Шрифты и контуры ----------
async function loadWoff2(relPath) {
  const compressed = await fs.readFile(path.join(root, relPath));
  const buffer = Buffer.from(await wawoff2.decompress(compressed));
  return opentype.parse(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength));
}
const unbounded = await loadWoff2('node_modules/@fontsource-variable/unbounded/files/unbounded-latin-wght-normal.woff2');
const onest = await loadWoff2('node_modules/@fontsource-variable/onest/files/onest-latin-wght-normal.woff2');
const georgia = await fs.readFile('C:/Windows/Fonts/georgiaz.ttf').then((b) =>
  opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)),
);

function splitContours(commands) {
  const contours = [];
  let current = null;
  for (const command of commands) {
    if (command.type === 'M') {
      current = [];
      contours.push(current);
    }
    current.push(command);
  }
  return contours.filter((item) => item.length);
}
function pathDataFromContours(contours) {
  const p = new opentype.Path();
  p.commands = contours.flat();
  return p.toPathData(2);
}
function contoursBBox(contours) {
  const xs = [];
  const ys = [];
  for (const c of contours.flat()) {
    for (const key of ['x', 'x1', 'x2']) if (c[key] !== undefined) xs.push(c[key]);
    for (const key of ['y', 'y1', 'y2']) if (c[key] !== undefined) ys.push(c[key]);
  }
  return { x1: Math.min(...xs), y1: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys) };
}
function bboxSize(bb) {
  return { w: bb.x2 - bb.x1, h: bb.y2 - bb.y1 };
}
function fitBox(bb, x, y, w, h) {
  const srcW = bb.x2 - bb.x1;
  const srcH = bb.y2 - bb.y1;
  const sx = w / srcW;
  const sy = h / srcH;
  const tx = x - bb.x1 * sx;
  const ty = y - bb.y1 * sy;
  return {
    attr: `translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${sx.toFixed(4)} ${sy.toFixed(4)})`,
    point: (px, py) => [x + (px - bb.x1) * sx, y + (py - bb.y1) * sy],
  };
}
function fitHeight(bb, h, cx, cy) {
  const { w: sw, h: sh } = bboxSize(bb);
  const w = (h * sw) / sh;
  const x = cx - w / 2;
  const y = cy - h / 2;
  return { x, y, w, h, ...fitBox(bb, x, y, w, h) };
}

function staticWord(font, text, weight) {
  if (font.variation) font.variation.set({ wght: weight });
  const pathObj = font.getPath(text, 0, 0, 100, { kerning: true });
  const contours = splitContours(pathObj.commands);
  const raw = pathObj.getBoundingBox();
  const bb = { x1: raw.x1, y1: raw.y1, x2: raw.x2, y2: raw.y2 };
  return { bb, contours, d: pathDataFromContours(contours), path: pathObj };
}
const wordCache = new Map();
function dib(weight = 800) {
  if (wordCache.has(weight)) return wordCache.get(weight);
  const word = staticWord(unbounded, 'dib', weight);
  if (word.contours.length !== 8) throw new Error(`Неожиданное число контуров dib: ${word.contours.length}`);
  const dotBB = contoursBBox([word.contours[4]]);
  const result = {
    ...word,
    icx: (dotBB.x1 + dotBB.x2) / 2,
    icy: (dotBB.y1 + dotBB.y2) / 2,
  };
  wordCache.set(weight, result);
  return result;
}
const IDX = { d: [0, 1, 2], iStem: [3], iDot: [4], i: [3, 4], b: [5, 6, 7] };
const noDot = [0, 1, 2, 3, 5, 6, 7];
const pathOf = (word, idxs) => pathDataFromContours(idxs.map((i) => word.contours[i]));
const pathNoDot = (word) => pathOf(word, noDot);
const dot = (word, r, fill) =>
  `<circle cx="${word.icx.toFixed(2)}" cy="${word.icy.toFixed(2)}" r="${r}" fill="${fill}"/>`;

const round = (n) => Number(n.toFixed(2));

// ---------- 18 концептов ----------
const variants = [];
const add = (item) => variants.push(item);

// 01. Плитка — базовый характер: лаймовая капсула и плотный Unbounded.
{
  const word = dib(800);
  const box = fitHeight(word.bb, 108, 240, 130);
  add({
    id: '01', slug: '01-pill', name: 'Плитка', category: 'type', tag: 'Наборный',
    stage: PAPER,
    desc: 'Лаймовая капсула и плотный набор. Исходный характер знака в чистом виде.',
    use: 'Шапка сайта, соцсети, подпись в презентациях',
    body: `<rect x="56" y="38" width="368" height="184" rx="92" fill="${LIME}"/>
<g transform="${box.attr}"><path d="${word.d}" fill="${INK}"/></g>`,
  });
}

// 02. Чистый — строчный знак с электрической точкой.
{
  const word = dib(900);
  const box = fitHeight(word.bb, 140, 240, 130);
  add({
    id: '02', slug: '02-wordmark', name: 'Чистый', category: 'type', tag: 'Наборный',
    stage: WHITE,
    desc: 'Строчный знак без подложки. Синяя точка над i — единственный цветовой акцент.',
    use: 'Основной логотип на светлом фоне, документы, печать',
    body: `<g transform="${box.attr}"><path d="${pathNoDot(word)}" fill="${INK}"/>${dot(word, 13.5, BLUE)}</g>`,
  });
}

// 03. dib. — знак с точкой-квадратом.
{
  const word = dib(800);
  const H = 118;
  const wordW = (H * bboxSize(word.bb).w) / bboxSize(word.bb).h;
  const gap = 20;
  const sq = 37;
  const total = wordW + gap + sq;
  const startX = (480 - total) / 2;
  const topY = 130 - H / 2;
  const bottomY = topY + H;
  const box = fitBox(word.bb, startX, topY, wordW, H);
  add({
    id: '03', slug: '03-dot', name: 'dib.', category: 'type', tag: 'Наборный',
    stage: PAPER,
    desc: 'Строгий строчный знак с синей точкой-квадратом. Editorial-интонация и лёгкая подпись.',
    use: 'Редакционные проекты, блог, заключительный кадр презентации',
    body: `<g transform="${box.attr}"><path d="${word.d}" fill="${INK}"/></g>
<rect x="${round(startX + wordW + gap)}" y="${round(bottomY - sq)}" width="${sq}" height="${sq}" rx="9" fill="${BLUE}"/>`,
  });
}

// 04. Контраст — заливка + контур на тёмной плашке.
{
  const word = dib(800);
  const box = fitHeight(word.bb, 126, 240, 130);
  add({
    id: '04', slug: '04-split', name: 'Контраст', category: 'type', tag: 'Наборный',
    stage: PAPER,
    desc: '«di» — плотная заливка, «b» — контур, точка — электрический синий. Технологично и смело.',
    use: 'Тёмные баннеры, digital-кампании, обложки соцсетей',
    body: `<rect x="32" y="20" width="416" height="220" rx="34" fill="${INK}"/>
<g transform="${box.attr}">
  <path d="${pathOf(word, IDX.d)}" fill="${LIME}"/>
  <path d="${pathOf(word, IDX.iStem)}" fill="${LIME}"/>
  <circle cx="${word.icx.toFixed(2)}" cy="${word.icy.toFixed(2)}" r="13.5" fill="${BLUE_ON_DARK}"/>
  <path d="${pathOf(word, IDX.b)}" fill="none" stroke="${LIME}" stroke-width="4" stroke-linejoin="round"/>
</g>`,
  });
}

// 05. Импульс — наклон, синяя плашка и лаймовый штрих.
{
  const word = dib(800);
  const H = 126;
  const wordW = (H * bboxSize(word.bb).w) / bboxSize(word.bb).h;
  const box = fitBox(word.bb, 0, 0, wordW, H);
  add({
    id: '05', slug: '05-slant', name: 'Импульс', category: 'type', tag: 'Наборный',
    stage: PAPER,
    desc: 'Скоростной наклон, белый набор и лаймовый штрих на электрическом синем.',
    use: 'Промо-кампании, сторис, обложки видео и подкастов',
    body: `<rect x="28" y="18" width="424" height="224" rx="34" fill="${BLUE}"/>
<g transform="translate(110 52) skewX(-11)">
  <g transform="${box.attr}"><path d="${pathNoDot(word)}" fill="${WHITE}"/>${dot(word, 13.4, LIME)}</g>
  <rect x="18" y="148" width="${round(wordW)}" height="17" rx="8.5" fill="${LIME}"/>
</g>`,
  });
}

// 06. Редакционный — контрастный серифный курсив.
{
  const word = staticWord(georgia, 'dib', 700);
  const H = 134;
  const wordW = (H * bboxSize(word.bb).w) / bboxSize(word.bb).h;
  const r = 15;
  const gap = 18;
  const total = wordW + gap + r * 2;
  const startX = (480 - total) / 2;
  const topY = 130 - H / 2;
  const box = fitBox(word.bb, startX, topY, wordW, H);
  add({
    id: '06', slug: '06-editorial', name: 'Редакционный', category: 'type', tag: 'Наборный',
    stage: '#F3EEE6',
    desc: 'Контрастный серифный курсив с синей точкой. Премиальный, издательский характер.',
    use: 'Лонгриды, культурные проекты, бутиковые коллаборации',
    body: `<g transform="${box.attr}"><path d="${word.d}" fill="${INK}"/></g>
<circle cx="${round(startX + wordW + gap + r)}" cy="${round(topY + H - r)}" r="${r}" fill="${BLUE}"/>`,
  });
}

// 07. Монолиния — округлые штрихи, кольца d и b и синяя точка.
{
  add({
    id: '07', slug: '07-monoline', name: 'Монолиния', category: 'geometry', tag: 'Геометрия',
    stage: PAPER,
    desc: 'Мягкая монолиния: кольца d и b держат центральную i с синей точкой. Дружелюбный tech-знак.',
    use: 'Продуктовый интерфейс, приложения, дружелюбные digital-бренды',
    body: `<g fill="none" stroke="${INK}" stroke-width="24" stroke-linecap="round" stroke-linejoin="round">
  <circle cx="158" cy="153" r="40"/>
  <line x1="198" y1="78" x2="198" y2="193"/>
  <line x1="240" y1="113" x2="240" y2="193"/>
  <line x1="282" y1="78" x2="282" y2="193"/>
  <circle cx="322" cy="153" r="40"/>
</g>
<circle cx="240" cy="82" r="15" fill="${BLUE}"/>`,
  });
}

// 08. Баухаус — плотные кольца и пилюли на лайме.
{
  add({
    id: '08', slug: '08-bauhaus', name: 'Баухаус', category: 'geometry', tag: 'Геометрия',
    stage: PAPER,
    desc: 'Плотные кольца и прямоугольные стойки на лаймовой плашке. Геометрия, выросшая из знака «d».',
    use: 'Иконка приложения, стикеры, мерч, крупная наружка',
    body: `<rect x="34" y="20" width="412" height="220" rx="36" fill="${LIME}"/>
<g transform="translate(0 -6)">
  <circle cx="158" cy="153" r="42" fill="none" stroke="${INK}" stroke-width="24"/>
  <rect x="186" y="66" width="24" height="144" rx="12" fill="${INK}"/>
  <rect x="228" y="103" width="24" height="107" rx="12" fill="${INK}"/>
  <rect x="270" y="66" width="24" height="144" rx="12" fill="${INK}"/>
  <circle cx="322" cy="153" r="42" fill="none" stroke="${INK}" stroke-width="24"/>
  <circle cx="240" cy="84" r="15" fill="${BLUE}"/>
</g>`,
  });
}

// 09. Пиксель — сетка 5×7.
{
  const mapD = ['....#', '....#', '.####', '#...#', '#...#', '#...#', '.####'];
  const mapI = ['.#.', '...', '.#.', '.#.', '.#.', '.#.', '.#.'];
  const mapB = ['#....', '#....', '####.', '#...#', '#...#', '#...#', '####.'];
  // Собираем строки матрицы: d + пустая колонка + i + пустая колонка + b.
  const grid = mapD.map((row, y) => row + '.' + mapI[y] + '.' + mapB[y]);
  const P = 19;
  const G = 3;
  const totalW = 15 * P + 14 * G;
  const totalH = 7 * P + 6 * G;
  const ox = (480 - totalW) / 2;
  const oy = (260 - totalH) / 2;
  let pixels = '';
  for (let y = 0; y < grid.length; y += 1) {
    for (let x = 0; x < grid[y].length; x += 1) {
      if (grid[y][x] !== '#') continue;
      const isDot = x === 6 && y === 0;
      pixels += `<rect x="${round(ox + x * (P + G))}" y="${round(oy + y * (P + G))}" width="${P}" height="${P}" rx="2.4" fill="${isDot ? BLUE_ON_DARK : LIME}"/>`;
    }
  }
  add({
    id: '09', slug: '09-pixel', name: 'Пиксель', category: 'geometry', tag: 'Геометрия',
    stage: PAPER,
    desc: 'Пиксельная сетка 5×7: цифровой характер, который выдерживает уменьшение до иконки.',
    use: 'Геймдев, киберспорт, цифровые продукты, аватарки',
    body: `<rect x="28" y="20" width="424" height="220" rx="34" fill="${INK}"/>
${pixels}`,
  });
}

// 10. Трафарет — наборные формы с разрезами.
{
  const word = dib(800);
  const box = fitHeight(word.bb, 132, 240, 130);
  add({
    id: '10', slug: '10-stencil', name: 'Трафарет', category: 'geometry', tag: 'Геометрия',
    stage: PAPER,
    desc: 'Трафаретные разрезы в плотных литерах и синяя точка. Уличная энергия и характер.',
    use: 'Музыка, фестивали, спорт, промо-мерч',
    body: `<defs>
  <mask id="stencil-cut" maskUnits="userSpaceOnUse" x="0" y="0" width="480" height="260">
    <g transform="${box.attr}"><path d="${pathNoDot(word)}" fill="#FFFFFF"/></g>
    <g stroke="#000000" stroke-width="5.5" stroke-linecap="round">
      <line x1="170" y1="50" x2="183" y2="214"/>
      <line x1="316" y1="50" x2="329" y2="214"/>
    </g>
  </mask>
</defs>
<g mask="url(#stencil-cut)"><g transform="${box.attr}"><path d="${pathNoDot(word)}" fill="${INK}"/></g></g>
<g transform="${box.attr}">${dot(word, 13.2, BLUE)}</g>`,
  });
}

// 11. Курсор — указатель вместо точки над i.
{
  const word = dib(900);
  const box = fitHeight(word.bb, 132, 240, 132);
  const [dx, dy] = box.point(word.icx, word.icy);
  const s = 46 / 22;
  const arrow = 'M3 2 L3 21.2 L8.6 16.4 L12.4 24 L16.2 22.2 L12.5 14.8 L20 14.8 Z';
  const left = dx - 35.5 / 2;
  const top = dy - 28;
  add({
    id: '11', slug: '11-cursor', name: 'Курсор', category: 'idea', tag: 'Идея',
    stage: PAPER,
    desc: 'Курсор вместо точки над i. Прямое попадание в digital, интерфейсы и разработку.',
    use: 'Веб-студия, продуктовый дизайн, digital-агентство',
    body: `<g transform="${box.attr}"><path d="${pathNoDot(word)}" fill="${INK}"/></g>
<path d="${arrow}" transform="translate(${round(left - 3 * s)} ${round(top - 2 * s)}) scale(${round(s)})" fill="${BLUE}"/>`,
  });
}

// 12. Вектор — стрелка роста вместо точки.
{
  const word = dib(900);
  const box = fitHeight(word.bb, 134, 240, 132);
  const { icx, icy } = word;
  add({
    id: '12', slug: '12-vector', name: 'Вектор', category: 'idea', tag: 'Идея',
    stage: PAPER,
    desc: 'Синяя стрелка вверх-вправо вместо точки над i: рост, трафик, конверсия.',
    use: 'Performance-маркетинг, growth-команды, SEO и аналитика',
    body: `<g transform="${box.attr}">
  <path d="${pathNoDot(word)}" fill="${INK}"/>
  <g fill="none" stroke="${BLUE}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round">
    <path d="M${round(icx - 12)} ${round(icy + 12)} L${round(icx + 14)} ${round(icy - 14)}"/>
    <path d="M${round(icx - 1)} ${round(icy - 14)} H${round(icx + 14)} V${round(icy + 1)}"/>
  </g>
</g>`,
  });
}

// 13. Код — <dib/>.
{
  const word = dib(900);
  const H = 94;
  const wordW = (H * bboxSize(word.bb).w) / bboxSize(word.bb).h;
  const bracketW = 34;
  const slashW = 26;
  const gap = 13;
  const total = bracketW * 2 + slashW + wordW + gap * 4;
  const startX = (480 - total) / 2;
  const midY = 130;
  const wordX = startX + bracketW + gap + 4;
  const wordBox = fitBox(word.bb, wordX, midY - H / 2, wordW, H);
  const slashX = wordX + wordW + gap;
  const rightX = slashX + slashW + gap;
  add({
    id: '13', slug: '13-code', name: 'Код', category: 'idea', tag: 'Идея',
    stage: PAPER,
    desc: 'Конструкция <dib/>: угловые скобки, слэш и синий слэш-акцент. Разработка как часть ДНК.',
    use: 'Dev-инструменты, API, технологические продукты и студии',
    body: `<rect x="28" y="20" width="424" height="220" rx="34" fill="${INK}"/>
<g fill="none" stroke-linecap="round" stroke-linejoin="round">
  <path d="M${round(startX + bracketW)} ${midY - 58} L${round(startX)} ${midY} L${round(startX + bracketW)} ${midY + 58}" stroke="${LIME}" stroke-width="13"/>
  <path d="M${round(rightX)} ${midY - 58} L${round(rightX + bracketW)} ${midY} L${round(rightX)} ${midY + 58}" stroke="${LIME}" stroke-width="13"/>
  <path d="M${round(slashX + 3)} ${midY - 54} L${round(slashX + slashW - 3)} ${midY + 54}" stroke="${BLUE_ON_DARK}" stroke-width="11"/>
</g>
<g transform="${wordBox.attr}"><path d="${pathNoDot(word)}" fill="${WHITE}"/>${dot(word, 13.3, LIME)}</g>`,
  });
}

// 14. Окно — знак внутри окна браузера.
{
  const word = dib(900);
  const H = 86;
  const wordW = (H * bboxSize(word.bb).w) / bboxSize(word.bb).h;
  const box = fitBox(word.bb, 240 - wordW / 2, 148 - H / 2, wordW, H);
  const urlWord = staticWord(onest, 'dib.ru', 700);
  const urlH = 8.5;
  const urlW = (urlH * bboxSize(urlWord.bb).w) / bboxSize(urlWord.bb).h;
  const urlBox = fitBox(urlWord.bb, 256 - urlW / 2, 60 - urlH / 2, urlW, urlH);
  add({
    id: '14', slug: '14-browser', name: 'Окно', category: 'idea', tag: 'Идея',
    stage: PAPER,
    desc: 'Окно браузера с «dib» внутри. Сайт как продукт: тёплый, понятный знак веб-студии.',
    use: 'Сайты и лендинги, веб-студии, тарифы и презентации',
    body: `<rect x="64" y="40" width="352" height="180" rx="22" fill="${WHITE}" stroke="${INK}" stroke-width="4.5"/>
<line x1="66" y1="80" x2="414" y2="80" stroke="${INK}" stroke-width="3.5"/>
<circle cx="93" cy="60" r="6" fill="${BLUE}"/>
<circle cx="114" cy="60" r="6" fill="${LIME}" stroke="${INK}" stroke-width="1.6"/>
<circle cx="135" cy="60" r="6" fill="${INK}"/>
<rect x="168" y="50" width="176" height="20" rx="10" fill="${PAPER}"/>
<g transform="${urlBox.attr}"><path d="${urlWord.d}" fill="#4C5A70"/></g>
<g transform="${box.attr}"><path d="${pathNoDot(word)}" fill="${INK}"/>${dot(word, 13.5, BLUE)}</g>`,
  });
}

// 15. Орбита — кольцо и планета вокруг i.
{
  const word = dib(800);
  const box = fitHeight(word.bb, 124, 240, 134);
  const [dx, dy] = box.point(word.icx, word.icy);
  add({
    id: '15', slug: '15-orbit', name: 'Орбита', category: 'idea', tag: 'Идея',
    stage: PAPER,
    desc: 'Орбита вокруг точки i: технологии, продукт и движение. Перекликается с 3D-моделью «Орбита».',
    use: 'Tech-продукты, AI, платформы, иммерсивные проекты',
    body: `<rect x="30" y="20" width="420" height="220" rx="34" fill="${INK}"/>
<g transform="${box.attr}"><path d="${pathNoDot(word)}" fill="${WHITE}"/>${dot(word, 13, LIME)}</g>
<g transform="rotate(-28 ${round(dx)} ${round(dy)})">
  <ellipse cx="${round(dx)}" cy="${round(dy)}" rx="43" ry="15" fill="none" stroke="${LIME}" stroke-width="4"/>
  <circle cx="${round(dx + 40)}" cy="${round(dy)}" r="6" fill="${BLUE_ON_DARK}"/>
</g>`,
  });
}

// 16. Печать — круглая эмблема с подписью.
{
  const word = dib(900);
  const box = fitHeight(word.bb, 64, 240, 119);
  const captionFont = onest;
  captionFont.variation.set({ wght: 800 });
  const caption = captionFont.getPath('DIGITAL AGENCY', 0, 0, 100, { kerning: true });
  const cb = caption.getBoundingBox();
  const capBB = { x1: cb.x1, y1: cb.y1, x2: cb.x2, y2: cb.y2 };
  const capAspect = bboxSize(capBB).w / bboxSize(capBB).h;
  const capH = 10.5;
  const capW = capH * capAspect;
  const capBox = fitBox(capBB, 240 - capW / 2, 172, capW, capH);
  add({
    id: '16', slug: '16-stamp', name: 'Печать', category: 'idea', tag: 'Идея',
    stage: PAPER,
    desc: 'Круглая печать с подписью DIGITAL AGENCY. Готовый стикер, аватар и элемент мерча.',
    use: 'Стикеры, мерч, соцсети, подписи и промо-наборы',
    body: `<circle cx="240" cy="130" r="106" fill="${INK}"/>
<circle cx="240" cy="130" r="94" fill="none" stroke="${LIME}" stroke-width="2.2" stroke-dasharray="2 7" opacity=".65"/>
<path d="M240 55 L243.2 61.8 L250 65 L243.2 68.2 L240 75 L236.8 68.2 L230 65 L236.8 61.8 Z" fill="${BLUE_ON_DARK}"/>
<g transform="${box.attr}"><path d="${pathNoDot(word)}" fill="${LIME}"/>${dot(word, 13.8, BLUE_ON_DARK)}</g>
<g transform="${capBox.attr}"><path d="${pathDataFromContours(splitContours(caption.commands))}" fill="${LIME}"/></g>`,
  });
}

// 17. Иконка приложения — тёмный квадрат с лаймовой капсулой.
{
  const word = dib(800);
  const H = 52;
  const wordW = (H * bboxSize(word.bb).w) / bboxSize(word.bb).h;
  const box = fitBox(word.bb, 240 - wordW / 2, 130 - H / 2, wordW, H);
  add({
    id: '17', slug: '17-app-icon', name: 'Иконка', category: 'format', tag: 'Формат',
    stage: PAPER,
    desc: 'Тёмный скруглённый квадрат с лаймовой капсулой. Готовая иконка приложения, соцсетей и favicon.',
    use: 'App Store, favicon, аватары, иконки соцсетей',
    body: `<rect x="122" y="12" width="236" height="236" rx="56" fill="${INK}"/>
<rect x="146" y="88" width="188" height="84" rx="42" fill="${LIME}"/>
<g transform="${box.attr}"><path d="${word.d}" fill="${INK}"/></g>`,
  });
}

// 18. Вертикаль — стопка d / i / b.
{
  const word = dib(900);
  const H = 56;
  const rowGap = 10;
  const order = [
    { key: 'd', color: INK },
    { key: 'i', color: BLUE },
    { key: 'b', color: INK },
  ];
  const totalH = H * 3 + rowGap * 2;
  let cursorY = (260 - totalH) / 2;
  let letters = '';
  for (const item of order) {
    const bb = contoursBBox(IDX[item.key].map((i) => word.contours[i]));
    const w = (H * bboxSize(bb).w) / bboxSize(bb).h;
    const box = fitBox(bb, 240 - w / 2, cursorY, w, H);
    letters += `<g transform="${box.attr}"><path d="${pathOf(word, IDX[item.key])}" fill="${item.color}"/></g>`;
    cursorY += H + rowGap;
  }
  add({
    id: '18', slug: '18-vertical', name: 'Вертикаль', category: 'format', tag: 'Формат',
    stage: PAPER,
    desc: 'Вертикальная стопка d–i–b на лаймовой плашке. Узкий формат для стикеров, вывесок и соцсетей.',
    use: 'Вертикальные баннеры, стикеры, вывески, обложки Reels',
    body: `<rect x="162" y="18" width="156" height="224" rx="38" fill="${LIME}"/>
${letters}`,
  });
}

// ---------- SVG-файлы ----------
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const inlineSvg = (item) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 260" role="img" aria-label="dib — ${esc(item.name)}"><title>dib — ${esc(item.name)}</title>${item.body}</svg>`;
for (const item of variants) {
  const file = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="480" height="260" viewBox="0 0 480 260" role="img" aria-label="dib — ${esc(item.name)}">\n<title>dib — ${esc(item.name)}</title>\n${item.body}\n</svg>\n`;
  await fs.writeFile(path.join(svgDir, `${item.slug}.svg`), file, 'utf8');
}

// ---------- HTML: интерактивная галерея ----------
const LATIN_RANGE = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
const CYRILLIC_RANGE = 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116';
const fontFaces = `
@font-face{font-family:"Unbounded";src:url("../../assets/fonts/unbounded-cyrillic.woff2") format("woff2");font-weight:200 900;font-display:swap;unicode-range:${CYRILLIC_RANGE}}
@font-face{font-family:"Unbounded";src:url("../../assets/fonts/unbounded-latin.woff2") format("woff2");font-weight:200 900;font-display:swap;unicode-range:${LATIN_RANGE}}
@font-face{font-family:"Onest";src:url("../../assets/fonts/onest-cyrillic.woff2") format("woff2");font-weight:100 900;font-display:swap;unicode-range:${CYRILLIC_RANGE}}
@font-face{font-family:"Onest";src:url("../../assets/fonts/onest-latin.woff2") format("woff2");font-weight:100 900;font-display:swap;unicode-range:${LATIN_RANGE}}`;
const commonCss = `
${fontFaces}
*{box-sizing:border-box}
body{margin:0;background:${PAPER};color:${INK};font-family:"Onest",system-ui,sans-serif;-webkit-font-smoothing:antialiased}
a{color:inherit}
.display{font-family:"Unbounded","Onest",sans-serif}
.lime{background:${LIME};border-radius:.38em;padding:.08em .26em .14em;display:inline-block}
`;

const galleryHtml = `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="18 векторных концептов логотипа dib агентства diboard: наборные, геометрические, символьные и форматы для иконок.">
<title>dib — 18 вариантов логотипа</title>
<style>
${commonCss}
.wrap{max-width:1500px;margin:0 auto;padding:0 40px}
.hero{padding:46px 0 30px}
.topline{display:flex;justify-content:space-between;align-items:center;gap:16px;font-size:13px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:#4C5A70}
.brandline{display:flex;align-items:center;gap:12px;color:${INK};text-transform:none;letter-spacing:-.01em}
.brandline .mark{width:38px;height:38px;border-radius:11px;background:${INK};display:grid;place-items:center}
.brandline .mark i{width:24px;height:24px;border-radius:7px;background:${LIME};display:grid;place-items:center;font-style:normal;font-family:"Unbounded";font-weight:800;font-size:14px;line-height:1}
.hero h1{font-family:"Unbounded";font-weight:600;font-size:clamp(38px,5.4vw,76px);line-height:1.02;letter-spacing:-.045em;margin:40px 0 22px;max-width:1080px}
.hero h1 span{color:${BLUE}}
.hero-bottom{display:flex;justify-content:space-between;align-items:flex-end;gap:32px;flex-wrap:wrap}
.hero p.lead{max-width:600px;margin:0;font-size:18px;line-height:1.58;color:#3F4D63}
.palette{display:flex;gap:8px;align-items:center;font-size:12px;font-weight:600;color:#4C5A70;letter-spacing:.02em}
.palette i{display:block;width:26px;height:26px;border-radius:50%;border:1px solid rgba(11,18,32,.16)}
.toolbar{position:sticky;top:12px;z-index:10;background:rgba(244,248,253,.94);backdrop-filter:blur(10px);border:1px solid #C6D2E4;border-radius:20px;margin-top:34px;box-shadow:0 14px 30px -28px rgba(11,18,32,.5)}
.toolbar-inner{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:10px 14px;flex-wrap:wrap}
.filters{display:flex;gap:8px;flex-wrap:wrap}
.filter{appearance:none;border:1px solid #BAC8DD;background:transparent;color:${INK};font:600 13.5px "Onest",sans-serif;padding:9px 16px;border-radius:999px;cursor:pointer;transition:background .16s ease,color .16s ease,border-color .16s ease,transform .12s cubic-bezier(.23,1,.32,1)}
.filter:hover{border-color:${INK}}
.filter[aria-pressed="true"]{background:${INK};border-color:${INK};color:${WHITE}}
.filter:active{transform:scale(.97)}
.filter:focus-visible,.dl:focus-visible{outline:2px solid ${BLUE};outline-offset:3px}
.count{font-size:13px;color:#4C5A70;font-weight:500}
.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px;padding:28px 0 56px}
.card{display:flex;flex-direction:column;min-width:0;border:1px solid #C6D2E4;border-radius:26px;background:#F9FBFF;overflow:hidden;transition:transform .22s cubic-bezier(.23,1,.32,1),box-shadow .22s cubic-bezier(.23,1,.32,1)}
@media (hover:hover) and (pointer:fine){.card:hover{transform:translateY(-3px);box-shadow:0 22px 40px -30px rgba(11,18,32,.4)}}
.card[hidden]{display:none}
.stage{aspect-ratio:480/260;display:flex;align-items:center;justify-content:center;padding:4px 8px;border-bottom:1px solid #D5DFEE;background:var(--stage,#E8EFF9)}
.stage svg{width:100%;height:100%;display:block}
.meta{display:grid;grid-template-columns:auto 1fr auto;gap:14px;align-items:start;padding:18px 20px 20px;flex:1}
.num{font-family:"Unbounded";font-weight:600;font-size:13px;color:${BLUE};padding-top:4px;letter-spacing:.02em}
.meta h2{font-family:"Unbounded";font-weight:600;font-size:19px;letter-spacing:-.02em;line-height:1.2;margin:0 0 7px}
.meta p{margin:0;font-size:14px;line-height:1.5;color:#4C5A70}
.tag{display:inline-block;margin-top:10px;font-size:11.5px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:#4C5A70}
.dl{flex:none;display:inline-flex;align-items:center;gap:6px;text-decoration:none;font:600 12.5px "Onest",sans-serif;color:${INK};border:1px solid #C6D2E4;background:${WHITE};border-radius:999px;padding:8px 12px;transition:background .16s ease,color .16s ease,border-color .16s ease,transform .12s cubic-bezier(.23,1,.32,1)}
.dl:hover{background:${INK};color:${WHITE};border-color:${INK}}
.dl:active{transform:scale(.97)}
@media (prefers-reduced-motion: reduce){.card,.filter,.dl{transition:none}.card:hover{transform:none;box-shadow:none}}
.foot{border-top:1px solid #C6D2E4;padding:22px 0 42px;display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;font-size:13px;color:#4C5A70}
.foot a{text-decoration:none;border-bottom:1px solid #9FB0C8}
@media (max-width:1100px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}.wrap{padding:0 26px}}
@media (max-width:640px){.grid{grid-template-columns:1fr;gap:18px}.wrap{padding:0 16px}.hero{padding:26px 0 18px}.hero h1{margin-top:28px}.hero p.lead{font-size:16px}.toolbar{position:static;top:auto}.meta{padding:16px}.topline{font-size:11px;letter-spacing:.05em}}
</style>
</head>
<body>
<div class="wrap">
  <header class="hero">
    <div class="topline">
      <span class="brandline"><span class="mark"><i>d</i></span><span class="display" style="font-weight:600;font-size:19px;letter-spacing:-.02em">diboard</span></span>
      <span>Brand exploration · 2026</span>
    </div>
    <h1>Одна идея.<br><span>Восемнадцать характеров.</span></h1>
    <div class="hero-bottom">
      <p class="lead">Исследуем «dib» как самостоятельный знак: от строгой наборной формы и геометрии до пиктограмм, печати и иконок. Все варианты — вектор, готовый к правкам и масштабированию.</p>
      <div class="palette" aria-label="Палитра: чернила, лайм, электрический синий, холодная бумага">
        <i style="background:${INK}" title="Чернила #0B1220"></i>
        <i style="background:${LIME}" title="Лайм #D8FF3E"></i>
        <i style="background:${BLUE}" title="Электрический синий #1F4BFF"></i>
        <i style="background:${PAPER}" title="Бумага #E8EFF9"></i>
        <span>diboard palette</span>
      </div>
    </div>
  </header>
  <div class="toolbar">
    <div class="toolbar-inner">
      <div class="filters" role="group" aria-label="Фильтр вариантов">
        <button class="filter" type="button" data-filter="all" aria-pressed="true">Все · 18</button>
        <button class="filter" type="button" data-filter="type" aria-pressed="false">Наборные · 6</button>
        <button class="filter" type="button" data-filter="geometry" aria-pressed="false">Геометрия · 4</button>
        <button class="filter" type="button" data-filter="idea" aria-pressed="false">Идеи · 6</button>
        <button class="filter" type="button" data-filter="format" aria-pressed="false">Форматы · 2</button>
      </div>
      <span class="count" id="count" aria-live="polite">Показано 18 из 18</span>
    </div>
  </div>
  <main class="grid" id="grid">
${variants
  .map(
    (item) => `    <article class="card" data-category="${item.category}" data-id="${item.id}" style="--stage:${item.stage}">
      <div class="stage">${inlineSvg(item)}</div>
      <div class="meta">
        <span class="num">${item.id}</span>
        <div><h2>${esc(item.name)}</h2><p>${esc(item.desc)}</p><span class="tag">${esc(item.tag)}</span></div>
        <a class="dl" href="svg/${item.slug}.svg" download aria-label="Скачать SVG: ${esc(item.name)}">SVG ↓</a>
      </div>
    </article>`,
  )
  .join('\n')}
  </main>
  <footer class="foot">
    <span>Векторные исходники — в папке <a href="svg/">svg/</a>. Палитра: ${INK} · ${LIME} · ${BLUE}.</span>
    <span>diboard · 2026</span>
  </footer>
</div>
<script>
const buttons = Array.from(document.querySelectorAll('.filter'));
const cards = Array.from(document.querySelectorAll('.card'));
const count = document.getElementById('count');
let active = 'all';
function apply() {
  let shown = 0;
  for (const card of cards) {
    const visible = active === 'all' || card.dataset.category === active;
    card.hidden = !visible;
    if (visible) shown += 1;
  }
  for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.filter === active));
  count.textContent = 'Показано ' + shown + ' из ' + cards.length;
}
for (const button of buttons) button.addEventListener('click', () => { active = button.dataset.filter; apply(); });
apply();
</script>
</body>
</html>
`;
await fs.writeFile(path.join(outDir, 'index.html'), galleryHtml, 'utf8');

// ---------- Презентационные листы ----------
const sheetCss = `
${fontFaces}
*{box-sizing:border-box}
html,body{margin:0;padding:0;background:${PAPER};color:${INK};font-family:"Onest",system-ui,sans-serif;-webkit-font-smoothing:antialiased}
.sheet{width:1800px;padding:56px 64px 54px;background:${PAPER}}
.top{display:flex;justify-content:space-between;align-items:center;gap:20px;font-size:14px;font-weight:600;letter-spacing:.1em;text-transform:uppercase;color:#4C5A70;margin-bottom:32px}
.brand{display:flex;align-items:center;gap:12px;color:${INK};letter-spacing:-.02em;font-family:"Unbounded";font-weight:600;font-size:21px;text-transform:none}
.brand .mark{width:40px;height:40px;border-radius:11px;background:${INK};display:grid;place-items:center}
.brand .mark i{width:25px;height:25px;border-radius:7px;background:${LIME};display:grid;place-items:center;font-style:normal;font-family:"Unbounded";font-weight:800;font-size:15px;line-height:1}
.head{display:flex;justify-content:space-between;align-items:flex-end;gap:30px;margin-bottom:30px;border-bottom:1px solid #C6D2E4;padding-bottom:26px}
.head h2{font-family:"Unbounded";font-weight:600;font-size:50px;line-height:1.04;letter-spacing:-.045em;margin:0}
.head h2 span{color:${BLUE}}
.head p{max-width:420px;margin:0 0 4px;font-size:16px;line-height:1.5;color:#4C5A70;text-align:right}
.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:22px}
.card{border:1px solid #C6D2E4;border-radius:24px;background:#FAFCFF;overflow:hidden;display:flex;flex-direction:column}
.stage{height:282px;display:flex;align-items:center;justify-content:center;background:var(--stage,#E8EFF9);border-bottom:1px solid #D4DEED}
.stage svg{width:100%;height:100%;display:block}
.meta{display:grid;grid-template-columns:auto 1fr;column-gap:13px;padding:17px 20px 19px}
.num{font-family:"Unbounded";font-weight:600;font-size:14px;color:${BLUE};padding-top:4px}
.meta h3{font-family:"Unbounded";font-weight:600;font-size:21px;line-height:1.2;letter-spacing:-.02em;margin:0 0 6px}
.meta p{grid-column:2;margin:0;font-size:14.5px;line-height:1.46;color:#4C5A70}
.foot{display:flex;justify-content:space-between;gap:20px;margin-top:24px;padding-top:16px;border-top:1px solid #C6D2E4;font-size:13px;font-weight:500;color:#4C5A70}
.chips{display:flex;gap:8px}
.chip{display:inline-flex;align-items:center;gap:7px}
.chip i{width:13px;height:13px;border-radius:50%;display:inline-block;border:1px solid rgba(11,18,32,.15)}
`;

async function renderSheets() {
  const groups = [
    { file: 'sheet-01-typography', from: 0, to: 6, title: 'Наборные.', sub: 'Шесть характеров одной формы: от капсулы и чистой типографики до контраста и редакционного курсива.' },
    { file: 'sheet-02-geometry-ideas', from: 6, to: 12, title: 'Геометрия и идеи.', sub: 'Знаки, собранные из простых форм, и пиктограммы, в которых точка над i становится смыслом.' },
    { file: 'sheet-03-symbols-formats', from: 12, to: 18, title: 'Символы и форматы.', sub: 'Готовые сценарии: код, браузер, орбита, печать, иконка приложения и вертикальная стопка.' },
  ];
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
    args: ['--allow-file-access-from-files', '--force-color-profile=srgb', '--hide-scrollbars'],
  });
  const page = await browser.newPage({ viewport: { width: 1800, height: 1200 }, deviceScaleFactor: 1 });
  for (const group of groups) {
    const items = variants.slice(group.from, group.to);
    const html = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><style>${sheetCss}</style></head><body><section class="sheet">
<div class="top"><span class="brand"><span class="mark"><i>d</i></span>diboard</span><span>Логотип-эксплорейшн · dib · 2026</span></div>
<div class="head"><h2>${group.title.replace('.', '<span>.</span>')}</h2><p>${group.sub}</p></div>
<div class="grid">
${items.map((item) => `<article class="card" style="--stage:${item.stage}"><div class="stage">${inlineSvg(item)}</div><div class="meta"><span class="num">${item.id}</span><h3>${esc(item.name)}</h3><p>${esc(item.desc)}</p></div></article>`).join('\n')}
</div>
<div class="foot"><span>Варианты ${items[0].id}–${items[items.length - 1].id} из 18 · векторные SVG в папке svg/</span><span class="chips"><span class="chip"><i style="background:${INK}"></i>#0B1220</span><span class="chip"><i style="background:${LIME}"></i>#D8FF3E</span><span class="chip"><i style="background:${BLUE}"></i>#1F4BFF</span><span class="chip"><i style="background:${PAPER}"></i>#E8EFF9</span></span></div>
</section></body></html>`;
    const htmlPath = path.join(tmpDir, `${group.file}.html`);
    await fs.writeFile(htmlPath, html, 'utf8');
    await page.goto(`file:///${htmlPath.replace(/\\/g, '/')}`, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(200);
    const element = page.locator('.sheet');
    const pngPath = path.join(tmpDir, `${group.file}.png`);
    await element.screenshot({ path: pngPath });
    await sharp(pngPath).jpeg({ quality: 90, mozjpeg: true }).toFile(path.join(outDir, `${group.file}.jpg`));
    console.log('sheet', group.file, 'done');
  }

  // Обзорный лист 6 × 3.
  const overviewCss = `
${sheetCss}
.sheet{width:2400px;padding:56px 64px 58px}
.head{margin-bottom:30px;padding-bottom:22px}
.head h2{font-size:58px}
.head p{max-width:560px}
.grid{grid-template-columns:repeat(6,minmax(0,1fr));gap:18px}
.card{border-radius:20px}
.stage{height:196px}
.meta{padding:13px 15px 15px;grid-template-columns:auto 1fr;column-gap:9px}
.num{font-size:12px;padding-top:3px}
.meta h3{font-size:17px;margin:0}
.foot{margin-top:22px;font-size:14px}
`;
  const overviewHtml = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><style>${overviewCss}</style></head><body><section class="sheet">
<div class="top"><span class="brand"><span class="mark"><i>d</i></span>diboard</span><span>Логотип-эксплорейшн · dib · 2026</span></div>
<div class="head"><h2>18 вариантов <span>dib.</span></h2><p>От наборных форм и геометрии до пиктограмм, печати и готовых цифровых форматов. Выберите направление — и мы доведём его до финальной системы.</p></div>
<div class="grid">
${variants.map((item) => `<article class="card" style="--stage:${item.stage}"><div class="stage">${inlineSvg(item)}</div><div class="meta"><span class="num">${item.id}</span><h3>${esc(item.name)}</h3></div></article>`).join('\n')}
</div>
<div class="foot"><span>Все варианты — векторные SVG · палитра diboard</span><span class="chips"><span class="chip"><i style="background:${INK}"></i>Чернила</span><span class="chip"><i style="background:${LIME}"></i>Лайм</span><span class="chip"><i style="background:${BLUE}"></i>Электрик</span><span class="chip"><i style="background:${PAPER}"></i>Бумага</span></span></div>
</section></body></html>`;
  const overviewPath = path.join(tmpDir, 'all-variants.html');
  await fs.writeFile(overviewPath, overviewHtml, 'utf8');
  await page.setViewportSize({ width: 2400, height: 1000 });
  await page.goto(`file:///${overviewPath.replace(/\\/g, '/')}`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250);
  const pngPath = path.join(tmpDir, 'all-variants.png');
  await page.locator('.sheet').screenshot({ path: pngPath });
  await sharp(pngPath).jpeg({ quality: 90, mozjpeg: true }).toFile(path.join(outDir, 'all-variants.jpg'));
  console.log('overview done');
  await browser.close();
}
await renderSheets();

console.log(`Generated ${variants.length} dib logo concepts + gallery + sheets in brand/dib-logos.`);
