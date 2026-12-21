// DIB — Digital Information Board: оригинальная версия 2.
// Два направления без буквального цитирования референса:
// A. «Синтез» — цифровые ячейки и живая идея складываются в целое.
// B. «Точка-доска» — доска из четырёх ячеек становится точкой над i.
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
await fs.rm(svgDir, { recursive: true, force: true });
await fs.mkdir(svgDir, { recursive: true });
await fs.mkdir(tmpDir, { recursive: true });

const INK = '#0B1220';
const LIME = '#D8FF3E';
const BLUE = '#1F4BFF';
const BLUE_ON_DARK = '#4B78FF';
const PAPER = '#E8EFF9';
const WHITE = '#FFFFFF';
const MUTED = '#3D4C64';
const TAG_ON_DARK = '#B9C8DD';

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

function makeWord() {
  unbounded.variation.set({ wght: 900 });
  const pathObj = unbounded.getPath('dib', 0, 0, 100, { kerning: true });
  const contours = splitContours(pathObj.commands);
  if (contours.length !== 8) throw new Error(`Неожиданное число контуров dib: ${contours.length}`);
  const raw = pathObj.getBoundingBox();
  const bb = { x1: raw.x1, y1: raw.y1, x2: raw.x2, y2: raw.y2 };
  const dotBB = contoursBBox([contours[4]]);
  return {
    contours,
    bb,
    d: pathDataFromContours([contours[0], contours[1], contours[2]]),
    i: pathDataFromContours([contours[3]]),
    b: pathDataFromContours([contours[5], contours[6], contours[7]]),
    icx: (dotBB.x1 + dotBB.x2) / 2,
    icy: (dotBB.y1 + dotBB.y2) / 2,
  };
}
const WORD = makeWord();
const SHIFT = 5;
const TITLE_SIZE = 18;
const TITLE_GAP = 4;
const TITLE_TOTAL = TITLE_SIZE * 2 + TITLE_GAP;
const WORD_BB = {
  x1: WORD.bb.x1 - SHIFT,
  x2: WORD.bb.x2 + SHIFT,
  y1: WORD.icy - TITLE_TOTAL / 2,
  y2: WORD.bb.y2,
};
const WORD_ASPECT = aspect(WORD_BB);
const WORD_BB_DOT = {
  x1: WORD.bb.x1 - SHIFT,
  x2: WORD.bb.x2 + SHIFT,
  y1: WORD.bb.y1,
  y2: WORD.bb.y2,
};
const WORD_ASPECT_DOT = aspect(WORD_BB_DOT);

function makeTagline(text = 'DIGITAL INFORMATION BOARD', tracking = 0.105) {
  onest.variation.set({ wght: 800 });
  const contours = [];
  let x = 0;
  for (const ch of text) {
    const glyphPath = onest.getPath(ch, x, 0, 100, { kerning: false });
    contours.push(...splitContours(glyphPath.commands));
    x += onest.getAdvanceWidth(ch, 100) + tracking * 100;
  }
  return { bb: contoursBBox(contours), d: pathDataFromContours(contours) };
}
const TAGLINE = makeTagline();
const TAG_ASPECT = aspect(TAGLINE.bb);

// Плитки доски в произвольном прямоугольнике.
function boardTiles({ x, y, size, gap, radius, colors }) {
  let out = '';
  for (let row = 0; row < 2; row += 1) {
    for (let col = 0; col < 2; col += 1) {
      const color = colors[row * 2 + col];
      const tx = x + col * (size + gap);
      const ty = y + row * (size + gap);
      if (typeof color === 'object') {
        out += `<rect x="${tx.toFixed(2)}" y="${ty.toFixed(2)}" width="${size}" height="${size}" rx="${radius}" fill="none" stroke="${color.stroke}" stroke-width="${color.width}"/>`;
      } else {
        out += `<rect x="${tx.toFixed(2)}" y="${ty.toFixed(2)}" width="${size}" height="${size}" rx="${radius}" fill="${color}"/>`;
      }
    }
  }
  return out;
}

