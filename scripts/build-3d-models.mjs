import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { KHRONOS_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, quantize } from '@gltf-transform/functions';

const root = process.cwd();
const tmpDir = path.join(root, '.tmp-3d');
const modelsDir = path.join(root, 'assets', 'models');
const rendersDir = path.join(root, 'assets', '3d');
await fs.mkdir(tmpDir, { recursive: true });
await fs.mkdir(modelsDir, { recursive: true });
await fs.mkdir(rendersDir, { recursive: true });

const bundlePath = path.join(tmpDir, 'build-entry.bundle.js');
await build({
  entryPoints: [path.join(root, 'src', 'three', 'build-entry.js')],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2020',
  outfile: bundlePath,
  logLevel: 'info',
});

const port = 4191;
const server = spawn(process.execPath, ['scripts/serve.mjs', String(port)], { cwd: root, stdio: 'ignore' });
await new Promise((resolve) => setTimeout(resolve, 700));

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader', '--force-color-profile=srgb'],
});

let failed = false;
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.log('PAGE ERROR:', msg.text());
  });
  page.on('pageerror', (error) => console.log('PAGE EXCEPTION:', error.message));
  await page.goto(`http://127.0.0.1:${port}/src/three/generate.html`, { waitUntil: 'networkidle' });
  await page.addScriptTag({ path: bundlePath });
  const result = await page.evaluate(async () => {
    if (!window.ThreeStudio) throw new Error('Бандл генератора не загрузился');
    return window.ThreeStudio.generateAll();
  });

  if (result.errors?.length) {
    console.log('GENERATION ERRORS:\n' + result.errors.join('\n'));
    failed = true;
  }

  for (const model of result.models || []) {
    const buffer = Buffer.from(model.base64, 'base64');
    const file = path.join(modelsDir, model.file);
    await fs.writeFile(file, buffer);
    const rawSize = buffer.length;
    // Оптимизация для веба: дедупликация, очистка и квантизация атрибутов.
    const io = new NodeIO().registerExtensions(KHRONOS_EXTENSIONS);
    const document = await io.read(file);
    await document.transform(dedup(), prune(), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }));
    await io.write(file, document);
    const optimizedSize = (await fs.stat(file)).size;
    console.log(
      `model ${model.slug}: ${(rawSize / 1024).toFixed(1)} → ${(optimizedSize / 1024).toFixed(1)} KB, ${model.triangles} triangles`,
    );
  }

  for (const poster of result.posters || []) {
    const buffer = Buffer.from(poster.dataUrl.split(',')[1], 'base64');
    const file = path.join(rendersDir, poster.file);
    await sharp(buffer).webp({ quality: 88, effort: 6, alphaQuality: 95 }).toFile(file);
    console.log(`poster ${poster.slug}: ${(await fs.stat(file)).size / 1024} KB`);
  }

  for (const coffee of result.coffee || []) {
    const buffer = Buffer.from(coffee.dataUrl.split(',')[1], 'base64');
    const file = path.join(rendersDir, `coffee-${coffee.id}.webp`);
    await sharp(buffer).webp({ quality: 88, effort: 6, alphaQuality: 95 }).toFile(file);
    console.log(`coffee render ${coffee.id}: ${((await fs.stat(file)).size / 1024).toFixed(1)} KB`);
  }
} finally {
  await browser.close();
  server.kill();
}

if (failed) process.exitCode = 1;
