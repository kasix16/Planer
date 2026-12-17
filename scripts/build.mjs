// Przygotowuje frontend do wdrożenia: kopiuje frontend/ do dist/ i automatycznie wersjonuje pliki.
// - każdy odnośnik do CSS/JS (także importy między modułami) dostaje ?v=<wersja>,
//   więc po wdrożeniu przeglądarka nie użyje starej kopii z cache,
// - sw.js dostaje tę samą wersję i listę plików do trybu offline.
// Wersja = skrót commita (GITHUB_SHA w CI) albo znacznik czasu.
//
// Użycie: node scripts/build.mjs [katalog_wyjściowy]
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKIP = new Set(['.DS_Store']);

export function detectVersion(env = process.env) {
  if (env.GITHUB_SHA) return env.GITHUB_SHA.slice(0, 8);
  try { return execSync('git rev-parse --short=8 HEAD', { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { /* brak gita */ }
  return Date.now().toString(36);
}

function walk(dir, base = dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (SKIP.has(e.name)) return [];
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p, base) : [path.relative(base, p).split(path.sep).join('/')];
  });
}

const withV = (url, v) => `${url}${url.includes('?') ? '&' : '?'}v=${v}`;

/** Dopisuje ?v= do względnych importów modułów ES. */
export function versionImports(code, v) {
  return code.replace(/(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])(\.{1,2}\/[^'"?]+\.js)\2/g, (m, pre, q, url) => `${pre}${q}${withV(url, v)}${q}`);
}

/** Dopisuje ?v= do lokalnych CSS/JS/manifestu/ikony w index.html. */
export function versionHtml(html, v) {
  return html.replace(/(\s(?:src|href)=)(["'])(?!https?:|\/\/|data:|#)([^"'?]+\.(?:js|css|webmanifest|svg))\2/g, (m, attr, q, url) => `${attr}${q}${withV(url, v)}${q}`);
}

/** Wstawia wersję i listę plików do sw.js. */
export function stampServiceWorker(code, v, precache) {
  const out = code
    .replace(/^const VERSION = .*\/\/ @version$/m, `const VERSION = ${JSON.stringify(v)}; // @version`)
    .replace(/^const PRECACHE = .*\/\/ @precache$/m, `const PRECACHE = ${JSON.stringify(precache)}; // @precache`);
  if (!out.includes(`const VERSION = ${JSON.stringify(v)}`) || !out.includes('// @precache')) throw new Error('sw.js: nie znaleziono znaczników @version/@precache');
  return out;
}

export function build({ src = path.join(ROOT, 'frontend'), out = path.join(ROOT, 'dist'), version = detectVersion() } = {}) {
  fs.rmSync(out, { recursive: true, force: true });
  const files = walk(src);
  const precache = ['./'];
  for (const rel of files) {
    const from = path.join(src, rel), to = path.join(out, rel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    if (rel === 'sw.js') continue; // na końcu, gdy znamy listę plików
    if (rel === 'index.html') {
      fs.writeFileSync(to, versionHtml(fs.readFileSync(from, 'utf8'), version));
      precache.push('index.html');
    } else if (rel.endsWith('.js')) {
      fs.writeFileSync(to, rel.startsWith('js/vendor/') ? fs.readFileSync(from) : versionImports(fs.readFileSync(from, 'utf8'), version));
      precache.push(withV(rel, version));
    } else {
      fs.copyFileSync(from, to);
      precache.push(/\.(css|webmanifest|svg)$/.test(rel) ? withV(rel, version) : rel);
    }
  }
  const swSrc = path.join(src, 'sw.js');
  if (fs.existsSync(swSrc)) fs.writeFileSync(path.join(out, 'sw.js'), stampServiceWorker(fs.readFileSync(swSrc, 'utf8'), version, precache));
  return { version, files: files.length, precache };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = process.argv[2] ? path.resolve(process.argv[2]) : undefined;
  const r = build({ out });
  console.log(`Zbudowano dist/ — wersja ${r.version}, ${r.files} plików, ${r.precache.length} w cache offline.`);
}
