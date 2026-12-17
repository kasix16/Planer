// Synchronizacja bez utraty danych: znaczniki zmian, scalanie i podział na dokumenty Firestore.
//
// Każda zmiana zapisana przez Store.save() dostaje znacznik czasu na swojej ścieżce,
// np. "/budget/tx/<id>" albo "/budget/months/2026-03/plans/jedzenie|Kawa".
// Listy obiektów z polem `id` traktujemy jak słowniki (ścieżka = id), resztę jak wartości.
// Usunięcie zostawia znacznik bez wartości (tombstone), dzięki czemu przy scalaniu
// wiadomo, czy element został skasowany na jednym urządzeniu, czy dodany na drugim.

export const STAMP_TTL = 60 * 24 * 3600 * 1000; // stare znaczniki (60 dni) są usuwane

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isIdArr = (v) => Array.isArray(v) && v.every((x) => isObj(x) && typeof x.id === 'string');
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
const seg = (k) => String(k).replace(/~/g, '~0').replace(/\//g, '~1');
export const pathOf = (...keys) => keys.map((k) => '/' + seg(k)).join('');

function kind(a, b) {
  if (isObj(a) && isObj(b)) return 'obj';
  if (isIdArr(a) && isIdArr(b)) return 'arr';
  return null;
}
function children(v, k) {
  const m = new Map();
  if (k === 'arr') for (const x of v) m.set(x.id, x);
  else for (const key of Object.keys(v)) m.set(key, v[key]);
  return m;
}
function build(entries, k) {
  if (k === 'arr') return entries.map(([, v]) => v);
  const o = {};
  for (const [key, v] of entries) o[key] = v;
  return o;
}

/** Najnowszy znacznik na ścieżce lub głębiej. */
export function latest(stamps, path) {
  let t = stamps[path] || 0;
  const pre = path + '/';
  for (const p in stamps) if (stamps[p] > t && p.startsWith(pre)) t = stamps[p];
  return t;
}
/** Jak latest(), ale uwzględnia też dodanie któregoś z rodziców. */
function latestWithParents(stamps, path) {
  let t = latest(stamps, path);
  for (let i = path.lastIndexOf('/'); i > 0; i = path.lastIndexOf('/', i - 1)) t = Math.max(t, stamps[path.slice(0, i)] || 0);
  return t;
}

/** Zapisuje w `out` znacznik `t` dla każdej ścieżki, która zmieniła się między a i b. */
export function diff(a, b, t, out = {}, path = '') {
  const k = kind(a, b);
  if (!k) { if (!same(a, b)) out[path] = t; return out; }
  const ca = children(a, k), cb = children(b, k);
  for (const [key, va] of ca) {
    const p = path + '/' + seg(key);
    if (!cb.has(key)) out[p] = t; else diff(va, cb.get(key), t, out, p);
  }
  for (const key of cb.keys()) if (!ca.has(key)) out[path + '/' + seg(key)] = t;
  return out;
}

/**
 * Scala dwie wersje danych. Dla konfliktu na tej samej wartości wygrywa nowszy znacznik;
 * przy remisie (np. dane sprzed znaczników) wygrywa strona wskazana przez `preferB`.
 */
export function merge(a, b, sa = {}, sb = {}, preferB = false, path = '') {
  const k = kind(a, b);
  if (!k) {
    if (same(a, b)) return a;
    const ta = latest(sa, path), tb = latest(sb, path);
    return tb > ta || (tb === ta && preferB) ? b : a;
  }
  const ca = children(a, k), cb = children(b, k), out = [];
  for (const [key, va] of ca) {
    const p = path + '/' + seg(key);
    if (cb.has(key)) out.push([key, merge(va, cb.get(key), sa, sb, preferB, p)]);
    else if (!(p in sb) || latestWithParents(sa, p) > sb[p]) out.push([key, va]); // B usunęło wcześniej, niż A zmieniło
  }
  for (const [key, vb] of cb) {
    if (ca.has(key)) continue;
    const p = path + '/' + seg(key);
    if (!(p in sa) || latestWithParents(sb, p) > sa[p]) out.push([key, vb]);
  }
  return build(out, k);
}

export function mergeStamps(sa, sb) {
  const out = { ...sa };
  for (const p in sb) if (!(p in out) || sb[p] > out[p]) out[p] = sb[p];
  return out;
}

export function pruneStamps(stamps, now, ttl = STAMP_TTL) {
  const out = {};
  for (const p in stamps) if (stamps[p] >= now - ttl) out[p] = stamps[p];
  return out;
}

// ───────── Podział danych na dokumenty Firestore (users/{uid}/sections/{docId}) ─────────
// Każdy moduł ma swój dokument, a rosnące listy dzielimy dodatkowo na lata,
// żeby żaden dokument nie zbliżył się do limitu 1 MB.

export const SECTIONS = ['budget', 'habits', 'gym', 'meals', 'weight', 'wishlist', 'profile'];
export const CHUNKED = { budget: ['tx'], gym: ['logs'], weight: ['entries'] };
const yearOf = (item) => (/^\d{4}/.test(item && item.date) ? item.date.slice(0, 4) : '0000');

/** @returns {Record<string, string>} docId → zserializowana treść ({ d: dane, s: znaczniki }) */
export function toDocs(data, stamps = {}) {
  const docs = {}; const docStamps = {};
  const put = (id, d) => { docs[id] = d; docStamps[id] = docStamps[id] || {}; };
  const meta = {};
  for (const key of Object.keys(data)) if (!SECTIONS.includes(key)) meta[key] = data[key];
  put('meta', meta);

  const owner = {}; // id elementu listy dzielonej → docId
  for (const sec of SECTIONS) {
    const val = data[sec];
    if (val === undefined) continue;
    const base = isObj(val) ? { ...val } : val;
    for (const field of CHUNKED[sec] || []) {
      if (!isObj(base) || !Array.isArray(base[field])) continue;
      for (const item of base[field]) {
        const id = `${sec}.${field}.${yearOf(item)}`;
        if (!docs[id]) put(id, []);
        docs[id].push(item);
        if (item && item.id) owner[pathOf(sec, field, item.id)] = id;
      }
      delete base[field];
    }
    put(sec, base);
  }

  for (const p in stamps) {
    const parts = p.split('/'); // ['', sekcja, pole, id, ...]
    const sec = parts[1] && parts[1].replace(/~1/g, '/').replace(/~0/g, '~');
    let id = SECTIONS.includes(sec) ? sec : 'meta';
    const itemPath = parts.slice(0, 4).join('/');
    if (owner[itemPath]) id = owner[itemPath];
    if (!docStamps[id]) id = 'meta';
    docStamps[id][p] = stamps[p];
  }
  const out = {};
  for (const id of Object.keys(docs)) out[id] = JSON.stringify({ d: docs[id], s: docStamps[id] });
  return out;
}

/** Odwrotność toDocs(). @param {Record<string, string>} docs */
export function fromDocs(docs) {
  const data = {}; let stamps = {};
  const parsed = Object.entries(docs).map(([id, raw]) => [id, typeof raw === 'string' ? JSON.parse(raw) : raw]);
  for (const [id, { d, s }] of parsed) {
    stamps = mergeStamps(stamps, s || {});
    if (id === 'meta') Object.assign(data, d);
    else if (SECTIONS.includes(id)) {
      data[id] = isObj(d) ? { ...d } : d;
      // Lista dzielona na lata istnieje zawsze (także pusta) — inaczej usunięcie ostatniego
      // elementu wyglądałoby przy scalaniu jak „brak pola”, a nie „pusta lista”.
      if (isObj(d)) for (const field of CHUNKED[id] || []) data[id][field] = [];
    }
  }
  for (const [id, { d }] of parsed) {
    const [sec, field] = id.split('.');
    if (!(CHUNKED[sec] || []).includes(field) || !Array.isArray(d)) continue;
    if (!isObj(data[sec])) data[sec] = {};
    (data[sec][field] = data[sec][field] || []).push(...d);
  }
  for (const sec of Object.keys(CHUNKED)) for (const field of CHUNKED[sec]) {
    const arr = data[sec] && data[sec][field];
    if (Array.isArray(arr)) arr.sort((x, y) => String(x.date).localeCompare(String(y.date)) || String(x.id).localeCompare(String(y.id)));
  }
  return { data, stamps };
}