// ---------- Направление A: «Синтез» ----------
// Левая половина круга — сетка ячеек (данные), правая — цельная лаймовая форма (идея).
function synthesisNative({ uid = 'syn', dark = false } = {}) {
  const tileFill = dark ? '#14243B' : INK;
  const border = dark ? `<rect x="9" y="9" width="222" height="222" rx="55" fill="none" stroke="#2F4767" stroke-width="2"/>` : '';
  const clip = `syn-${uid}-half`;
  const cx = 120;
  const cy = 120;
  const r = 72;
  const s = 25;
  const g = 5;
  const cols = 2;
  const rows = 4;
  const gridW = cols * s + (cols - 1) * g;
  const gridH = rows * s + (rows - 1) * g;
  const gx = cx - gridW - 1;
  const gy = (240 - gridH) / 2;
  const palette = [
    [LIME, BLUE_ON_DARK],
    [BLUE_ON_DARK, PAPER],
    [PAPER, BLUE_ON_DARK],
    [LIME, PAPER],
  ];
  let cells = '';
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      cells += `<rect x="${gx + col * (s + g)}" y="${gy + row * (s + g)}" width="${s}" height="${s}" rx="6.5" fill="${dark ? palette[row][col] : palette[row][col]}"/>`;
    }
  }
  return `<defs>
  <clipPath id="${clip}"><path d="M ${cx} ${cy - r} A ${r} ${r} 0 0 0 ${cx} ${cy + r} Z"/></clipPath>
</defs>
<rect x="8" y="8" width="224" height="224" rx="56" fill="${tileFill}"/>
${border}
<g clip-path="url(#${clip})">${cells}</g>
<path d="M ${cx} ${cy - r} A ${r} ${r} 0 0 1 ${cx} ${cy + r} Z" fill="${LIME}"/>
<circle cx="${cx}" cy="${cy}" r="6.2" fill="${tileFill}"/><circle cx="${cx}" cy="${cy}" r="2.8" fill="${dark ? BLUE_ON_DARK : BLUE}"/>`;
}

function synthesisGroup({ x, y, size, dark = false, uid = 'syn' }) {
  const scale = size / 224;
  const tx = x - 8 * scale;
  const ty = y - 8 * scale;
  return `<g transform="translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${scale.toFixed(4)})">${synthesisNative({ uid, dark })}</g>`;
}

const PALETTES = {
  light: {
    word: INK,
    dot: BLUE,
    tag: MUTED,
    tiles: [BLUE_ON_DARK, INK, LIME, { stroke: INK, width: 3.4 }],
  },
  reversed: {
    word: PAPER,
    dot: LIME,
    tag: TAG_ON_DARK,
    tiles: [BLUE_ON_DARK, LIME, PAPER, { stroke: LIME, width: 3.4 }],
  },
};

// ---------- Направление B: «Точка-доска» ----------
function tittleInWord(palette, dark = false) {
  const x = WORD.icx - TITLE_TOTAL / 2;
  const y = WORD.icy - TITLE_TOTAL / 2;
  return boardTiles({
    x, y, size: TITLE_SIZE, gap: TITLE_GAP, radius: TITLE_SIZE * 0.24, colors: palette.tiles,
  });
}

function wordGroup({ x, y, w, palette, tittle = 'board' }) {
  const board = tittle === 'board';
  const bb = board ? WORD_BB : WORD_BB_DOT;
  const h = w / aspect(bb);
  return `<g transform="${fitBox(bb, x, y, w, h)}">
  <g transform="translate(-${SHIFT} 0)"><path d="${WORD.d}" fill="${palette.word}"/></g>
  <path d="${WORD.i}" fill="${palette.word}"/>
  <g transform="translate(${SHIFT} 0)"><path d="${WORD.b}" fill="${palette.word}"/></g>
  ${board ? tittleInWord(palette) : `<circle cx="${WORD.icx.toFixed(2)}" cy="${WORD.icy.toFixed(2)}" r="14.2" fill="${palette.dot}"/>`}
</g>`;
}

