// Uruchamia prawdziwą stronę (index.html + moduły z frontend/js) w jsdom.
// Firebase i Chart.js nie są ładowane — aplikacja działa wtedy w trybie lokalnym.
process.env.TZ = 'Europe/Warsaw';

import fs from 'node:fs';
import { JSDOM } from 'jsdom';
import { createStore, KEY } from '../../frontend/js/core/store.js';
import { createApp } from '../../frontend/js/app.js';

export { KEY };

const HTML = fs.readFileSync(new URL('../../frontend/index.html', import.meta.url), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '');

// Domyślny „dziś”: środa 18.03.2026, 12:00 (tydzień zaczyna się w pon. 16.03).
export const DEFAULT_NOW = '2026-03-18T12:00:00';

/** Kopia obiektu w zwykły JSON (do porównań w assert.deepEqual). */
export const plain = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

/**
 * @param {object} [opts]
 * @param {string} [opts.now]       data „dziś” (lokalny czas, format ISO)
 * @param {object|string} [opts.data] zawartość localStorage przed startem
 * @param {boolean} [opts.confirm]  co zwraca window.confirm (domyślnie true)
 * @param {string|null} [opts.prompt] co zwraca window.prompt
 * @param {string} [opts.hash]      początkowa zakładka, np. 'waga'
 * @param {boolean} [opts.app]      czy uruchamiać interfejs (domyślnie true)
 * @param {Function} [opts.Chart]  atrapa Chart.js (window.Chart)
 */
export function setup(opts = {}) {
  const dom = new JSDOM(HTML, { url: 'https://planer.test/' + (opts.hash ? '#' + opts.hash : ''), pretendToBeVisual: true });
  const { window } = dom;
  const now = new Date(opts.now || DEFAULT_NOW);
  let clockMs = now.getTime();

  const confirms = [], prompts = [];
  window.confirm = (msg) => { confirms.push(msg); return opts.confirm !== false; };
  window.prompt = (msg, def) => { prompts.push([msg, def]); return opts.prompt === undefined ? null : opts.prompt; };
  window.scrollTo = () => {};
  if (opts.Chart) window.Chart = opts.Chart;
  window.HTMLElement.prototype.scrollIntoView = () => {};

  if (opts.data !== undefined) window.localStorage.setItem(KEY, typeof opts.data === 'string' ? opts.data : JSON.stringify(opts.data));

  const store = createStore({ storage: window.localStorage, clock: () => clockMs });
  const ctx = opts.app === false ? null : createApp(window, store, { now });

  const document = window.document;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const text = (el) => (typeof el === 'string' ? $(el) : el).textContent.replace(/\s+/g, ' ').trim();
  const field = (sel) => { const el = typeof sel === 'string' ? $(sel) : sel; if (!el) throw new Error(`Brak pola ${sel}`); return el; };

  return {
    dom, window, document, store, ctx, $, $$, text, confirms, prompts,
    get Store() { return store; },
    get data() { return store.data; },
    /** Przesuwa zegar zapisu (znaczniki zmian) o ms. */
    tick(ms = 1000) { clockMs += ms; },
    saved() { return JSON.parse(window.localStorage.getItem(KEY) || 'null'); },
    toast() { return text('#toast'); },
    tab(name) { $(`button[data-tab="${name}"]`).click(); },
    act(name, extra = '') {
      const el = $(`[data-act="${name}"]${extra}`);
      if (!el) throw new Error(`Brak przycisku data-act="${name}"${extra}`);
      el.click();
    },
    fill(sel, value) { field(sel).value = value; },
    change(sel, value) {
      const el = field(sel);
      if (el.type === 'checkbox') el.checked = value; else el.value = value;
      el.dispatchEvent(new window.Event('change', { bubbles: true }));
    },
    enter(sel) { field(sel).dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); },
    key(k) { document.dispatchEvent(new window.KeyboardEvent('keydown', { key: k, bubbles: true })); },
    close() { window.close(); }
  };
}
