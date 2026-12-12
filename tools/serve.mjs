import { createServer } from 'node:http';
import { readFile, stat, mkdir, writeFile } from 'node:fs/promises';
import { join, normalize, extname } from 'node:path';

const ROOT = join(import.meta.dirname, '..', 'public');
const LOGS = join(import.meta.dirname, '..', 'logs');
const PORT = Number(process.env.PORT || 5173);
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
};

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    // 本局日志落盘：POST /log  { name, text }
    if (req.method === 'POST' && url.pathname === '/log') {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      const name = String(data.name || 'run').replace(/[^\w.-]/g, '_').slice(0, 80);
      await mkdir(LOGS, { recursive: true });
      await writeFile(join(LOGS, name + '.txt'), String(data.text || ''), 'utf8');
      res.writeHead(200, { 'Content-Type': 'application/json' }).end('{"ok":true}');
      return;
    }
    let rel = decodeURIComponent(url.pathname);
    if (rel.endsWith('/')) rel += 'index.html';
    const file = join(ROOT, normalize(rel).replace(/^(\.\.[/\\])+/, ''));
    if (!file.startsWith(ROOT)) { res.writeHead(403).end('forbidden'); return; }
    const st = await stat(file);
    if (!st.isFile()) throw new Error('not a file');
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('404');
  }
}).listen(PORT, () => console.log(`破砖深渊 → http://localhost:${PORT}`));