// Логотип-концепция DIB — Digital Information Board для diboard.
// Оригинальная графика: профиль человека, информационные цепи и узлы.
import fs from 'node:fs/promises';
import path from 'node:path';
import opentype from 'opentype.js';
import wawoff2 from 'wawoff2';
import sharp from 'sharp';
import { chromium } from 'playwright-core';

const root = process.cwd();
const outDir = path.join(root, 'brand', 'dib-information-board');
const svgDir = path.join(outDir, 'svg');
const tmpDir = path.join(root, '.impeccable', 'board-logos');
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
function fitBox(bb, x, y, w, h) {
  const sx = w / (bb.x2 - bb.x1);
  const sy = h / (bb.y2 - bb.y1);
  const tx = x - bb.x1 * sx;
  const ty = y - bb.y1 * sy;
  return `translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${sx.toFixed(4)} ${sy.toFixed(4)})`;
}
const aspect = (bb) => (bb.x2 - bb.x1) / (bb.y2 - bb.y1);

// Слово dib в Unbounded 900 + отдельная точка i.
function makeWord() {
  unbounded.variation.set({ wght: 900 });
  const pathObj = unbounded.getPath('dib', 0, 0, 100, { kerning: true });
  const contours = splitContours(pathObj.commands);
  if (contours.length !== 8) throw new Error(`Неожиданное число контуров dib: ${contours.length}`);
  const raw = pathObj.getBoundingBox();
  const bb = { x1: raw.x1, y1: raw.y1, x2: raw.x2, y2: raw.y2 };
  const dotBB = contoursBBox([contours[4]]);
  return {
    bb,
    dNoDot: pathDataFromContours(contours.filter((_, i) => i !== 4)),
    icx: (dotBB.x1 + dotBB.x2) / 2,
    icy: (dotBB.y1 + dotBB.y2) / 2,
  };
}
const WORD = makeWord();
const WORD_ASPECT = aspect(WORD.bb);

// Подпись с разрядкой, в кривых.
function makeTagline(text = 'DIGITAL INFORMATION BOARD', tracking = 0.105) {
  onest.variation.set({ wght: 800 });
  const contours = [];
  let x = 0;
  for (const ch of text) {
    const glyphPath = onest.getPath(ch, x, 0, 100, { kerning: false });
    contours.push(...splitContours(glyphPath.commands));
    x += onest.getAdvanceWidth(ch, 100) + tracking * 100;
  }
  const bb = contoursBBox(contours);
  return { bb, d: pathDataFromContours(contours) };
}
const TAGLINE = makeTagline();
const TAG_ASPECT = aspect(TAGLINE.bb);

// ---------- Эмблема: профиль + информационные цепи ----------
// Оригинальный силуэт человека в профиль (смотрит вправо).
const HEAD_PATH =
  'M 117 228 C 102 214 92 190 92 162 C 92 106 120 62 162 48 C 184 40 208 48 218 68 ' +
  'C 224 80 225 92 222 102 C 220 108 214 112 210 117 C 208 120 211 126 217 134 ' +
  'C 223 142 232 149 235 154 C 237 158 233 161 225 162 C 219 163 214 165 213 169 ' +
  'C 212 173 216 175 222 177 C 226 179 224 184 217 186 C 212 188 211 192 216 195 ' +
  'C 224 199 226 207 220 214 C 212 223 196 225 182 220 C 172 216 163 212 157 214 L 154 228 Z';
const E_BB = { x1: 19.5, y1: 38.25, x2: 236, y2: 226.75 };
const E_W = E_BB.x2 - E_BB.x1;
const E_H = E_BB.y2 - E_BB.y1;
const E_ASPECT = E_W / E_H;

const TRACE_PATHS = [
  'M146 72 H116 L94 50 H87',
  'M128 98 H112 L96 82 H51.5',
  'M110 130 H98 L86 118 H40.5',
  'M104 146 H82 L74 154 H44.5',
  'M108 172 H94 L80 186 H65.5',
  'M126 216 H100',
];
const W_STROKE = 5.5;

