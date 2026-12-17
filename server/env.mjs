/* ============================================================================
 * Rawabi Notes — .env loading for the local server (server side only)
 * ----------------------------------------------------------------------------
 * Netlify reads environment variables from the site settings; this file is only
 * for `npm start`. It is deliberately forgiving about how `.env` was saved:
 *
 *   - UTF-8 with or without a byte-order mark, or UTF-16 (Windows "Unicode")
 *   - spaces around `=` and around quoted values
 *   - a variable that exists in the shell but is EMPTY is filled from .env
 *     (a non-empty shell value always wins)
 *
 * watchEnvFile() re-reads the file when it changes, so adding the API key does
 * not require restarting the server. Values are never logged.
 * ========================================================================== */
import fs from 'node:fs';
import { parseEnv } from 'node:util';

// Keys this module set from .env (so a later edit can update or remove them).
const fromFile = new Set();

function decode(buf) {
  if (buf[0] === 0xff && buf[1] === 0xfe) return buf.subarray(2).toString('utf16le');
  if (buf[0] === 0xfe && buf[1] === 0xff) { const b = Buffer.from(buf.subarray(2)); b.swap16(); return b.toString('utf16le'); }
  const s = buf.toString('utf8');
  return s.charCodeAt(0) === 0xfeff ? s.slice(1) : s;
}

/** Reads `file` and applies it to process.env. Returns { found, keys, error }. */
export function loadEnvFile(file) {
  let text;
  try { text = decode(fs.readFileSync(file)); }
  catch (e) {
    if (e.code === 'ENOENT') { for (const k of fromFile) delete process.env[k]; fromFile.clear(); return { found: false, keys: [] }; }
    return { found: true, keys: [], error: e.message };
  }
  let parsed;
  // Normalize line endings, then allow spaces around "=" (only spaces/tabs: in
  // multiline mode "^" also matches after "\r", so \s* would eat line breaks).
  try { parsed = parseEnv(text.replace(/\r\n?/g, '\n').replace(/^[ \t]*([A-Za-z_][A-Za-z0-9_]*)[ \t]*=[ \t]*/gm, '$1=')); }
  catch (e) { return { found: true, keys: [], error: e.message }; }
  const keys = [];
  for (const [k, raw] of Object.entries(parsed)) {
    const v = String(raw).trim();
    const shell = process.env[k];
    // Real (non-empty) environment variables take priority over .env.
    if (shell != null && shell.trim() !== '' && !fromFile.has(k)) continue;
    process.env[k] = v; fromFile.add(k); keys.push(k);
  }
  // Variables removed from .env since the last read.
  for (const k of [...fromFile]) if (!(k in parsed)) { delete process.env[k]; fromFile.delete(k); }
  return { found: true, keys };
}

/** Re-reads the file whenever it is created, changed or deleted. */
export function watchEnvFile(file, onChange) {
  let last = '';
  const check = () => {
    let sig = '';
    try { const st = fs.statSync(file); sig = st.mtimeMs + ':' + st.size; } catch (_) { sig = 'missing'; }
    if (sig === last) return;
    const first = last === '';
    last = sig;
    if (!first) onChange(loadEnvFile(file));
  };
  check();
  const timer = setInterval(check, 1000);
  timer.unref();
  return () => clearInterval(timer);
}
