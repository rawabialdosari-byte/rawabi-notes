/* ============================================================================
 * Rawabi Notes — local development server
 * ----------------------------------------------------------------------------
 * Serves the static site and the AI endpoint (/api/ai) from one origin, with
 * no dependencies beyond the Anthropic SDK. Mirrors the Netlify deployment.
 *
 *   npm install
 *   cp .env.example .env      # then put your ANTHROPIC_API_KEY in .env
 *   npm start                 # http://localhost:5500
 * ========================================================================== */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));

// Load .env from the project folder (next to this file, whatever the current
// directory). Tolerates BOM / UTF-16 files and spaces; non-empty real environment
// variables take priority. RAWABI_ENV_FILE points elsewhere (used by tests).
const { loadEnvFile, watchEnvFile } = await import('./server/env.mjs');
const envFile = process.env.RAWABI_ENV_FILE || path.join(ROOT, '.env');
const envResult = loadEnvFile(envFile);
if (envResult.error) console.warn('Could not read .env:', envResult.error);

// Import after .env is loaded so the handler sees the configuration.
const { handleAiRequest } = await import('./server/ai-handler.mjs');

const PORT = parseInt(process.env.PORT || '5500', 10);
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.md': 'text/plain; charset=utf-8', '.webp': 'image/webp',
};
// Serve exactly what scripts/build.mjs publishes to dist/ (pages, css, js, assets,
// favicon) — never server code, secrets, package files or docs.
const ALLOWED = /^\/([^/]+\.html|favicon\.svg|(css|js|assets)\/.+)$/i;

// Same security headers as production: read from the [[headers]] for = "/*"
// block in netlify.toml, so local and Netlify can't drift apart.
const PAGE_HEADERS = (() => {
  try {
    const toml = fs.readFileSync(path.join(ROOT, 'netlify.toml'), 'utf8');
    const block = toml.split('[[headers]]').find((b) => /for\s*=\s*"\/\*"/.test(b)) || '';
    const values = block.split('[headers.values]')[1] || '';
    return Object.fromEntries([...values.matchAll(/^\s*([A-Za-z-]+)\s*=\s*"([^"]*)"\s*$/gm)].map((m) => [m[1], m[2]]));
  } catch (_) { return {}; }
})();

// Request bodies are read up front (like Netlify, which buffers them), capped
// so a huge upload is refused without being held in memory.
const MAX_BODY = 1_000_000;
function readRequestBody(req) {
  return new Promise((resolve) => {
    const chunks = []; let size = 0, over = false;
    req.on('data', (c) => { if (over) return; size += c.length; if (size > MAX_BODY) { over = true; chunks.length = 0; } else chunks.push(c); });
    req.on('end', () => resolve(over ? null : Buffer.concat(chunks)));
    req.on('error', () => resolve(null));
  });
}

async function serveApi(req, res) {
  const url = `http://${req.headers.host || 'localhost'}${req.url}`;
  const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
  const buf = hasBody ? await readRequestBody(req) : null;
  if (hasBody && buf === null) {
    res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({ error: { code: 'too_large', message: 'The request is too large. Try a shorter note or fewer notes.' } }));
  }
  const request = new Request(url, { method: req.method, headers: req.headers, body: hasBody ? buf : undefined });
  let response;
  try {
    response = await handleAiRequest(request, { clientIp: req.socket.remoteAddress });
  } catch (err) {
    console.error('[ai] unhandled error:', err);
    response = new Response(JSON.stringify({ error: { code: 'internal_error', message: 'Unexpected server error.' } }), { status: 500, headers: { 'Content-Type': 'application/json' } });
  }
  res.writeHead(response.status, Object.fromEntries(response.headers));
  if (!response.body) return res.end();
  const nodeStream = Readable.fromWeb(response.body);
  // If the browser disconnects (e.g. the user pressed Stop), cancel the upstream stream.
  res.on('close', () => { if (!res.writableFinished) nodeStream.destroy(); });
  nodeStream.on('error', () => res.end());
  nodeStream.pipe(res);
}

function serveStatic(req, res) {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (_) { pathname = '/'; }
  if (pathname === '/') pathname = '/index.html';
  const file = path.normalize(path.join(ROOT, pathname));
  const send404 = () => {
    res.writeHead(404, { ...PAGE_HEADERS, 'Content-Type': MIME['.html'] });
    fs.createReadStream(path.join(ROOT, '404.html')).pipe(res);
  };
  if (!file.startsWith(ROOT + path.sep) || !ALLOWED.test(pathname) || pathname.includes("..")) return send404();
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send404();
    res.writeHead(200, { ...PAGE_HEADERS, 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  });
}

// Retired account pages (the app is open access) — mirrors _redirects.
const LEGACY = new Set(['/login.html', '/register.html', '/forgot-password.html', '/profile.html']);

http.createServer((req, res) => {
  if (req.url === '/api/ai' || req.url.startsWith('/api/ai?')) return void serveApi(req, res);
  if (LEGACY.has(req.url.split('?')[0])) { res.writeHead(301, { Location: '/dashboard.html' }); return res.end(); }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  serveStatic(req, res);
}).listen(PORT, () => {
  console.log(`Rawabi Notes running at http://localhost:${PORT}`);
  console.log(keyStatus());
  // Adding or changing the key in .env takes effect without a restart.
  watchEnvFile(envFile, (r) => console.log('.env changed — ' + (r.error ? 'could not read it: ' + r.error : keyStatus())));
});

function keyStatus() {
  const v = (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || '').trim();
  if (!v) return `AI assistant: NOT configured — no ANTHROPIC_API_KEY. Copy .env.example to ${envFile} and set it.`;
  if (/your[-_ ]?(api[-_ ]?)?key|placeholder|changeme/i.test(v)) return `AI assistant: NOT configured — ANTHROPIC_API_KEY in ${envFile} is still the example placeholder.`;
  return 'AI assistant: API key found (it is checked with Anthropic when the AI page opens).';
}
