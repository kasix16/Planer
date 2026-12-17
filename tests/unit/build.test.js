import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build, versionImports, versionHtml, stampServiceWorker, detectVersion } from '../../scripts/build.mjs';

test('versionImports() wersjonuje tylko względne importy .js', () => {
  const src = `import a from './a.js';\nimport { b } from "../x/b.js";\nimport './side.js';\nconst c = await import('./lazy.js');\nimport ext from 'https://cdn/x.js';\nimport('./q.js?x=1');`;
  assert.equal(versionImports(src, 'v1'),
    `import a from './a.js?v=v1';\nimport { b } from "../x/b.js?v=v1";\nimport './side.js?v=v1';\nconst c = await import('./lazy.js?v=v1');\nimport ext from 'https://cdn/x.js';\nimport('./q.js?x=1');`);
});

test('versionHtml() wersjonuje lokalne CSS/JS/manifest, nie rusza zewnętrznych', () => {
  const html = `<link href="css/style.css" rel="stylesheet"><link rel="manifest" href="manifest.webmanifest"><link href="https://fonts.googleapis.com/x.css"><script src="js/main.js" type="module"></script><a href="#budzet">`;
  assert.equal(versionHtml(html, 'abc'),
    `<link href="css/style.css?v=abc" rel="stylesheet"><link rel="manifest" href="manifest.webmanifest?v=abc"><link href="https://fonts.googleapis.com/x.css"><script src="js/main.js?v=abc" type="module"></script><a href="#budzet">`);
});

test('stampServiceWorker() wstawia wersję i listę plików', () => {
  const sw = `const VERSION = 'dev'; // @version\nconst PRECACHE = ['./']; // @precache\n`;
  assert.equal(stampServiceWorker(sw, 'v2', ['./', 'a.js?v=v2']), `const VERSION = "v2"; // @version\nconst PRECACHE = ["./","a.js?v=v2"]; // @precache\n`);
  assert.throws(() => stampServiceWorker('const X = 1;', 'v', []), /znaczników/);
});

test('detectVersion(): skrót commita z CI', () => {
  assert.equal(detectVersion({ GITHUB_SHA: '0123456789abcdef' }), '01234567');
  assert.match(detectVersion({}), /^[0-9a-z]+$/);
});

test('build() tworzy spójną, wersjonowaną kopię frontendu', (t) => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'planer-dist-'));
  t.after(() => fs.rmSync(out, { recursive: true, force: true }));
  const r = build({ out, version: 'test123' });

  const html = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
  assert.match(html, /src="js\/main\.js\?v=test123"/);
  assert.match(html, /href="css\/style\.css\?v=test123"/);

  const main = fs.readFileSync(path.join(out, 'js/main.js'), 'utf8');
  assert.match(main, /from '\.\/app\.js\?v=test123'/);
  assert.doesNotMatch(main, /from '\.\/[^']+\.js'/, 'żaden import nie zostaje bez wersji');

  const sw = fs.readFileSync(path.join(out, 'sw.js'), 'utf8');
  assert.match(sw, /const VERSION = "test123"/);
  assert.ok(r.precache.includes('js/core/sync.js?v=test123'));
  assert.ok(r.precache.includes('index.html'));
  assert.ok(!r.precache.some((p) => p.startsWith('sw.js')), 'service worker nie cache’uje sam siebie');

  // Każdy plik z listy offline istnieje w dist/.
  for (const p of r.precache.filter((x) => x !== './')) assert.ok(fs.existsSync(path.join(out, p.split('?')[0])), p);
  // Każdy import w każdym module wskazuje na istniejący plik.
  for (const p of r.precache.filter((x) => x.startsWith('js/') && !x.startsWith('js/vendor/'))) {
    const file = path.join(out, p.split('?')[0]);
    for (const [, rel] of fs.readFileSync(file, 'utf8').matchAll(/from '([^']+)'/g)) {
      assert.ok(fs.existsSync(path.resolve(path.dirname(file), rel.split('?')[0])), `${p} → ${rel}`);
    }
  }
});