function emblemNative(palette, { neural = false, maskId = 'neural-cut' } = {}) {
  const { main, accent, soft } = palette;
  const traces = `<g fill="none" stroke="${main}" stroke-width="${W_STROKE}" stroke-linecap="round" stroke-linejoin="round">
  <path d="${TRACE_PATHS[0]}"/>
  <path d="${TRACE_PATHS[1]}"/>
  <path d="${TRACE_PATHS[2]}" stroke="${accent}"/>
  <path d="${TRACE_PATHS[3]}"/>
  <path d="${TRACE_PATHS[4]}"/>
  <path d="${TRACE_PATHS[5]}"/>
</g>`;
  const pads = `<g>
  <circle cx="78" cy="50" r="9" fill="none" stroke="${main}" stroke-width="${W_STROKE}"/><circle cx="78" cy="50" r="2.8" fill="${main}"/>
  <circle cx="43" cy="82" r="8.5" fill="none" stroke="${main}" stroke-width="${W_STROKE}"/><circle cx="43" cy="82" r="2.7" fill="${main}"/>
  <circle cx="30" cy="118" r="10.5" fill="${accent}"/>
  <circle cx="36" cy="154" r="8.5" fill="none" stroke="${main}" stroke-width="${W_STROKE}"/><circle cx="36" cy="154" r="4" fill="${soft}"/>
  <circle cx="56" cy="186" r="9.5" fill="${main}"/>
  <circle cx="92" cy="216" r="8" fill="none" stroke="${main}" stroke-width="${W_STROKE}"/>
</g>`;
  if (!neural) {
    return `${traces}
<path d="${HEAD_PATH}" fill="${main}"/>
${pads}`;
  }
  const net = `<g fill="none" stroke="${main}" stroke-width="4" stroke-linecap="round">
  <path d="M150 104 L177 126 L168 164 L135 144 Z M150 104 L135 144 M177 126 L168 164"/>
</g>
<g>
  <circle cx="150" cy="104" r="8.5" fill="${accent}"/>
  <circle cx="177" cy="126" r="5.5" fill="${main}"/>
  <circle cx="168" cy="164" r="5.5" fill="${main}"/>
  <circle cx="135" cy="144" r="5.5" fill="${main}"/>
</g>`;
  return `<defs>
  <mask id="${maskId}" maskUnits="userSpaceOnUse" x="0" y="0" width="260" height="260">
    <rect x="0" y="0" width="260" height="260" fill="#FFFFFF"/>
    <path d="${HEAD_PATH}" fill="#000000"/>
  </mask>
</defs>
<g mask="url(#${maskId})">${traces}</g>
<path d="${HEAD_PATH}" fill="none" stroke="${main}" stroke-width="6" stroke-linejoin="round"/>
${net}
${pads}`;
}

function emblemGroup(palette, { cx = 130, top = 36, h = 188, neural = false, maskId = 'neural-cut' } = {}) {
  const s = h / E_H;
  const w = E_W * s;
  const x = cx - w / 2;
  const sx = s;
  const sy = s;
  const tx = x - E_BB.x1 * sx;
  const ty = top - E_BB.y1 * sy;
  return `<g transform="translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${sx.toFixed(4)} ${sy.toFixed(4)})">${emblemNative(palette, { neural, maskId })}</g>`;
}

const PALETTES = {
  light: { main: INK, accent: BLUE, soft: LIME, word: INK, dot: BLUE, tag: '#3D4C64' },
  reversed: { main: LIME, accent: BLUE_ON_DARK, soft: WHITE, word: WHITE, dot: LIME, tag: '#B9C8DD' },
};

// ---------- Композиции ----------
function emblemOnlySvg(palette = PALETTES.light) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 260" role="img" aria-label="DIB — эмблема Digital Information Board">
<title>DIB — эмблема Digital Information Board</title>
${emblemGroup(palette, { cx: 130, top: 36, h: 188 })}
</svg>
`;
}

function lockupParts({ width = 480, palette = PALETTES.light, neural = false, maskId = 'neural-cut' } = {}) {
  const emblemH = 146;
  const emblemW = emblemH * E_ASPECT;
  const emblemX = 36;
  const centerY = 130;
  const gap = 24;
  const wordX = emblemX + emblemW + gap;
  const wordW = width - wordX - 24;
  const wordH = wordW / WORD_ASPECT;
  const tagH = wordW / TAG_ASPECT;
  const tagGap = 21;
  const blockH = wordH + tagGap + tagH;
  const wordTop = centerY - blockH / 2;
  const tagTop = wordTop + wordH + tagGap;
  const emblemTop = centerY - emblemH / 2;
  const wordTransform = fitBox(WORD.bb, wordX, wordTop, wordW, wordH);
  const tagTransform = fitBox(TAGLINE.bb, wordX, tagTop, wordW, tagH);
  return {
    emblemH, emblemW, emblemX, emblemTop, wordX, wordW, wordH, wordTop, tagH, tagTop, centerY,
    wordTransform, tagTransform,
    emblem: emblemGroup(palette, { cx: emblemX + emblemW / 2, top: emblemTop, h: emblemH, neural, maskId }),
  };
}

function horizontalBody(palette = PALETTES.light, { neural = false, maskId = 'neural-cut' } = {}) {
  const p = lockupParts({ palette, neural, maskId });
  return `${p.emblem}