function centeredLockupBody(palette, width = 480) {
  const wordW = 318;
  const wordH = wordW / WORD_ASPECT;
  const tagH = wordW / TAG_ASPECT;
  const gap = 19;
  const blockH = wordH + gap + tagH;
  const top = 130 - blockH / 2;
  const x = (width - wordW) / 2;
  return `${wordGroup({ x, y: top, w: wordW, palette })}
<g transform="${fitBox(TAGLINE.bb, x, top + wordH + gap, wordW, tagH)}"><path d="${TAGLINE.d}" fill="${palette.tag}"/></g>`;
}

// Горизонтальный замок «Синтез»: эмблема + слово + подпись.
function synthesisLockupBody(palette, { uid = 'lock', dark = false } = {}) {
  const emblemX = 34;
  const emblemY = 49;
  const emblemSize = 162;
  const wordX = 222;
  const wordW = 232;
  const wordH = wordW / WORD_ASPECT_DOT;
  const tagH = wordW / TAG_ASPECT;
  const gap = 21;
  const blockH = wordH + gap + tagH;
  const top = 130 - blockH / 2;
  return `${synthesisGroup({ x: emblemX, y: emblemY, size: emblemSize, dark, uid })}
${wordGroup({ x: wordX, y: top, w: wordW, palette, tittle: 'dot' })}
<g transform="${fitBox(TAGLINE.bb, wordX, top + wordH + gap, wordW, tagH)}"><path d="${TAGLINE.d}" fill="${palette.tag}"/></g>`;
}

function dotBoardIconNative({ uid = 'icon' } = {}) {
  return `<rect x="8" y="8" width="224" height="224" rx="56" fill="${INK}"/>
${boardTiles({ x: 48, y: 48, size: 66, gap: 12, radius: 16, colors: [BLUE_ON_DARK, LIME, PAPER, { stroke: LIME, width: 9.5 }] })}`;
}

// ---------- SVG-файлы ----------
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const svgDoc = ({ width, height, viewBox, label, body }) => `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${viewBox}" role="img" aria-label="${esc(label)}">
<title>${esc(label)}</title>
${body}
</svg>
`;
const files = {
  '01-synthesis-emblem.svg': svgDoc({
    width: 240, height: 240, viewBox: '0 0 240 240',
    label: 'DIB — Синтез: знак из цифровых ячеек и живой идеи',
    body: synthesisNative({ uid: 'emblem' }),
  }),
  '02-synthesis-horizontal.svg': svgDoc({
    width: 480, height: 260, viewBox: '0 0 480 260',
    label: 'DIB — Digital Information Board: Синтез, горизонтальный замок',
    body: synthesisLockupBody(PALETTES.light, { uid: 'horiz' }),
  }),
  '03-synthesis-reversed.svg': svgDoc({
    width: 480, height: 260, viewBox: '0 0 480 260',
    label: 'DIB — Digital Information Board: Синтез, реверс для тёмного фона',
    body: synthesisLockupBody(PALETTES.reversed, { uid: 'rev', dark: true }),
  }),
  '04-dotboard-wordmark.svg': svgDoc({
    width: 480, height: 260, viewBox: '0 0 480 260',
    label: 'DIB — Digital Information Board: Точка-доска, логотип',
    body: centeredLockupBody(PALETTES.light),
  }),
  '05-dotboard-reversed.svg': svgDoc({
    width: 480, height: 260, viewBox: '0 0 480 260',
    label: 'DIB — Digital Information Board: Точка-доска, реверс',
    body: centeredLockupBody(PALETTES.reversed),
  }),
  '06-dotboard-icon.svg': svgDoc({
    width: 240, height: 240, viewBox: '0 0 240 240',
    label: 'DIB — Точка-доска: иконка из четырёх ячеек',
    body: dotBoardIconNative({ uid: 'iconfile' }),
  }),
};
for (const [name, content] of Object.entries(files)) await fs.writeFile(path.join(svgDir, name), content, 'utf8');

