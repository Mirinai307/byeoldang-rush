// Static dev server. Serves index.html plus .mjs/.css/.json files under src/ and data/ only.
// Binds to 127.0.0.1, GET/HEAD only, no directory listing, no path traversal, no outbound network.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const TYPES = { '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.html': 'text/html; charset=utf-8' };
const ALLOWED = /^\/(?:src|data)(?:\/[A-Za-z0-9_-]+)*\/[A-Za-z0-9_.-]+\.(?:mjs|css|json)$/;
const ASSET_TYPES = { '.png': 'image/png', '.gif': 'image/gif', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.md': 'text/plain; charset=utf-8' };
const ASSETS = /^\/assets(?:\/[A-Za-z0-9 _()-]+)*\/[A-Za-z0-9 _().-]+\.(?:png|gif|ogg|mp3|md)$/;

export function resolveAsset(rawUrl) {
  const pathname = (rawUrl ?? '').split(/[?#]/)[0];
  if (pathname === '/' || pathname === '/index.html') return ['index.html', TYPES['.html']];
  if (pathname.startsWith('/assets/')) {
    let decoded; try { decoded = decodeURIComponent(pathname); } catch { return null; }
    if (!ASSETS.test(decoded) || decoded.includes('..')) return null;
    return [decoded.slice(1), ASSET_TYPES[decoded.slice(decoded.lastIndexOf('.'))]];
  }
  if (!ALLOWED.test(pathname) || pathname.includes('..')) return null; // exact pattern: no %-escapes, no backslashes, no dot segments
  const ext = pathname.slice(pathname.lastIndexOf('.'));
  return [pathname.slice(1), TYPES[ext]];
}

export function createAppServer() {
  return http.createServer(async (req, res) => {
    const headers = { 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' };
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { ...headers, Allow: 'GET, HEAD' }).end('Method Not Allowed');
      return;
    }
    const asset = resolveAsset(req.url);
    if (!asset) { res.writeHead(404, headers).end('Not Found'); return; }
    try {
      const body = await readFile(ROOT + asset[0]);
      res.writeHead(200, { ...headers, 'Content-Type': asset[1] });
      res.end(req.method === 'HEAD' ? undefined : body);
    } catch {
      res.writeHead(404, headers).end('Not Found');
    }
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.env.PORT) || 4173;
  createAppServer().listen(port, '127.0.0.1', () => {
    console.log(`http://127.0.0.1:${port}/ (stop: Ctrl+C)`);
  });
}