<g transform="${p.wordTransform}">
  <path d="${WORD.dNoDot}" fill="${palette.word}"/>
  <circle cx="${WORD.icx.toFixed(2)}" cy="${WORD.icy.toFixed(2)}" r="13.8" fill="${palette.dot}"/>
</g>
<g transform="${p.tagTransform}"><path d="${TAGLINE.d}" fill="${palette.tag}"/></g>`;
}

function lockupSvg(palette, { label, neural = false, maskId = 'neural-cut' } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 260" width="480" height="260" role="img" aria-label="${label}">
<title>${label}</title>
${horizontalBody(palette, { neural, maskId })}
</svg>
`;
}

function verticalBody(palette = PALETTES.light) {
  const width = 400;
  const height = 400;
  const cx = width / 2;
  const emblemH = 178;
  const emblemTop = 28;
  const wordW = 212;
  const wordH = wordW / WORD_ASPECT;
  const wordTop = emblemTop + emblemH + 24;
  const tagH = wordW / TAG_ASPECT;
  const tagTop = wordTop + wordH + 19;
  return `${emblemGroup(palette, { cx, top: emblemTop, h: emblemH })}
<g transform="${fitBox(WORD.bb, cx - wordW / 2, wordTop, wordW, wordH)}">
  <path d="${WORD.dNoDot}" fill="${palette.word}"/>
  <circle cx="${WORD.icx.toFixed(2)}" cy="${WORD.icy.toFixed(2)}" r="13.8" fill="${palette.dot}"/>
</g>
<g transform="${fitBox(TAGLINE.bb, cx - wordW / 2, tagTop, wordW, tagH)}"><path d="${TAGLINE.d}" fill="${palette.tag}"/></g>`;
}

function iconSvg(kind) {
  const isLime = kind === 'lime';
  const palette = isLime
    ? { main: INK, accent: BLUE, soft: BLUE }
    : { main: LIME, accent: BLUE_ON_DARK, soft: WHITE };
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240" role="img" aria-label="DIB — ${isLime ? 'лаймовая' : 'тёмная'} иконка">
<title>DIB — ${isLime ? 'лаймовая' : 'тёмная'} иконка</title>
<rect x="8" y="8" width="224" height="224" rx="54" fill="${isLime ? LIME : INK}"/>
${emblemGroup(palette, { cx: 120, top: 48, h: 144 })}
</svg>
`;
}

// ---------- Файлы SVG ----------
const files = {
  '01-emblem.svg': emblemOnlySvg(PALETTES.light),
  '02-horizontal.svg': lockupSvg(PALETTES.light, { label: 'DIB — Digital Information Board, горизонтальный замок' }),
  '03-reversed.svg': lockupSvg(PALETTES.reversed, { label: 'DIB — Digital Information Board, реверс для тёмного фона' }),
  '04-icon-lime.svg': iconSvg('lime'),
  '04-icon-ink.svg': iconSvg('ink'),
  '05-vertical.svg': (() => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400" role="img" aria-label="DIB — Digital Information Board, вертикальный замок">
<title>DIB — Digital Information Board, вертикальный замок</title>
${verticalBody(PALETTES.light)}
</svg>
`)(),
  '06-neural.svg': lockupSvg(PALETTES.light, { label: 'DIB — Digital Information Board, версия «Нейросеть»', neural: true, maskId: 'neural-cut' }),
};
for (const [name, content] of Object.entries(files)) {
  await fs.writeFile(path.join(svgDir, name), `<?xml version="1.0" encoding="UTF-8"?>\n${content}`, 'utf8');
}

