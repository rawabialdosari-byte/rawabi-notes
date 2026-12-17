// Builds the static site into dist/ for Netlify: copies ONLY the files the app
// serves (pages, styles, scripts, images), so server code, package files and
// docs are never published. No dependencies; run with `npm run build`.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = path.join(ROOT, 'dist');
const FILES = ['favicon.svg', '_redirects'];
const DIRS = ['css', 'js', 'assets'];

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
let count = 0;
const copy = (rel) => { fs.cpSync(path.join(ROOT, rel), path.join(OUT, rel), { recursive: true }); count++; };
for (const f of fs.readdirSync(ROOT)) if (f.endsWith('.html')) copy(f);
FILES.forEach(copy);
DIRS.forEach(copy);
console.log(`dist/ ready: ${count} entries (${fs.readdirSync(OUT).join(', ')})`);
