// Serves the page and the game's one socket, /ws. Needs `npm run build` first.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import { gzipSync } from 'node:zlib';
import { WebSocketServer } from 'ws';
import { Lobby } from './lobby.mjs';

const port = +(process.env.PORT || 8080);
// The same page works from a file, without friends; the mark tells it that a server is here.
const page = Buffer.from(fs.readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8').replace('<html lang="vi">', '<html lang="vi" data-online="1">'));
const zipped = gzipSync(page, { level: 9 }), etag = `"${createHash('sha256').update(page).digest('base64url').slice(0, 20)}"`;

const server = http.createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  if (pathname !== '/' || !['GET', 'HEAD'].includes(req.method)) { res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found'); return; }
  const head = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', etag, vary: 'accept-encoding' };
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, head).end(); return; }
  const gzip = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  res.writeHead(200, gzip ? { ...head, 'content-encoding': 'gzip' } : head).end(req.method === 'HEAD' ? undefined : gzip ? zipped : page);
});

const lobby = new Lobby(), sockets = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });
sockets.on('connection', ws => {
  const conn = { send: m => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(m)); }, close: () => ws.close(), get open() { return ws.readyState === ws.OPEN; } };
  let alive = true, budget = 40; // messages, refilled ten a second
  ws.on('pong', () => { alive = true; });
  ws.on('message', data => {
    if (--budget < 0) return ws.close(1008, 'too many messages');
    let m;
    try { m = JSON.parse(data); } catch { m = null; }
    try { lobby.message(conn, m); } catch (e) { console.error(e); conn.send({ t: 'error', code: 'bad_message' }); }
  });
  const beat = setInterval(() => { if (!alive) return ws.terminate(); alive = false; ws.ping(); }, 25_000), refill = setInterval(() => { budget = Math.min(40, budget + 10); }, 1000);
  ws.on('close', () => { clearInterval(beat); clearInterval(refill); lobby.close(conn); });
  ws.on('error', () => ws.terminate());
});
setInterval(() => lobby.tick(), 200);
setInterval(() => lobby.sweep(), 600_000);
server.listen(port, () => console.log(`http://localhost:${port}`));