// ---------- Данные для галереи и листа ----------
const inline = (name) => files[name].replace(/^<\?xml[^>]*>\s*/, '')
  .replace('<svg ', '<svg preserveAspectRatio="xMidYMid meet" ')
  .replace(/width="\d+" height="\d+" /, '');
// Декоративный знак в шапке галереи: текст ссылки уже озвучивает бренд.
const brandIcon = inline('04-icon-lime.svg')
  .replace(/role="img" aria-label="[^"]*"/, 'aria-hidden="true" focusable="false"')
  .replace(/<title>[\s\S]*?<\/title>/, '');
const iconPairHtml = `<div class="icon-pair">${inline('04-icon-lime.svg')}${inline('04-icon-ink.svg')}</div>`;

const concepts = [
  {
    id: '01', name: 'Эмблема', stage: PAPER, file: 'svg/01-emblem.svg', size: '260 × 260',
    desc: 'Профиль человека и информационные цепи: данные входят в сознание и превращаются в идеи. Синий узел — сигнал, лайм — смысл.',
    use: 'Знак для иконок, печатей, мерча и самостоятельного использования',
    html: inline('01-emblem.svg'),
  },
  {
    id: '02', name: 'Горизонтальный замок', stage: WHITE, file: 'svg/02-horizontal.svg', size: '480 × 260',
    desc: 'Эмблема, слово dib и расшифровка Digital Information Board в одной строке. Основная версия для светлых поверхностей.',
    use: 'Шапка сайта, презентации, документы, визитки',
    html: inline('02-horizontal.svg'),
  },
  {
    id: '03', name: 'Реверс', stage: INK, file: 'svg/03-reversed.svg', size: '480 × 260',
    desc: 'Лаймовый знак, белая типографика и синий акцент на тёмном фоне. Сохраняет свечение сигнала в тёмной среде.',
    use: 'Тёмные баннеры, футер, 3D-секция, обложки соцсетей',
    html: inline('03-reversed.svg'),
  },
  {
    id: '04', name: 'Иконка', stage: PAPER, file: 'svg/04-icon-lime.svg', file2: 'svg/04-icon-ink.svg', size: '240 × 240',
    desc: 'Две версии для приложения и favicon: лаймовая и тёмная. Знак собран так, чтобы читаться уже в 48 px.',
    use: 'App Store, favicon, аватары, иконки соцсетей',
    html: iconPairHtml,
  },
  {
    id: '05', name: 'Вертикальный замок', stage: PAPER, file: 'svg/05-vertical.svg', size: '400 × 400',
    desc: 'Эмблема сверху, слово dib и расшифровка под ней. Компактная композиция для вертикальных носителей.',
    use: 'Стикеры, обложки Reels, вертикальные баннеры, упаковка',
    html: inline('05-vertical.svg'),
  },
  {
    id: '06', name: 'Нейросеть', stage: PAPER, file: 'svg/06-neural.svg', size: '480 × 260',
    desc: 'Контурный профиль с сетью узлов внутри. Альтернативный, более лёгкий и технологичный характер того же сюжета.',
    use: 'Tech-продукты, AI-направление, презентации и редакционные материалы',
    html: inline('06-neural.svg'),
  },
];

// ---------- Общие стили ----------
const fontFaces = `
@font-face{font-family:"Unbounded";src:url("../../assets/fonts/unbounded-cyrillic.woff2") format("woff2");font-weight:200 900;font-display:swap;unicode-range:U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116}
@font-face{font-family:"Unbounded";src:url("../../assets/fonts/unbounded-latin.woff2") format("woff2");font-weight:200 900;font-display:swap;unicode-range:U+0000-00FF,U+2000-206F,U+2122,U+2190-2193}
@font-face{font-family:"Onest";src:url("../../assets/fonts/onest-cyrillic.woff2") format("woff2");font-weight:100 900;font-display:swap;unicode-range:U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116}
@font-face{font-family:"Onest";src:url("../../assets/fonts/onest-latin.woff2") format("woff2");font-weight:100 900;font-display:swap;unicode-range:U+0000-00FF,U+2000-206F,U+2122,U+2190-2193}`;

