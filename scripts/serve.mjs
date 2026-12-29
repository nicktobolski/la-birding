// Local preview that applies the same clean URLs and headers as vercel.json.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../site', import.meta.url));
const config = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url)));
const headers = Object.fromEntries(config.headers[0].headers.map(h => [h.key, h.value]));
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png' };
const port = Number(process.env.PORT ?? 4173);

createServer(async (req, res) => {
  let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path === '/') path = '/index.html';
  else if (!extname(path)) path += '.html';
  const file = normalize(join(root, path));
  try {
    if (!file.startsWith(root + sep)) throw new Error('outside site');
    const body = await readFile(file);
    res.writeHead(200, { ...headers, 'Content-Type': types[extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404, headers).end('Not found');
  }
}).listen(port, () => console.log(`http://localhost:${port}`));
