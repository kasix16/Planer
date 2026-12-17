// Uruchamia prawdziwą stronę (index.html + store.js + app.js) w jsdom.
// Firebase i Chart.js nie są ładowane — aplikacja działa wtedy w trybie lokalnym.
process.env.TZ = 'Europe/Warsaw';

const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const ROOT = path.join(__dirname, '..', '..', 'frontend');
const HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '');
const STORE_JS = fs.readFileSync(path.join(ROOT, 'js', 'store.js'), 'utf8');
const APP_JS = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
const KEY = 'planer-data-v1';

// Domyślny „dziś”: środa 18.03.2026, 12:00 (tydzień zaczyna się w pon. 16.03).
const DEFAULT_NOW = '2026-03-18T12:00:00';

/**
 * @param {object} [opts]
 * @param {string} [opts.now]      data „dziś” (lokalny czas, format ISO)
 * @param {object|string} [opts.data] zawartość localStorage przed startem
 * @param {boolean} [opts.confirm] co zwraca window.confirm (domyślnie true)
 * @param {string} [opts.hash]     początkowa zakładka, np. 'waga'
 * @param {boolean} [opts.app]     czy ładować app.js (domyślnie true)
 */
function setup(opts = {}) {
  const dom = new JSDOM(HTML, {
    url: 'https://planer.test/' + (opts.hash ? '#' + opts.hash : ''),
    runScripts: 'outside-only',
    pretendToBeVisual: true
  });
  const { window } = dom;
  const fixed = new Date(opts.now || DEFAULT_NOW).getTime();

  window.eval(`(() => {
    const Real = Date;
    class FakeDate extends Real {
      constructor(...a) { if (a.length) super(...a); else super(${fixed}); }
      static now() { return ${fixed}; }
    }
    window.Date = FakeDate;
  })();`);

  const confirms = [];
  window.confirm = (msg) => { confirms.push(msg); return opts.confirm !== false; };
  window.scrollTo = () => {};
  window.HTMLElement.prototype.scrollIntoView = () => {};

  if (opts.data !== undefined) {
    window.localStorage.setItem(KEY, typeof opts.data === 'string' ? opts.data : JSON.stringify(opts.data));
  }

  window.eval(STORE_JS);
  if (opts.app !== false) window.eval(APP_JS);

  const document = window.document;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const text = (el) => (typeof el === 'string' ? $(el) : el).textContent.replace(/\s+/g, ' ').trim();

  const env = {
    dom, window, document, $, $$, text, confirms,
    get Store() { return window.Store; },
    get data() { return window.Store.data; },
    saved() { return JSON.parse(window.localStorage.getItem(KEY) || 'null'); },
    toast() { return text('#toast'); },
    tab(name) { $(`button[data-tab="${name}"]`).click(); },
    act(name, extra = '') {
      const el = $(`[data-act="${name}"]${extra}`);
      if (!el) throw new Error(`Brak przycisku data-act="${name}"${extra}`);
      el.click();
    },
    fill(sel, value) {
      const el = typeof sel === 'string' ? $(sel) : sel;
      if (!el) throw new Error(`Brak pola ${sel}`);
      el.value = value;
    },
    change(sel, value) {
      const el = typeof sel === 'string' ? $(sel) : sel;
      if (!el) throw new Error(`Brak pola ${sel}`);
      if (el.type === 'checkbox') el.checked = value; else el.value = value;
      el.dispatchEvent(new window.Event('change', { bubbles: true }));
    },
    enter(sel) {
      const el = typeof sel === 'string' ? $(sel) : sel;
      el.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    },
    close() { window.close(); }
  };
  return env;
}

// Kopia obiektu z okna jsdom w realm Node (dla assert.deepStrictEqual).
const plain = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

module.exports = { setup, plain, KEY };