// ---------- Презентационный лист ----------
const sheetCss = `
${fontFaces}
*{box-sizing:border-box}
html,body{margin:0;padding:0;background:${PAPER};color:${INK};font-family:"Onest",system-ui,sans-serif;-webkit-font-smoothing:antialiased}
.sheet{width:1800px;padding:54px 64px 52px;background:${PAPER}}
.top{display:flex;justify-content:space-between;align-items:center;gap:20px;font-size:13px;font-weight:700;letter-spacing:.11em;text-transform:uppercase;color:#4C5A70;margin-bottom:28px}
.brand{display:flex;align-items:center;gap:13px;color:${INK};letter-spacing:-.02em;font-family:"Unbounded";font-weight:600;font-size:21px;text-transform:none}
.brand svg{width:40px;height:40px}
.head{display:flex;justify-content:space-between;align-items:flex-end;gap:30px;margin-bottom:28px;border-bottom:1px solid #C6D2E4;padding-bottom:24px}
.head h2{font-family:"Unbounded";font-weight:600;font-size:54px;line-height:1.02;letter-spacing:-.05em;margin:0}
.head h2 span{color:${BLUE}}
.head .sub{max-width:560px;text-align:right}
.head .sub strong{display:block;font:600 18px "Onest",sans-serif;color:${INK};margin-bottom:6px;letter-spacing:-.01em}
.head .sub p{margin:0;font-size:15.5px;line-height:1.5;color:#4C5A70}
.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:22px}
.card{border:1px solid #C6D2E4;border-radius:24px;background:#FAFCFF;overflow:hidden;display:flex;flex-direction:column}
.stage{height:278px;display:flex;align-items:center;justify-content:center;background:var(--stage,#E8EFF9);border-bottom:1px solid #D4DEED;padding:6px 10px}
.stage>svg{width:100%;height:100%;display:block}
.icon-pair{display:flex;gap:20px;align-items:center;justify-content:center;height:100%;width:100%}
.icon-pair svg{height:82%;width:auto;max-width:42%;display:block}
.meta{display:grid;grid-template-columns:auto 1fr;column-gap:13px;padding:16px 20px 18px;flex:1}
.num{font-family:"Unbounded";font-weight:600;font-size:14px;color:${BLUE};padding-top:4px}
.meta h3{font-family:"Unbounded";font-weight:600;font-size:21px;line-height:1.2;letter-spacing:-.025em;margin:0 0 6px}
.meta p{grid-column:2;margin:0;font-size:14.5px;line-height:1.46;color:#4C5A70}
.meta .use{grid-column:2;margin-top:9px;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#35445C}
.foot{display:flex;justify-content:space-between;align-items:center;gap:20px;margin-top:24px;padding-top:16px;border-top:1px solid #C6D2E4;font-size:13px;font-weight:500;color:#4C5A70}
.foot .decode{display:flex;gap:16px;flex-wrap:wrap}
.foot .decode b{color:${INK};font-weight:700}
.chips{display:flex;gap:14px;align-items:center}
.chip{display:inline-flex;align-items:center;gap:6px}
.chip i{width:12px;height:12px;border-radius:50%;display:inline-block;border:1px solid rgba(11,18,32,.16)}
`;

