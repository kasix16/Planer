// Widok: Finanse — dziennik transakcji.
import { MONTHS, esc, money, num, mkey, fmtDate, iso } from '../core/utils.js';
import { totals, txOf, findGroup } from '../logic/budget.js';

const TYPE_LABEL = { income: 'Przychód', bill: 'Rachunek', expense: 'Wydatek', saving: 'Oszczędności' };

export function catOptions(data, gid, sel) {
  const g = findGroup(data, gid);
  return (g ? g.cats : []).map((c) => `<option ${c === sel ? 'selected' : ''}>${esc(c)}</option>`).join('');
}

function render(ctx) {
  const { bv } = ctx.state; const data = ctx.data();
  const key = mkey(bv.y, bv.m); const T = totals(data, key);
  const list = txOf(data, key).slice().sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id));
  const rows = list.map((t) => {
    const g = findGroup(data, t.group) || { id: t.group, name: t.group, type: 'expense' };
    return `<tr><td>${fmtDate(t.date)}</td><td>${esc(t.desc || '—')}</td><td><span class="pill g-${esc(g.id)}">${esc(g.name)}</span></td><td>${esc(t.cat)}</td>
      <td class="num" style="font-weight:600;color:${g.type === 'income' ? '#2e7d4f' : 'inherit'}">${g.type === 'income' ? '+' : '−'} ${money(num(t.amount))}</td>
      <td style="width:30px"><button class="x" style="opacity:.7" data-act="del-tx" data-id="${esc(t.id)}" title="Usuń">×</button></td></tr>`;
  }).join('');
  const lastGroup = ctx.win.sessionStorage.getItem('lastGroup') || 'jedzenie';
  const opts = data.budget.groups.map((g) => `<option value="${esc(g.id)}" ${g.id === lastGroup ? 'selected' : ''}>${esc(g.name)} (${TYPE_LABEL[g.type]})</option>`).join('');
  ctx.$('#view-finanse').innerHTML = `
    <div class="row-between">
      <div class="script-title" style="text-align:left">Finanse</div>
      <div class="month-nav"><button class="btn soft round" data-act="bm" data-d="-1">‹</button>
        <div class="month-name" style="font-size:22px">${MONTHS[bv.m]} ${bv.y}</div>
        <button class="btn soft round" data-act="bm" data-d="1">›</button></div>
    </div>
    <div class="kpis section-gap">
      <div class="kpi"><div class="lbl">Przychody</div><div class="val">${money(T.przychody.real)}</div></div>
      <div class="kpi"><div class="lbl">Wydatki</div><div class="val">${money(T.spent)}</div></div>
      <div class="kpi"><div class="lbl">Oszczędności</div><div class="val">${money(T.oszczednosci.real)}</div></div>
      <div class="kpi"><div class="lbl">Zostało</div><div class="val ${T.leftReal < 0 ? 'neg' : ''}">${money(T.leftReal)}</div></div>
    </div>
    <div class="card section-gap"><div class="card-title">Dodaj wpis</div><div class="card-body">
      <div class="form-row">
        <input type="date" class="inp" id="tx-date" value="${iso(ctx.now)}">
        <input class="inp" id="tx-desc" placeholder="Opis (np. Biedronka)">
        <select class="inp" id="tx-group">${opts}</select>
        <select class="inp" id="tx-cat">${catOptions(data, lastGroup)}</select>
        <input class="inp" id="tx-amount" inputmode="decimal" placeholder="Kwota, np. 49,99">
        <button class="btn" data-act="add-tx">+ Dodaj</button>
      </div>
      <div class="muted" style="margin-top:8px">Data wpisuje się sama (dzisiejsza) — zmień ją tylko, jeśli dodajesz coś z innego dnia.</div>
    </div></div>
    <div class="card section-gap"><div class="card-title">Wpisy — ${MONTHS[bv.m]} ${bv.y}</div>
      ${list.length ? `<div style="overflow-x:auto"><table class="t"><thead><tr><th>Data</th><th>Opis</th><th>Grupa</th><th>Kategoria</th><th class="num">Kwota</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`
        : '<div class="empty">Brak wpisów w tym miesiącu.</div>'}
    </div>`;
}

export default {
  id: 'finanse',
  render,
  actions: {
    'add-tx'(ctx) {
      const $ = ctx.$;
      const amount = num($('#tx-amount').value); if (!amount) { ctx.toast('Wpisz kwotę'); $('#tx-amount').focus(); return; }
      const t = { id: ctx.store.uid(), date: $('#tx-date').value || iso(ctx.now), desc: $('#tx-desc').value.trim(), group: $('#tx-group').value, cat: $('#tx-cat').value, amount };
      ctx.data().budget.tx.push(t); ctx.win.sessionStorage.setItem('lastGroup', t.group);
      const [y, m] = t.date.split('-'); ctx.state.bv.y = +y; ctx.state.bv.m = +m - 1;
      ctx.save(); ctx.rerender(); ctx.toast('Dodano wpis');
      ctx.win.setTimeout(() => { const d = $('#tx-desc'); if (d) d.focus(); }, 0);
    },
    'del-tx'(ctx, el) { const B = ctx.data().budget; B.tx = B.tx.filter((t) => t.id !== el.dataset.id); ctx.save(); ctx.rerender(); }
  },
  change(ctx, t) {
    if (t.id === 'tx-group') { ctx.$('#tx-cat').innerHTML = catOptions(ctx.data(), t.value); return true; }
    return false;
  },
  enterMap: { 'tx-amount': 'add-tx', 'tx-desc': 'add-tx' }
};
