import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const root = process.cwd();
const outDir = path.join(root, 'assets', 'cases');
await fs.mkdir(outDir, { recursive: true });

const slugs = process.argv.slice(2).length
  ? process.argv.slice(2)
  : ['lesnaya-12', 'pulse', 'par', 'orbita', 'nit', 'smena'];

const chromePath = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({
  executablePath: chromePath,
  headless: true,
  args: ['--force-color-profile=srgb', '--hide-scrollbars', '--disable-lcd-text'],
});

async function settle(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      Array.from(document.images).map((img) =>
        img.complete ? Promise.resolve() : new Promise((resolve) => {
          img.addEventListener('load', resolve, { once: true });
          img.addEventListener('error', resolve, { once: true });
        }),
      ),
    );
  });
  await page.waitForTimeout(180);
}

async function saveWebp(buffer, file, width) {
  await sharp(buffer)
    .resize({ width })
    .webp({ quality: 84, effort: 5 })
    .toFile(file);
}

for (const slug of slugs) {
  const url = pathToFileURL(path.join(root, 'mockups', `${slug}.html`)).href;

  const desktop = await browser.newContext({
    viewport: { width: 1440, height: 1024 },
    deviceScaleFactor: 1,
  });
  const page = await desktop.newPage();
  await page.goto(url, { waitUntil: 'networkidle' });
  await settle(page);

  const cover = await page.locator('#cover').screenshot({ type: 'png' });
  await saveWebp(cover, path.join(outDir, `${slug}-cover.webp`), 1440);

  const detail = await page.locator('#detail').screenshot({ type: 'png' });
  await saveWebp(detail, path.join(outDir, `${slug}-detail.webp`), 1440);
  await desktop.close();

  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const mpage = await mobile.newPage();
  await mpage.goto(url, { waitUntil: 'networkidle' });
  await settle(mpage);
  const mshot = await mpage.screenshot({ type: 'png' });
  await saveWebp(mshot, path.join(outDir, `${slug}-mobile.webp`), 780);
  await mobile.close();
  console.log(`captured ${slug}`);
}

await browser.close();
