// Widok: Wishlista.
import { esc, money, num, safeUrl } from '../core/utils.js';

export const PRIO = ['Wysoki', 'Średni', 'Niski'];
const PRIO_BG = { 'Wysoki': '#b77a92', 'Średni': '#d3a1b4', 'Niski': '#f5e0e8' };

/** Niekupione najpierw, potem od najwyższego priorytetu. */
export const sortWishes = (items) => items.slice().sort((a, b) => (a.bought - b.bought) || (PRIO.indexOf(a.prio) - PRIO.indexOf(b.prio)));

function render(ctx) {
  const W = ctx.data().wishlist;
  const items = sortWishes(W.items);
  const toBuy = W.items.filter((i) => !i.bought).reduce((a, i) => a + num(i.price), 0);
  const bought = W.items.filter((i) => i.bought).reduce((a, i) => a + num(i.price), 0);
  const rows = items.map((i) => `<tr class="${i.bought ? 'done' : ''}"><td class="chk"><input type="checkbox" data-wbought="${esc(i.id)}" ${i.bought ? 'checked' : ''} aria-label="Kupione: ${esc(i.name)}"></td>
    <td><b>${esc(i.name)}</b></td><td><span class="pill">${esc(i.cat)}</span></td>
    <td><span class="pill" style="background:${PRIO_BG[i.prio] || '#f5e0e8'};color:${i.prio === 'Wysoki' ? '#fff' : 'inherit'}">${esc(i.prio)}</span></td>
    <td class="num">${i.price ? money(num(i.price)) : '—'}</td>
    <td>${i.link ? `<a href="${esc(safeUrl(i.link))}" target="_blank" rel="noopener">otwórz ↗</a>` : ''}</td>
    <td><button class="x" style="opacity:.7" data-act="del-wish" data-id="${esc(i.id)}">×</button></td></tr>`).join('');
  ctx.$('#view-wishlista').innerHTML = `
    <div class="script-title">Wishlista</div><div class="month-sub">Rzeczy, o których marzę</div>
    <div class="kpis section-gap" style="grid-template-columns:repeat(3,minmax(0,1fr))">
      <div class="kpi"><div class="lbl">Do kupienia</div><div class="val">${money(toBuy)}</div></div>
      <div class="kpi"><div class="lbl">Kupione</div><div class="val">${money(bought)}</div></div>
      <div class="kpi"><div class="lbl">Pozycji na liście</div><div class="val">${W.items.filter((i) => !i.bought).length}</div></div>
    </div>
    <div class="card section-gap"><div class="card-title">Dodaj marzenie</div><div class="card-body"><div class="form-row">
      <input class="inp" id="w-name" placeholder="Co chcesz kupić?">
      <select class="inp" id="w-cat">${W.cats.map((c) => `<option>${esc(c)}</option>`).join('')}</select>
      <select class="inp" id="w-prio">${PRIO.map((p) => `<option ${p === 'Średni' ? 'selected' : ''}>${p}</option>`).join('')}</select>
      <input class="inp" id="w-price" inputmode="decimal" placeholder="Cena">
      <input class="inp" id="w-link" placeholder="Link (opcjonalnie)">
      <button class="btn" data-act="add-wish">+ Dodaj</button></div></div></div>
    <div class="card section-gap"><div class="card-title">Moja lista</div>
      ${items.length ? `<div style="overflow-x:auto"><table class="t"><thead><tr><th>✓</th><th>Rzecz</th><th>Kategoria</th><th>Priorytet</th><th class="num">Cena</th><th>Link</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`
        : '<div class="empty">Lista jest pusta — dodaj pierwszą rzecz ✨</div>'}</div>`;
}

export default {
  id: 'wishlista',
  render,
  actions: {
    'add-wish'(ctx) {
      const $ = ctx.$; const name = $('#w-name').value.trim(); if (!name) { $('#w-name').focus(); return; }
      ctx.data().wishlist.items.push({ id: ctx.store.uid(), name, cat: $('#w-cat').value, prio: $('#w-prio').value, price: num($('#w-price').value), link: $('#w-link').value.trim(), bought: false });
      ctx.save(); ctx.rerender();
    },
    'del-wish'(ctx, el) { const W = ctx.data().wishlist; W.items = W.items.filter((i) => i.id !== el.dataset.id); ctx.save(); ctx.rerender(); }
  },
  change(ctx, t) {
    if (t.dataset.wbought === undefined) return false;
    const i = ctx.data().wishlist.items.find((x) => x.id === t.dataset.wbought);
    if (i) { i.bought = t.checked; ctx.save(); ctx.rerender(); }
    return true;
  },
  enterMap: { 'w-name': 'add-wish', 'w-price': 'add-wish', 'w-link': 'add-wish' }
};
