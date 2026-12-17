// Obliczenia budżetu — czyste funkcje na obiekcie danych (bez DOM).
import { num } from '../core/utils.js';

export const OUT_GROUPS = ['rachunki', 'wydatki', 'jedzenie', 'moda', 'oszczednosci'];
export const SPEND_GROUPS = ['rachunki', 'wydatki', 'jedzenie', 'moda'];
export const catKey = (gid, cat) => gid + '|' + cat;

export const findGroup = (data, gid) => data.budget.groups.find((g) => g.id === gid);

/** Dane miesiąca; nowy miesiąc dostaje kopię planów z ostatniego wcześniejszego. */
export function monthData(data, key) {
  const B = data.budget;
  if (!B.months[key]) {
    const prev = Object.keys(B.months).filter((k) => k < key).sort().pop();
    B.months[key] = { start: 0, plans: prev ? { ...B.months[prev].plans } : {}, paid: {} };
  }
  return B.months[key];
}

export const txOf = (data, key) => data.budget.tx.filter((t) => t.date && t.date.startsWith(key));

/** Suma wpisów w miesiącu: "grupa|kategoria" → kwota. */
export function realMap(data, key) {
  const m = {};
  for (const t of txOf(data, key)) { const k = catKey(t.group, t.cat); m[k] = (m[k] || 0) + num(t.amount); }
  return m;
}

export function totals(data, key) {
  const md = monthData(data, key); const rm = realMap(data, key); const out = {};
  for (const g of data.budget.groups) {
    let plan = 0, real = 0;
    for (const c of g.cats) plan += num(md.plans[catKey(g.id, c)]);
    for (const k of Object.keys(rm)) if (k.startsWith(g.id + '|')) real += rm[k];
    out[g.id] = { plan, real };
  }
  const get = (id) => out[id] || { plan: 0, real: 0 };
  const start = num(md.start);
  out.leftPlan = start + get('przychody').plan - OUT_GROUPS.reduce((a, id) => a + get(id).plan, 0);
  out.leftReal = start + get('przychody').real - OUT_GROUPS.reduce((a, id) => a + get(id).real, 0);
  out.spent = SPEND_GROUPS.reduce((a, id) => a + get(id).real, 0);
  out.start = start;
  return out;
}

/** Kategorie wydatków posortowane malejąco po kwocie w miesiącu. */
export function ranking(data, key) {
  const rm = realMap(data, key); const rank = [];
  for (const g of data.budget.groups) if (g.type === 'bill' || g.type === 'expense') {
    for (const k of Object.keys(rm)) if (k.startsWith(g.id + '|') && rm[k] > 0) rank.push({ name: k.slice(g.id.length + 1), group: g, v: rm[k] });
  }
  return rank.sort((a, b) => b.v - a.v);
}

/** Kategorie, które mają wpisy w miesiącu, ale zostały usunięte z grupy. */
export function orphanCats(data, gid, key) {
  const g = findGroup(data, gid); if (!g) return [];
  const names = new Set(txOf(data, key).filter((t) => t.group === gid && !g.cats.includes(t.cat)).map((t) => t.cat));
  return [...names];
}

export const countTx = (data, gid, cat) => data.budget.tx.filter((t) => t.group === gid && t.cat === cat).length;

/**
 * Zmienia nazwę kategorii wszędzie: lista kategorii, plany we wszystkich miesiącach,
 * opłacone rachunki, terminy i wpisy w Finansach.
 * @returns {string} '' gdy się udało, w przeciwnym razie komunikat błędu
 */
export function renameCategory(data, gid, from, to) {
  const g = findGroup(data, gid);
  to = String(to || '').trim();
  if (!g || !g.cats.includes(from)) return 'Nie ma takiej kategorii';
  if (!to) return 'Podaj nazwę';
  if (to === from) return '';
  if (g.cats.includes(to)) return 'Taka kategoria już jest';
  g.cats = g.cats.map((c) => (c === from ? to : c));
  const oldK = catKey(gid, from), newK = catKey(gid, to);
  for (const md of Object.values(data.budget.months)) {
    if (oldK in md.plans) { md.plans[newK] = md.plans[oldK]; delete md.plans[oldK]; }
    if (g.type === 'bill' && from in md.paid) { md.paid[to] = md.paid[from]; delete md.paid[from]; }
  }
  if (g.type === 'bill' && from in data.budget.due) { data.budget.due[to] = data.budget.due[from]; delete data.budget.due[from]; }
  for (const t of data.budget.tx) if (t.group === gid && t.cat === from) t.cat = to;
  return '';
}

/** Usuwa kategorię z listy (wpisy zostają i dalej liczą się do sumy grupy). */
export function deleteCategory(data, gid, cat) {
  const g = findGroup(data, gid); if (!g) return;
  g.cats = g.cats.filter((x) => x !== cat);
}

/** Przywraca usuniętą kategorię (np. gdy ma jeszcze wpisy). */
export function restoreCategory(data, gid, cat) {
  const g = findGroup(data, gid);
  if (g && cat && !g.cats.includes(cat)) g.cats.push(cat);
}
