// Интеграционная проверка сервиса заявок: форма → HTTP → mock Telegram Bot API.
import { spawn } from 'node:child_process';
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const token = '123456789:AA_testToken_12345678901234567890';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'diboard-lead-test-'));
const children = [];
let failures = 0;
const check = (condition, label) => {
  if (condition) return;
  failures += 1;
  console.error('  FAIL', label);
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const freePort = () => new Promise((resolve, reject) => {
  const srv = net.createServer();
  srv.once('error', reject);
  srv.listen(0, '127.0.0.1', () => {
    const { port } = srv.address();
    srv.close(() => resolve(port));
  });
});

async function startMockTelegram() {
  const state = { messages: [], mode: 'ok' };
  const srv = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      if (req.method === 'POST' && req.url && req.url.endsWith('/sendMessage')) {
        let body = {};
        try { body = JSON.parse(raw); } catch { body = {}; }
        state.messages.push({ url: req.url, body });
        if (state.mode === 'fail') {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, description: 'mock upstream failure' }));
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, result: { message_id: state.messages.length } }));
        return;
      }
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end('{"ok":false}');
    });
  });
  const port = await freePort();
  await new Promise((resolve) => srv.listen(port, '127.0.0.1', resolve));
  return { state, port, close: () => new Promise((resolve) => srv.close(resolve)) };
}

