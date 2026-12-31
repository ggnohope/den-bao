// Small local server for dist/: node tools/serve.mjs [port]
import fs from 'node:fs';
import http from 'node:http';

const port = +(process.argv[2] || process.env.PORT || 8080);
http.createServer((req, res) => {
  if (new URL(req.url, 'http://x').pathname !== '/') { res.writeHead(404).end('Not found'); return; }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' });
  fs.createReadStream(new URL('../dist/index.html', import.meta.url)).pipe(res);
}).listen(port, () => console.log(`http://localhost:${port}`));