// ---------- Вспомогательные inline-обёртки ----------
const inlineSynthesisEmblem = (uid) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" role="img" aria-label="DIB — знак Синтез"><title>DIB — знак Синтез</title>${synthesisNative({ uid })}</svg>`;
const inlineSynthesisLockup = (uid, dark = false) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 260" role="img" aria-label="DIB — Синтез, ${dark ? 'реверс' : 'горизонтальный замок'}"><title>DIB — Синтез</title>${synthesisLockupBody(dark ? PALETTES.reversed : PALETTES.light, { uid, dark })}</svg>`;
const inlineWordmark = (dark = false) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 260" role="img" aria-label="DIB — Точка-доска, ${dark ? 'реверс' : 'логотип'}"><title>DIB — Точка-доска</title>${centeredLockupBody(PALETTES[dark ? 'reversed' : 'light'])}</svg>`;
const inlineDotBoardIcon = () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" role="img" aria-label="DIB — иконка из четырёх ячеек"><title>DIB — иконка из четырёх ячеек</title>${dotBoardIconNative({ uid: 'inlineicon' })}</svg>`;

const concepts = [
  {
    id: '01', name: 'Синтез', tag: 'Направление A · знак', stage: PAPER, file: 'svg/01-synthesis-emblem.svg',
    desc: 'Левая половина круга — ячейки данных, правая — цельная лаймовая идея. Вместе они образуют целое, а синяя точка на стыке становится сигналом.',
    use: 'Основной знак, иконка приложения, мерч, крупные форматы',
    get html() { return inlineSynthesisEmblem('g1'); },
  },
  {
    id: '02', name: 'Синтез · замок', tag: 'Направление A · логотип', stage: WHITE, file: 'svg/02-synthesis-horizontal.svg',
    desc: 'Эмблема, слово dib и расшифровка Digital Information Board. Технология и человек встречаются без буквального портрета.',
    use: 'Шапка сайта, презентации, документы, визитки',
    get html() { return inlineSynthesisLockup('g2'); },
  },
  {
    id: '03', name: 'Синтез · реверс', tag: 'Направление A · тёмный фон', stage: INK, file: 'svg/03-synthesis-reversed.svg',
    desc: 'Тёмная версия знака и белая типографика. Лайм и синий удерживают контраст на тёмных поверхностях.',
    use: 'Тёмные баннеры, футер, 3D-секция, обложки соцсетей',
    get html() { return inlineSynthesisLockup('g3', true); },
  },
  {
    id: '04', name: 'Точка-доска', tag: 'Направление B · логотип', stage: PAPER, file: 'svg/04-dotboard-wordmark.svg',
    desc: 'Точка над i — маленькая доска из четырёх ячеек. I — Information, а её точка — Board: информация и доска соединены в самом слове.',
    use: 'Основной логотип на светлом фоне, документы, печать',
    get html() { return inlineWordmark(false); },
  },
  {
    id: '05', name: 'Точка-доска · реверс', tag: 'Направление B · тёмный фон', stage: INK, file: 'svg/05-dotboard-reversed.svg',
    desc: 'Белое слово и цветные ячейки на тёмном. Доска над i становится ярким сигналом и собирает взгляд.',
    use: 'Тёмные баннеры, соцсети, презентации, 3D-сцена',
    get html() { return inlineWordmark(true); },
  },
  {
    id: '06', name: 'Точка-доска · иконка', tag: 'Направление B · иконка', stage: PAPER, file: 'svg/06-dotboard-icon.svg',
    desc: 'Доска из четырёх ячеек вырастает до самостоятельной иконки. Тот же модуль, что и в точке над i, работает в favicon и приложении.',
    use: 'Favicon, App Store, аватар, иконки соцсетей',
    get html() { return inlineDotBoardIcon(); },
  },
];

const brandIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" aria-hidden="true" focusable="false">${dotBoardIconNative({ uid: 'brand' })}</svg>`;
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
.brand svg{width:42px;height:42px}
.head{display:flex;justify-content:space-between;align-items:flex-end;gap:30px;margin-bottom:28px;border-bottom:1px solid #C6D2E4;padding-bottom:24px}
.head h2{font-family:"Unbounded";font-weight:600;font-size:54px;line-height:1.02;letter-spacing:-.05em;margin:0}
.head h2 span{color:${BLUE}}
.head .sub{max-width:590px;text-align:right}
.head .sub strong{display:block;font:600 18px "Onest",sans-serif;color:${INK};margin-bottom:6px;letter-spacing:-.01em}
.head .sub p{margin:0;font-size:15.5px;line-height:1.5;color:#4C5A70}
.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:22px}
.card{border:1px solid #C6D2E4;border-radius:24px;background:#FAFCFF;overflow:hidden;display:flex;flex-direction:column}
.stage{height:278px;display:flex;align-items:center;justify-content:center;background:var(--stage,#E8EFF9);border-bottom:1px solid #D4DEED;padding:6px 10px}
.stage>svg{width:100%;height:100%;display:block}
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

const sheetConcepts = [
  { ...concepts[0], html: inlineSynthesisEmblem('s1') },
  { ...concepts[1], html: inlineSynthesisLockup('s2') },
  { ...concepts[2], html: inlineSynthesisLockup('s3', true) },
  { ...concepts[3], html: inlineWordmark(false) },
  { ...concepts[4], html: inlineWordmark(true) },
  { ...concepts[5], html: inlineDotBoardIcon() },
];
const sheetHtml = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><style>${sheetCss}</style></head><body><section class="sheet">
<div class="top"><span class="brand">${brandIcon}diboard</span><span>Логотип-концепция · DIB · версия 2</span></div>
<div class="head"><h2>Digital Information <span>Board.</span></h2><div class="sub"><strong>DIB = Digital Information Board · два оригинальных направления</strong><p>«Синтез»: ячейки данных и живая идея складываются в целое. «Точка-доска»: доска из четырёх ячеек становится точкой над i. Та же идея — своя форма, без буквального цитирования референса.</p></div></div>
<div class="grid">
${sheetConcepts.map((item) => `<article class="card" style="--stage:${item.stage}"><div class="stage">${item.html}</div><div class="meta"><span class="num">${item.id}</span><h3>${item.name}</h3><p>${item.desc}</p><span class="use">${item.use}</span></div></article>`).join('\n')}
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
.hero .lead p{font-size:18px;line-height:1.56;color:#3F4D63;margin:0 0 18px;max-width:58ch}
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
.meta{display:grid;grid-template-columns:auto 1fr auto;column-gap:12px;align-items:start;padding:17px 19px 19px;flex:1}
.num{font-family:"Unbounded";font-weight:600;font-size:13px;color:${BLUE};padding-top:3px}
.meta h2{font-family:"Unbounded";font-weight:600;font-size:19px;letter-spacing:-.02em;line-height:1.2;margin:0 0 6px}
.meta p{grid-column:2/4;margin:0;font-size:14px;line-height:1.48;color:#4C5A70}
.meta .use{grid-column:2/4;margin-top:9px;font-size:11.5px;font-weight:700;letter-spacing:.055em;text-transform:uppercase;color:#35445C}
.tagline-row{grid-column:2/4;margin-top:8px;font-size:11.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:${BLUE}}
.dl{display:inline-flex;gap:5px;text-decoration:none;font:600 12px "Onest",sans-serif;border:1px solid #C6D2E4;background:${WHITE};border-radius:999px;padding:7px 11px;color:${INK};white-space:nowrap;transition:background .16s ease,color .16s ease,border-color .16s ease,transform .12s cubic-bezier(.23,1,.32,1)}
.dl:hover{background:${INK};color:${WHITE};border-color:${INK}}
.dl:active{transform:scale(.97)}
.dl:focus-visible{outline:2px solid ${BLUE};outline-offset:3px}
@media (prefers-reduced-motion: reduce){.dl{transition:none}}
.foot{border-top:1px solid #C6D2E4;padding-top:18px;display:flex;justify-content:space-between;gap:18px;flex-wrap:wrap;font-size:13px;color:#4C5A70}
.foot a{color:${INK}}
.chips{display:flex;gap:11px;align-items:center}
.chips i{display:inline-block;width:12px;height:12px;border-radius:50%;border:1px solid rgba(11,18,32,.16);margin-right:5px;vertical-align:-1px}
@media (max-width:1020px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}.hero{grid-template-columns:1fr;gap:22px}.hero .lead p{max-width:65ch}}
@media (max-width:660px){.wrap{padding:24px 16px}.grid{grid-template-columns:1fr}.top{font-size:10.5px;letter-spacing:.05em}.hero{padding:26px 0 18px}.hero .lead p{font-size:16px}.meta{padding:15px}}
`;
const galleryHtml = `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="description" content="DIB — Digital Information Board: два оригинальных направления логотипа diboard — «Синтез» и «Точка-доска». 6 векторных SVG."><title>DIB — Digital Information Board · версия 2</title><style>${galleryCss}</style></head>
<body><div class="wrap">
<div class="top"><span class="brand">${brandIcon}diboard</span><span>Логотип-концепция · DIB · версия 2</span></div>
<header class="hero">
  <div><h1>Digital<br>Information <span>Board.</span></h1></div>
  <div class="lead"><strong>DIB = Digital Information Board</strong><p>Версия 2. Оставляем смысл «человек + информация», но отказываемся от буквального портрета и печатных дорожек. Два оригинальных направления: «Синтез» и «Точка-доска».</p></div>
</header>
<div class="decode" aria-label="Расшифровка DIB"><div><b>D</b><span>Digital</span><em>Цифровая среда</em></div><div><b>I</b><span>Information</span><em>Данные и смыслы</em></div><div><b>B</b><span>Board</span><em>Доска и пространство</em></div></div>
<div class="bar" style="margin-top:26px"><span>2 направления · 6 концептов · векторные SVG · оригинальная графика</span><span>diboard = DIB + board</span></div>
<main class="grid">
${concepts.map((item) => `<article class="card" style="--stage:${item.stage}"><div class="stage">${item.html}</div><div class="meta"><span class="num">${item.id}</span><h2>${item.name}</h2><div><a class="dl" href="${item.file}" download>SVG ↓</a></div><p>${item.desc}</p><span class="use">${item.use}</span><span class="tagline-row">${item.tag}</span></div></article>`).join('\n')}
</main>
<footer class="foot"><span>«Синтез»: ячейки данных + живая форма = целое. «Точка-доска»: I — Information, её точка — Board. <a href="README.md">Описание идеи</a>.</span><span class="chips"><span><i style="background:${INK}"></i>Чернила</span><span><i style="background:${LIME}"></i>Лайм</span><span><i style="background:${BLUE}"></i>Электрик</span><span><i style="background:${PAPER}"></i>Бумага</span></span></footer>
</div></body></html>
`;
await fs.writeFile(path.join(outDir, 'index.html'), galleryHtml, 'utf8');

// ---------- Рендер листа и превью ----------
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

const gpage = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
await gpage.goto(`file:///${path.join(outDir, 'index.html').replace(/\\/g, '/')}`, { waitUntil: 'load' });
await gpage.evaluate(() => document.fonts.ready);
await gpage.waitForTimeout(350);
await gpage.screenshot({ path: path.join(tmpDir, 'gallery-top.png') });
await sharp(path.join(tmpDir, 'gallery-top.png')).jpeg({ quality: 88 }).toFile(path.join(outDir, 'gallery-preview.jpg'));
await browser.close();
console.log(`Generated DIB v2: ${Object.keys(files).length} SVG files, sheet and gallery in brand/dib-information-board.`);