const sheetHtml = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><style>${sheetCss}</style></head><body><section class="sheet">
<div class="top"><span class="brand">${brandIcon}diboard</span><span>Логотип-концепция · DIB · 2026</span></div>
<div class="head"><h2>Digital Information <span>Board.</span></h2><div class="sub"><strong>DIB = Digital Information Board</strong><p>Цифровая доска информации, где данные превращаются в образы, интерфейсы и решения. Профиль человека принимает поток, цепи связывают смыслы, diboard становится носителем.</p></div></div>
<div class="grid">
${concepts.map((item) => `<article class="card" style="--stage:${item.stage}"><div class="stage">${item.html}</div><div class="meta"><span class="num">${item.id}</span><h3>${item.name}</h3><p>${item.desc}</p><span class="use">${item.use}</span></div></article>`).join('\n')}
</div>
<div class="foot"><span class="decode"><span><b>D</b> — Digital</span><span><b>I</b> — Information</span><span><b>B</b> — Board</span><span>· diboard = DIB + board</span></span><span class="chips"><span class="chip"><i style="background:${INK}"></i>#0B1220</span><span class="chip"><i style="background:${LIME}"></i>#D8FF3E</span><span class="chip"><i style="background:${BLUE}"></i>#1F4BFF</span><span class="chip"><i style="background:${PAPER}"></i>#E8EFF9</span></span></div>
</section></body></html>`;
const sheetPath = path.join(tmpDir, 'sheet-information-board.html');
await fs.writeFile(sheetPath, sheetHtml, 'utf8');

// ---------- Галерея ----------
const galleryCss = `
${fontFaces}
*{box-sizing:border-box}
html,body{margin:0;padding:0;background:${PAPER};color:${INK};font-family:"Onest",system-ui,sans-serif;-webkit-font-smoothing:antialiased}
.wrap{max-width:1480px;margin:0 auto;padding:44px 40px 36px}
.top{display:flex;justify-content:space-between;align-items:center;gap:16px;font-size:12.5px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#4C5A70}
.brand{display:flex;align-items:center;gap:11px;font-family:"Unbounded";font-weight:600;font-size:20px;letter-spacing:-.02em;color:${INK};text-transform:none}
.brand svg{width:42px;height:42px}
.hero{padding:38px 0 26px;display:grid;grid-template-columns:1.15fr .85fr;gap:44px;align-items:end}
.hero h1{font-family:"Unbounded";font-weight:600;font-size:clamp(44px,5.3vw,78px);line-height:1;letter-spacing:-.05em;margin:0}
.hero h1 span{color:${BLUE}}
.hero .lead p{font-size:18px;line-height:1.56;color:#3F4D63;margin:0 0 18px;max-width:52ch}
.hero .lead strong{display:block;font:600 17px "Onest",sans-serif;color:${INK};margin-bottom:6px}
.decode{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:22px}
.decode div{border:1px solid #C6D2E4;border-radius:16px;padding:13px 14px;background:#F9FBFF}
.decode b{display:block;font-family:"Unbounded";font-size:23px;color:${BLUE};line-height:1;margin-bottom:5px}
.decode span{display:block;font-size:11px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:#4C5A70}
.decode em{display:block;font-style:normal;font-size:15px;font-weight:600;margin-top:3px}
.bar{display:flex;justify-content:space-between;gap:16px;align-items:center;border-top:1px solid #C6D2E4;border-bottom:1px solid #C6D2E4;padding:11px 0;font-size:13px;color:#4C5A70;font-weight:600}
.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:22px;padding:26px 0 34px}
.card{border:1px solid #C6D2E4;border-radius:24px;background:#FAFCFF;overflow:hidden;display:flex;flex-direction:column}
.stage{aspect-ratio:480/280;display:flex;align-items:center;justify-content:center;background:var(--stage,#E8EFF9);border-bottom:1px solid #D4DEED;padding:6px 10px}
.stage>svg{width:100%;height:100%;display:block}
.icon-pair{display:flex;gap:18px;align-items:center;justify-content:center;height:100%;width:100%}
.icon-pair svg{height:82%;width:auto;max-width:42%;display:block}
.meta{display:grid;grid-template-columns:auto 1fr auto;column-gap:12px;align-items:start;padding:17px 19px 19px;flex:1}
.num{font-family:"Unbounded";font-weight:600;font-size:13px;color:${BLUE};padding-top:3px}
.meta h2{font-family:"Unbounded";font-weight:600;font-size:19px;letter-spacing:-.02em;line-height:1.2;margin:0 0 6px}
.meta p{grid-column:2/4;margin:0;font-size:14px;line-height:1.48;color:#4C5A70}
.meta .use{grid-column:2/4;margin-top:9px;font-size:11.5px;font-weight:700;letter-spacing:.055em;text-transform:uppercase;color:#35445C}
.dl{display:inline-flex;gap:5px;text-decoration:none;font:600 12px "Onest",sans-serif;border:1px solid #C6D2E4;background:${WHITE};border-radius:999px;padding:7px 11px;color:${INK};white-space:nowrap;transition:background .16s ease,color .16s ease,border-color .16s ease,transform .12s cubic-bezier(.23,1,.32,1)}
.dl:hover{background:${INK};color:${WHITE};border-color:${INK}}
.dl:active{transform:scale(.97)}
.dl:focus-visible{outline:2px solid ${BLUE};outline-offset:3px}
@media (prefers-reduced-motion: reduce){.dl{transition:none}}
.links{display:flex;flex-direction:column;gap:6px;align-items:flex-end}
.foot{border-top:1px solid #C6D2E4;padding-top:18px;display:flex;justify-content:space-between;gap:18px;flex-wrap:wrap;font-size:13px;color:#4C5A70}
.foot a{color:${INK}}
.chips{display:flex;gap:11px;align-items:center}
.chips i{display:inline-block;width:12px;height:12px;border-radius:50%;border:1px solid rgba(11,18,32,.16);margin-right:5px;vertical-align:-1px}
@media (max-width:1020px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}.hero{grid-template-columns:1fr;gap:22px}.hero .lead p{max-width:65ch}}
@media (max-width:660px){.wrap{padding:24px 16px}.grid{grid-template-columns:1fr}.top{font-size:10.5px;letter-spacing:.05em}.hero{padding:26px 0 18px}.hero .lead p{font-size:16px}.meta{padding:15px}}
`;
const galleryHtml = `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="description" content="DIB — Digital Information Board: расшифровка аббревиатуры и 6 вариантов логотипа diboard с профилем человека и информационными цепями."><title>DIB — Digital Information Board · логотип-концепция</title><style>${galleryCss}</style></head>
<body><div class="wrap">
<div class="top"><span class="brand">${brandIcon}diboard</span><span>Логотип-концепция · DIB · 2026</span></div>
<header class="hero">
  <div><h1>Digital<br>Information <span>Board.</span></h1></div>
  <div class="lead"><strong>DIB = Digital Information Board</strong><p>Цифровая доска информации, где данные превращаются в образы, интерфейсы и решения. Человек принимает информационный поток, цепи связывают смыслы, а diboard становится носителем.</p></div>
</header>
<div class="decode" aria-label="Расшифровка DIB"><div><b>D</b><span>Digital</span><em>Цифровая среда</em></div><div><b>I</b><span>Information</span><em>Данные и смыслы</em></div><div><b>B</b><span>Board</span><em>Доска и пространство</em></div></div>
<div class="bar" style="margin-top:26px"><span>6 концептов · векторные SVG · оригинальная графика</span><span>diboard = DIB + board</span></div>
<main class="grid">
${concepts.map((item) => `<article class="card" style="--stage:${item.stage}"><div class="stage">${item.html}</div><div class="meta"><span class="num">${item.id}</span><h2>${item.name}</h2><div class="links"><a class="dl" href="${item.file}" download>${item.file2 ? 'лайм ↓' : 'SVG ↓'}</a>${item.file2 ? `<a class="dl" href="${item.file2}" download>тёмная ↓</a>` : ''}</div><p>${item.desc}</p><span class="use">${item.use}</span></div></article>`).join('\n')}
</main>
<footer class="foot"><span>Как читать знак: профиль — человек и восприятие; цепи — информационные потоки; кольца — открытые интерфейсы; сплошные узлы — решения; синий узел — ключевой сигнал; лайм — смысл и идея. <a href="README.md">Описание идеи</a>.</span><span class="chips"><span><i style="background:${INK}"></i>Чернила</span><span><i style="background:${LIME}"></i>Лайм</span><span><i style="background:${BLUE}"></i>Электрик</span><span><i style="background:${PAPER}"></i>Бумага</span></span></footer>
</div></body></html>
`;
await fs.writeFile(path.join(outDir, 'index.html'), galleryHtml, 'utf8');

// ---------- Рендер листа ----------
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--allow-file-access-from-files', '--force-color-profile=srgb', '--hide-scrollbars'],
});
const page = await browser.newPage({ viewport: { width: 1800, height: 1300 }, deviceScaleFactor: 1 });
await page.goto(`file:///${sheetPath.replace(/\\/g, '/')}`, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(250);
const pngPath = path.join(tmpDir, 'sheet-information-board.png');
await page.locator('.sheet').screenshot({ path: pngPath });
await sharp(pngPath).jpeg({ quality: 90, mozjpeg: true }).toFile(path.join(outDir, 'sheet-information-board.jpg'));

// превью галереи
const gpage = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
await gpage.goto(`file:///${path.join(outDir, 'index.html').replace(/\\/g, '/')}`, { waitUntil: 'load' });
await gpage.evaluate(() => document.fonts.ready);
await gpage.waitForTimeout(350);
await gpage.screenshot({ path: path.join(tmpDir, 'gallery-top.png') });
await sharp(path.join(tmpDir, 'gallery-top.png')).jpeg({ quality: 88 }).toFile(path.join(outDir, 'gallery-preview.jpg'));
await browser.close();
console.log(`Generated DIB — Digital Information Board concept: ${Object.keys(files).length} SVG files, sheet and gallery.`);