async function startService(env) {
  const port = await freePort();
  const output = [];
  const child = spawn(python, ['-u', path.join(root, 'server', 'lead_service.py')], {
    cwd: root,
    env: {
      ...process.env,
      PYTHONIOENCODING: 'utf-8',
      DIBOARD_LEAD_HOST: '127.0.0.1',
      DIBOARD_LEAD_PORT: String(port),
      DIBOARD_LEAD_ALLOWED_ORIGINS: 'https://diboard.ru',
      DIBOARD_LEAD_RATE_FILE: path.join(tmp, `rate-${port}.json`),
      DIBOARD_LEAD_RATE_SECONDS: '1',
      ...env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', (chunk) => output.push(String(chunk)));
  child.stderr.on('data', (chunk) => output.push(String(chunk)));
  children.push(child);
  const base = `http://127.0.0.1:${port}`;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (child.exitCode !== null) throw new Error(`lead service exited early: ${output.join('').slice(-800)}`);
    try {
      const response = await fetch(`${base}/health`, { signal: AbortSignal.timeout(1000) });
      if (response.ok) return { base, port, child, output };
    } catch { /* still starting */ }
    await sleep(100);
  }
  throw new Error(`lead service did not start: ${output.join('').slice(-800)}`);
}

const validPayload = (overrides = {}) => ({
  name: 'Анна',
  contact: '@anna_dev',
  service: 'Дизайн и брендинг',
  budget: '150–300 тыс. ₽',
  message: 'Нужна айдентика.\nСтрока <b>не тег</b> & детали.',
  consent: true,
  website: '',
  startedAt: Date.now() - 3000,
  page: 'https://diboard.ru/#contact',
  ...overrides,
});

let mock;
let service;
let unconfigured;
try {
  mock = await startMockTelegram();
  service = await startService({
    DIBOARD_TG_TOKEN: token,
    DIBOARD_TG_CHAT_ID: '-1001234567890',
    DIBOARD_TELEGRAM_API_BASE: `http://127.0.0.1:${mock.port}`,
  });
  const post = (payload, headers = {}) => fetch(`${service.base}/api/lead`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://diboard.ru', ...headers },
    body: JSON.stringify(payload),
  });
  const json = async (response) => ({ status: response.status, body: await response.json() });

  const health = await json(await fetch(`${service.base}/health`));
  check(health.status === 200 && health.body.configured === true && health.body.ok === true, 'health reports configured service');

  // 1. Успешная заявка доставляется в Telegram в HTML-формате и без сырого пользовательского HTML.
  const sent = await json(await post(validPayload()));
  check(sent.status === 200 && sent.body.ok === true, `valid lead accepted: ${JSON.stringify(sent)}`);
  check(mock.state.messages.length === 1, 'telegram received exactly one message');
  const message = mock.state.messages[0] || { body: {} };
  check(message.url === `/bot${token}/sendMessage`, 'telegram endpoint uses configured token');
  check(message.body.chat_id === '-1001234567890', 'telegram chat id is passed through');
  check(message.body.parse_mode === 'HTML' && message.body.disable_web_page_preview === true, 'telegram formatting flags');
  const text = String(message.body.text || '');
  check(text.includes('Новая заявка с сайта diboard.ru') && text.includes('Анна') && text.includes('@anna_dev'), 'telegram text includes lead heading and contact');
  check(text.includes('Дизайн и брендинг') && text.includes('150–300 тыс. ₽'), 'telegram text includes service and budget');
  check(text.includes('&lt;b&gt;не тег&lt;/b&gt; &amp; детали'), 'user HTML is escaped');
  check(!text.includes('<b>не тег</b>'), 'raw user HTML is not passed to telegram');
  check(text.includes('МСК') && /\d{2}\.\d{2}\.\d{4}, \d{2}:\d{2} МСК/.test(text), 'telegram text includes timestamp');

  // 2. Honeypot: отвечаем 200, но ничего не отправляем.
  const trap = await json(await post(validPayload({ website: 'https://spam.example' })));
  check(trap.status === 200 && trap.body.ok === true && mock.state.messages.length === 1, 'honeypot is silently discarded');

  // 3. Слишком быстрая отправка отклоняется.
  const tooFast = await json(await post(validPayload({ startedAt: Date.now() })));
  check(tooFast.status === 422 && tooFast.body.code === 'too_fast' && mock.state.messages.length === 1, 'too-fast submit rejected');

  // 4. Серверная валидация не доверяет клиенту.
  const invalid = await json(await post({ name: '', contact: 'bad', service: 'Хакерство', budget: 'миллиард', message: 'коротко', consent: false }));
  check(invalid.status === 422 && invalid.body.code === 'validation', 'invalid payload rejected');
  for (const field of ['name', 'contact', 'service', 'budget', 'message', 'consent']) {
    check(Boolean(invalid.body.errors && invalid.body.errors[field]), `validation error for ${field}`);
  }
  const tooLong = await json(await post(validPayload({ message: 'а'.repeat(3001) })));
  check(tooLong.status === 422 && Boolean(tooLong.body.errors?.message), 'message length limit enforced');

  // 5. CORS/Origin: чужие сайты не могут использовать обработчик как открытый релей.
  const forbidden = await json(await post(validPayload(), { Origin: 'https://evil.example' }));
  check(forbidden.status === 403 && forbidden.body.code === 'forbidden_origin' && mock.state.messages.length === 1, 'foreign origin rejected');

  // 6. Rate limit: сразу после успешной заявки — 429, после паузы снова можно.
  const limited = await post(validPayload());
  check(limited.status === 429 && Number(limited.headers.get('retry-after')) >= 1, 'repeat submit is rate-limited');
  check((await limited.json()).code === 'rate_limited', 'rate limit code');
  check(mock.state.messages.length === 1, 'rate-limited lead is not sent');
  await sleep(1200);
  const afterWait = await json(await post(validPayload({ contact: 'anna@example.com' })));
  check(afterWait.status === 200 && mock.state.messages.length === 2, 'lead accepted after rate-limit window');

  // 7. Ошибка Telegram API: заявка не теряется молча, клиент получает 502.
  mock.state.mode = 'fail';
  await sleep(1200);
  const upstream = await json(await post(validPayload()));
  check(upstream.status === 502 && upstream.body.code === 'telegram_failed', 'telegram failure returns 502');
  mock.state.mode = 'ok';

  // 8. Методы и неизвестные пути.
  const getLead = await fetch(`${service.base}/api/lead`);
  check(getLead.status === 405 && getLead.headers.get('allow') === 'POST', 'GET /api/lead is 405');
  const notFound = await fetch(`${service.base}/unknown`);
  check(notFound.status === 404, 'unknown path is 404');
  await sleep(1200);
  const formEncoded = await fetch(`${service.base}/api/lead`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: 'https://diboard.ru' },
    body: new URLSearchParams({ ...validPayload(), consent: 'on', website: '' }).toString(),
  });
  check(formEncoded.status === 200 && mock.state.messages.length === 4, 'form-urlencoded body is accepted and delivered');

  // 9. Без токена сервис честно отвечает not_configured (фронтенд покажет mailto-fallback).
  unconfigured = await startService({
    DIBOARD_TG_TOKEN: '',
    DIBOARD_TG_CHAT_ID: '',
    DIBOARD_TELEGRAM_API_BASE: `http://127.0.0.1:${mock.port}`,
  });
  const uhealth = await json(await fetch(`${unconfigured.base}/health`));
  check(uhealth.status === 200 && uhealth.body.configured === false, 'unconfigured health');
  const uresp = await json(await fetch(`${unconfigured.base}/api/lead`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://diboard.ru' },
    body: JSON.stringify(validPayload()),
  }));
  check(uresp.status === 503 && uresp.body.code === 'not_configured', 'unconfigured service returns 503 not_configured');

  // 10. Токен не утекает в журнал.
  const logs = [...service.output, ...unconfigured.output].join('');
  check(!logs.includes(token), 'token is not written to logs');
  check(!logs.includes('AA_testToken'), 'token suffix is not written to logs');

  if (failures === 0) {
    console.log('LEAD SERVICE CHECK PASSED', JSON.stringify({ delivered: mock.state.messages.length, checks: 'ok' }));
  } else {
    console.error(`LEAD SERVICE CHECK FAILED: ${failures} issue(s)`);
    process.exitCode = 1;
  }
} catch (error) {
  console.error('LEAD SERVICE CHECK ERROR:', error.message);
  if (service?.output) console.error('service log:', service.output.join('').slice(-1500));
  process.exitCode = 1;
} finally {
  for (const child of children) {
    if (child.exitCode === null) child.kill();
  }
  await sleep(150);
  try { await mock?.close(); } catch { /* ignore */ }
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ }
}
