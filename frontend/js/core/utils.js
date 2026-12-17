// Czyste funkcje pomocnicze — bez DOM, łatwe do testowania.

export const MONTHS = ['Styczeń', 'Luty', 'Marzec', 'Kwiecień', 'Maj', 'Czerwiec', 'Lipiec', 'Sierpień', 'Wrzesień', 'Październik', 'Listopad', 'Grudzień'];
export const DOW = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd'];

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const pln = new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN' });
export const pctF = new Intl.NumberFormat('pl-PL', { style: 'percent', maximumFractionDigits: 0 });
export const money = (v) => pln.format(v || 0);

/** Liczba z tekstu wpisanego przez użytkownika: „1 234,56” → 1234.56; śmieci → 0. */
export const num = (v) => { const n = parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.')); return isFinite(n) ? n : 0; };

export const pad = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const mkey = (y, m) => `${y}-${pad(m + 1)}`;
export const daysIn = (y, m) => new Date(y, m + 1, 0).getDate();
export const fmtDate = (s) => { const [y, m, d] = String(s).split('-'); return d ? `${d}.${m}.${y}` : s; };
/** Dzień tygodnia, 0 = poniedziałek. */
export const dowIdx = (y, m, d) => (new Date(y, m, d).getDay() + 6) % 7;
export const addDays = (isoStr, n) => { const [y, m, d] = isoStr.split('-').map(Number); return iso(new Date(y, m - 1, d + n)); };
/** Poniedziałek tygodnia, do którego należy data (format YYYY-MM-DD). */
export function weekStart(d) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return iso(x); }
/** Przesuwa {y, m} o d miesięcy (z przejściem przez rok). */
export const shift = (v, d) => { const t = v.y * 12 + v.m + d; v.y = Math.floor(t / 12); v.m = ((t % 12) + 12) % 12; return v; };

/** Kolor pośredni między dwoma #rrggbb. */
export function mix(a, b, t) {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const A = p(a), B = p(b);
  return `rgb(${A.map((x, i) => Math.round(x + (B[i] - x) * t)).join(',')})`;
}

const kgFmt = { minimumFractionDigits: 1, maximumFractionDigits: 1 };
export const kg = (v) => v.toLocaleString('pl-PL', kgFmt) + ' kg';
export const kgDiff = (d) => (d > 0 ? '+' : d < 0 ? '−' : '±') + Math.abs(d).toLocaleString('pl-PL', kgFmt) + ' kg';

/** Link z wishlisty: zawsze http(s), żeby nie dało się wstrzyknąć javascript:. */
export const safeUrl = (link) => (/^https?:\/\//i.test(link) ? link : 'https://' + link);
