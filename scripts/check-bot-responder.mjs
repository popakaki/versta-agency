// Проверка ответчика команд @diboard_bot через mock Telegram Bot API.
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
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'diboard-bot-test-'));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const freePort = () => new Promise((resolve, reject) => {
  const srv = net.createServer();
  srv.once('error', reject);
  srv.listen(0, '127.0.0.1', () => { const { port } = srv.address(); srv.close(() => resolve(port)); });
});
const updates = [
  { update_id: 1, message: { message_id: 1, from: { id: 100, is_bot: false }, chat: { id: 100, type: 'private' }, text: '/start' } },
  { update_id: 2, message: { message_id: 2, from: { id: 100, is_bot: false }, chat: { id: 100, type: 'private' }, text: '/site' } },
  { update_id: 3, message: { message_id: 3, from: { id: 100, is_bot: false }, chat: { id: 100, type: 'private' }, text: '/contact' } },
  { update_id: 4, message: { message_id: 4, from: { id: 100, is_bot: false }, chat: { id: 100, type: 'private' }, text: '/help' } },
  { update_id: 5, message: { message_id: 5, from: { id: 100, is_bot: false }, chat: { id: 100, type: 'private' }, text: 'Здравствуйте, хочу сайт' } },
  { update_id: 6, message: { message_id: 6, from: { id: 100, is_bot: false }, chat: { id: 100, type: 'private' }, text: '/unknown' } },
  { update_id: 7, message: { message_id: 7, from: { id: 200, is_bot: false }, chat: { id: -200, type: 'group', title: 'Тестовая группа' }, text: 'просто разговор в группе' } },
  { update_id: 8, message: { message_id: 8, from: { id: 200, is_bot: false }, chat: { id: -200, type: 'group', title: 'Тестовая группа' }, text: '/help@diboard_bot' } },
  { update_id: 9, message: { message_id: 9, from: { id: 300, is_bot: true }, chat: { id: 100, type: 'private' }, text: '/start' } },
];
let offset = 0;
const sent = [];
const configCalls = [];
const server = http.createServer((req, res) => {
  let raw = '';
  req.on('data', (chunk) => { raw += chunk; });
  req.on('end', () => {
    let body = {};
    try { body = raw ? JSON.parse(raw) : {}; } catch { body = {}; }
    const method = String(req.url || '').split('/').pop();
    let result = true;
    if (method === 'getMe') result = { id: 123456789, is_bot: true, username: 'diboard_bot' };
    else if (method === 'getUpdates') {
      offset = Number(body.offset || 0);
      result = updates.filter((u) => u.update_id >= offset);
      if (!result.length) { setTimeout(() => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: true, result: [] })); }, 30); return; }
    } else if (method === 'sendMessage') sent.push(body);
    else if (method === 'setMyCommands' || method === 'setChatMenuButton') configCalls.push({ method, body });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, result }));
  });
});
const port = await freePort();
await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
const child = spawn(python, ['-u', path.join(root, 'server', 'bot_responder.py')], {
  cwd: root,
  env: { ...process.env, PYTHONIOENCODING: 'utf-8', DIBOARD_TG_TOKEN: token, DIBOARD_TELEGRAM_API_BASE: `http://127.0.0.1:${port}`, DIBOARD_BOT_STATE_FILE: path.join(tmp, 'offset.json') },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let output = '';
child.stdout.on('data', (chunk) => { output += String(chunk); });
child.stderr.on('data', (chunk) => { output += String(chunk); });
let failures = 0;
const check = (condition, label) => { if (!condition) { failures += 1; console.error('  FAIL', label); } };
try {
  for (let i = 0; i < 80 && sent.length < 7; i += 1) await sleep(100);
  await sleep(200);
  const byText = (part) => sent.find((item) => String(item.text || '').includes(part));
  check(sent.length === 7, `expected 7 replies, got ${sent.length}`);
  const welcome = byText('Здравствуйте! Это официальный бот diboard');
  check(welcome && welcome.chat_id === 100 && welcome.reply_markup?.inline_keyboard?.some((row) => row.some((b) => b.url === 'https://diboard.ru/')), 'start welcome + site button');
  check(welcome && welcome.reply_markup?.inline_keyboard?.some((row) => row.some((b) => b.url === 'https://diboard.ru/#contact')), 'start contact button');
  check(sent.some((item) => item.text.includes('Сайт diboard: https://diboard.ru/') && item.reply_markup?.inline_keyboard), 'site reply');
  check(sent.some((item) => item.text.includes('Обсудить проект можно на сайте') && item.text.includes('hello@diboard.ru')), 'contact reply');
  check(sent.some((item) => item.text.includes('• /start — меню и ссылки')), 'help reply');
  check(sent.some((item) => item.text.startsWith('Я бот diboard') && item.chat_id === 100), 'fallback for free-form private text');
  check(sent.filter((item) => item.chat_id === -200).length === 1, 'group: only addressed command gets a reply');
  check(sent.some((item) => item.chat_id === -200 && item.text.includes('• /start — меню и ссылки')), 'group /help@diboard_bot is answered');
  check(sent.every((item) => item.chat_id !== 300), 'messages from bots are ignored');
  check(configCalls.some((c) => c.method === 'setMyCommands' && c.body.commands?.length === 4), 'command menu is registered (4 commands)');
  check(configCalls.some((c) => c.method === 'setChatMenuButton' && c.body.menu_button?.type === 'commands'), 'menu button set to commands');
  check(!output.includes(token), 'token is not logged');
  const state = JSON.parse(fs.readFileSync(path.join(tmp, 'offset.json'), 'utf8'));
  check(state.offset === 10, `offset persisted (expected 10, got ${state.offset})`);
  if (failures === 0) console.log('BOT RESPONDER CHECK PASSED', JSON.stringify({ replies: sent.length, commands: 4 }));
  else { console.error(`BOT RESPONDER CHECK FAILED: ${failures} issue(s)`); process.exitCode = 1; }
} catch (error) {
  console.error('BOT RESPONDER CHECK ERROR:', error.message.slice(0, 200));
  process.exitCode = 1;
} finally {
  child.kill();
  await sleep(150);
  server.close();
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ }
}
