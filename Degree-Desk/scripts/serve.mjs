import { createServer } from 'node:http';
import { readFile, readFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { publicFiles, root } from './site-files.mjs';

const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml',
};
const routes = new Map(publicFiles.map((file) => [`/${file}`, file]));
routes.set('/', 'index.html');
const config = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8'));
const siteHeaders = Object.fromEntries(config.headers[0].headers.map(({ key, value }) => [key, value]));

export function createPreviewServer() {
  return createServer((req, res) => {
    for (const [key, value] of Object.entries(siteHeaders)) res.setHeader(key, value);
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Method not allowed');
    }
    let path;
    try { path = new URL(req.url, 'http://preview.local').pathname; }
    catch { res.writeHead(400); return res.end(); }
    const file = routes.get(path);
    if (!file) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end(req.method === 'HEAD' ? undefined : 'Not found');
    }
    readFile(join(root, 'site', file), (err, data) => {
      if (err) {
        res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end(req.method === 'HEAD' ? undefined : 'Run npm run build first.');
      }
      res.writeHead(200, { 'Content-Type': mime[extname(file)], 'Content-Length': data.length });
      res.end(req.method === 'HEAD' ? undefined : data);
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const host = process.env.HOST ?? '127.0.0.1';
  const port = Number(process.env.PORT ?? 4173);
  const server = createPreviewServer();
  server.listen(port, host, () => {
    const address = host.includes(':') ? `[${host}]` : host;
    console.log(`Degree Desk: http://${address}:${server.address().port}/`);
  });
}
