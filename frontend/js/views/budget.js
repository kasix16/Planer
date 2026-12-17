// Widok: Budżet miesięczny.
import { MONTHS, esc, money, pctF, num, pad, mkey, daysIn, shift } from '../core/utils.js';
import { monthData, realMap, totals, ranking, findGroup, catKey, orphanCats, countTx, renameCategory, deleteCategory, restoreCategory } from '../logic/budget.js';

const COINS = `<svg class="coins" width="112" height="104" viewBox="0 0 112 104" aria-hidden="true"><defs>
    <linearGradient id="cTop" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fdf4f8"/><stop offset=".55" stop-color="#e9c4d1"/><stop offset="1" stop-color="#d3a1b4"/></linearGradient>
    <linearGradient id="cSide" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#b77a92"/><stop offset=".5" stop-color="#d3a1b4"/><stop offset="1" stop-color="#954063"/></linearGradient></defs>
    <path d="M20 82v10c0 6 16 11 36 11s36-5 36-11V82z" fill="url(#cSide)"/><ellipse cx="56" cy="82" rx="36" ry="11" fill="url(#cTop)"/>
    <path d="M24 66v10c0 6 16 11 36 11s36-5 36-11V66z" fill="url(#cSide)"/><ellipse cx="60" cy="66" rx="36" ry="11" fill="url(#cTop)"/>
    <path d="M18 50v10c0 6 16 11 36 11s36-5 36-11V50z" fill="url(#cSide)"/><ellipse cx="54" cy="50" rx="36" ry="11" fill="url(#cTop)"/>
    <ellipse cx="54" cy="50" rx="22" ry="6" fill="none" stroke="#b77a92" stroke-width="2"/><ellipse cx="46" cy="46" rx="10" ry="2.5" fill="#fff" opacity=".7"/></svg>`;

const GROUP_ORDER = ['przychody', 'rachunki', 'wydatki', 'jedzenie', 'moda', 'oszczednosci'];
const fmtPlan = (v) => (v ? num(v).toFixed(2).replace('.', ',') : '');

function groupCard(ctx, g, key) {
  const data = ctx.data(); const md = monthData(data, key); const rm = realMap(data, key);
  const isBill = g.type === 'bill', isExp = g.type === 'expense', isSav = g.type === 'saving', isInc = g.type === 'income';
  let sp = 0, sr = 0, left = 0;
  const rows = g.cats.map((c) => {
    const k = catKey(g.id, c); const plan = num(md.plans[k]); const real = rm[k] || 0; sp += plan; sr += real;
    const rest = plan - real; if (isSav) left += Math.max(0, rest); else left += rest;
    const over = (isExp || isBill) && plan > 0 && real > plan;
    const paid = isBill && md.paid[c];
    const pct = plan > 0 ? Math.min(100, real / plan * 100) : (real > 0 ? 100 : 0);
    let note = '';
    if (plan <= 0) { /* bez planu — bez komentarza */ } else if (isInc) note = `<span class="tag">${real >= plan ? 'cel osiągnięty' : 'brakuje ' + money(plan - real)}</span>`;
    else if (isSav) note = `<span class="tag">${real >= plan ? 'cel osiągnięty 🎉' : 'brakuje ' + money(plan - real)}</span>`;
    else note = over ? `<span class="tag bad">ponad plan o ${money(real - plan)}</span>` : `<span class="tag">zostało ${money(rest)}</span>`;
    const planIn = `<label class="plan-in" title="Plan na ten miesiąc"><input inputmode="decimal" data-plan="${esc(k)}" value="${plan ? fmtPlan(plan) : ''}" placeholder="plan" aria-label="Plan: ${esc(c)}"><span>zł</span></label>`;
    return `<div class="crow ${over ? 'over' : ''} ${paid ? 'done' : ''}">
      <div class="crow-top">
        ${isBill ? `<input type="checkbox" class="crow-chk" data-paid="${esc(c)}" ${paid ? 'checked' : ''} aria-label="Opłacone: ${esc(c)}">` : ''}
        <span class="crow-name">${esc(c)}</span>
        ${isBill ? `<input class="due-in" data-due="${esc(c)}" value="${esc(data.budget.due[c] || '')}" placeholder="termin" aria-label="Termin: ${esc(c)}">` : ''}
        ${planIn}
        <button class="x ren" title="Zmień nazwę" aria-label="Zmień nazwę: ${esc(c)}" data-act="ren-cat" data-g="${g.id}" data-c="${esc(c)}">✎</button>
        <button class="x" title="Usuń kategorię" aria-label="Usuń: ${esc(c)}" data-act="del-cat" data-g="${g.id}" data-c="${esc(c)}">×</button>
      </div>
      <div class="crow-bot">
        <div class="pbar ${over ? 'over' : ''} ${isInc ? 'income' : ''} ${plan <= 0 ? 'noplan' : ''}"><i style="width:${pct.toFixed(1)}%"></i></div>
        <span class="crow-real num">${money(real)}</span>
      </div>
      ${note ? `<div class="crow-note">${note}</div>` : ''}
    </div>`;
  }).join('');
  // Wpisy z usuniętych kategorii nadal liczą się do sumy — pokazujemy je, żeby suma się zgadzała.
  const orphans = orphanCats(data, g.id, key).map((c) => {
    const real = rm[catKey(g.id, c)] || 0; sr += real; if (!isSav && !isInc) left -= real;
    return `<div class="crow orphan">
      <div class="crow-top"><span class="crow-name" title="Kategoria usunięta — wpisy zostały">${esc(c)} (usunięta)</span>
        <button class="btn ghost small" data-act="restore-cat" data-g="${g.id}" data-c="${esc(c)}">Przywróć</button></div>
      <div class="crow-bot"><div class="pbar noplan"><i style="width:100%"></i></div><span class="crow-real num">${money(real)}</span></div>
    </div>`;
  }).join('');
  const lbl3 = isSav ? 'Brakuje' : isInc ? 'Różnica' : 'Zostało';
  const v3 = isInc ? sr - sp : left;
  return `<div class="card cat-card">
    <div class="card-title">${esc(g.name)}<span class="sum-chip num">${money(sr)}</span></div>
    <div class="cat-list">${rows || (orphans ? '' : '<div class="empty">Brak kategorii</div>')}${orphans}</div>
    <div class="cat-sum num"><div><small>Plan</small><b>${money(sp)}</b></div><div><small>${isInc ? 'Wpłynęło' : isSav ? 'Odłożone' : 'Wydane'}</small><b>${money(sr)}</b></div>
      <div><small>${lbl3}</small><b class="${!isSav && v3 < 0 && !isInc ? 'neg' : ''}">${money(v3)}</b></div></div>
    <div class="add-row"><input class="inp" placeholder="Nowa ${isSav ? 'pozycja' : 'kategoria'}…" data-newcat="${g.id}"><button class="btn soft small" data-act="add-cat" data-g="${g.id}">+ Dodaj</button></div>
  </div>`;
}

function render(ctx) {
  const { bv } = ctx.state; const now = ctx.now; const data = ctx.data();
  const key = mkey(bv.y, bv.m); const md = monthData(data, key); const T = totals(data, key);
  const G = (id) => findGroup(data, id) || { id, name: id };
  const flowRows = [
    ['+', 'Saldo początkowe', T.start, T.start],
    ...GROUP_ORDER.map((id) => [id === 'przychody' ? '+' : '−', G(id).name, T[id].plan, T[id].real])
  ].map((r) => `<tr><td><b style="color:var(--m1)">${r[0]}</b>&nbsp; ${esc(r[1])}</td><td class="num">${money(r[2])}</td><td class="num calc">${money(r[3])}</td></tr>`).join('');

  const rank = ranking(data, key);
  const maxV = rank.length ? rank[0].v : 1;
  const totalSpent = rank.reduce((a, r) => a + r.v, 0) || 1;
  const rankHtml = rank.length ? rank.map((r, i) => `<div class="rank-row"><div class="n">${i + 1}.</div>
    <div>${esc(r.name)} <span class="pill g-${r.group.id}">${esc(r.group.name)}</span></div>
    <div class="bar"><i style="width:${(r.v / maxV * 100).toFixed(1)}%"></i></div>
    <div class="v">${money(r.v)} <span class="muted">${pctF.format(r.v / totalSpent)}</span></div></div>`).join('')
    : '<div class="empty">Brak wydatków w tym miesiącu — dodaj je w zakładce <b>Finanse</b>.</div>';

  const isNow = bv.y === now.getFullYear() && bv.m === now.getMonth();
  const nd = daysIn(bv.y, bv.m);
  const daysLeft = isNow ? nd - now.getDate() + 1 : 0;
  const expPlan = ['rachunki', 'wydatki', 'jedzenie', 'moda'].reduce((a, id) => a + T[id].plan, 0);
  const pctOf = (r, p) => (p > 0 ? Math.round(r / p * 100) : 0);
  const kpi = (label, val, plan, what) => `<div class="card kpi3d lift"><span class="k-lbl">${label}</span><span class="k-val num">${money(val)}</span>
      <div class="pbar ${plan > 0 && val > plan && what !== 'income' ? 'over' : ''}"><i style="width:${Math.min(100, pctOf(val, plan))}%"></i></div>
      <span class="muted">${plan > 0 ? `${pctOf(val, plan)}% z ${what === 'goal' ? 'celu' : 'planu'} ${money(plan)}` : 'Brak planu — wpisz go w tabelach niżej'}</span></div>`;
  const perDay = isNow && daysLeft > 0 && T.leftReal > 0 ? `<span class="hero-strong">≈ ${money(T.leftReal / daysLeft)} dziennie</span>` : '';
  const planRows = GROUP_ORDER.map((id) => {
    const t = T[id]; const over = id !== 'przychody' && id !== 'oszczednosci' && t.plan > 0 && t.real > t.plan;
    return `<div class="pv-row"><span>${esc(G(id).name)}</span><div class="pbar thick ${over ? 'over' : ''} ${id === 'przychody' ? 'income' : ''}"><i style="width:${t.plan > 0 ? Math.min(100, pctOf(t.real, t.plan)) : (t.real > 0 ? 100 : 0)}%"></i></div>
      <span class="num pv-val">${Math.round(t.real).toLocaleString('pl-PL')} / ${Math.round(t.plan).toLocaleString('pl-PL')}</span></div>`;
  }).join('');

  ctx.$('#view-budzet').innerHTML = `
    <header class="page-head">
      <div><span class="eyebrow">Budżet miesięczny</span><h1 class="h1">${MONTHS[bv.m]} ${bv.y}</h1></div>
      <div class="head-actions">
        <div class="seg"><button data-act="bm" data-d="-1" aria-label="Poprzedni miesiąc">‹</button><span>1–${nd}.${pad(bv.m + 1)}</span><button data-act="bm" data-d="1" aria-label="Następny miesiąc">›</button></div>
        ${isNow ? '' : '<button class="btn ghost" data-act="bm-today">Bieżący miesiąc</button>'}
        <label class="start-field">Saldo początkowe<input class="inp num" inputmode="decimal" data-start="1" value="${md.start ? fmtPlan(md.start) : ''}" placeholder="0,00"></label>
        <button class="btn primary" data-act="quick-add"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Dodaj wpis</button>
      </div>
    </header>
    <section class="kpi-grid">
      ${kpi('Przychody', T.przychody.real, T.przychody.plan, 'income')}
      ${kpi('Wydatki', T.spent, expPlan, 'exp')}
      ${kpi('Oszczędności', T.oszczednosci.real, T.oszczednosci.plan, 'goal')}
      <div class="hero tilt">
        <div class="hero-glow"></div>${COINS}
        <span class="hero-lbl">Zostało do wydania</span>
        <span class="hero-val num ${T.leftReal < 0 ? 'neg' : ''}">${money(T.leftReal)}</span>
        <span class="hero-sub">Saldo początkowe ${money(T.start)}${isNow ? ` · ${daysLeft} ${daysLeft === 1 ? 'dzień' : 'dni'} do końca` : ''}</span>
        ${perDay}
      </div>
    </section>
    <section class="grid g3 section-gap">
      <div class="card"><div class="card-title">Plan a wykonanie <span class="muted">zł</span></div><div class="card-body pv">${planRows}</div></div>
      <div class="card"><div class="card-title">Struktura wydatków</div><div class="chart-box donut"><canvas id="ch-pie"></canvas></div></div>
      <div class="card"><div class="card-title">Przepływy</div>
        <table class="t"><thead><tr><th>Kategoria</th><th class="num">Plan</th><th class="num">Realne</th></tr></thead>
        <tbody>${flowRows}</tbody>
        <tfoot><tr><td>Zostało</td><td class="num ${T.leftPlan < 0 ? 'neg' : ''}">${money(T.leftPlan)}</td><td class="num ${T.leftReal < 0 ? 'neg' : ''}">${money(T.leftReal)}</td></tr></tfoot></table></div>
    </section>
    <h2 class="sec-h">Kategorie i plany</h2>
    <div class="cat-masonry">${GROUP_ORDER.map((id) => findGroup(data, id)).filter(Boolean).map((g) => groupCard(ctx, g, key)).join('')}</div>
    <div class="card section-gap"><div class="card-title">Ranking wydatków — na co wydajesz najwięcej</div><div class="card-body"><div class="rank">${rankHtml}</div></div></div>
    <p class="muted" style="text-align:center;margin-top:14px">Plany wpisujesz w tabelach, a wydatki i przychody — przyciskiem „Dodaj wpis” albo w zakładce Finanse. Nowy miesiąc kopiuje plany z poprzedniego.</p>`;

  const pg = ['rachunki', 'wydatki', 'jedzenie', 'moda'];
  ctx.chart('ch-pie', {
    type: 'doughnut',
    data: { labels: pg.map((id) => G(id).name), datasets: [{ data: pg.map((id) => T[id].real), backgroundColor: ['#4a0e2e', '#954063', '#d3a1b4', '#e9c4d1'], borderColor: '#fff', borderWidth: 3, hoverOffset: 6 }] },
    options: { cutout: '62%', plugins: { legend: { position: 'right', labels: { usePointStyle: true, pointStyle: 'rectRounded', padding: 14 } }, emptyText: { text: 'Brak wydatków w tym miesiącu' },
      tooltip: { callbacks: { label: (c) => { const s = c.dataset.data.reduce((a, b) => a + b, 0) || 1; return ` ${c.label}: ${money(c.raw)} (${pctF.format(c.raw / s)})`; } } } } }
  });
}

export default {
  id: 'budzet',
  render,
  actions: {
    bm(ctx, el) { shift(ctx.state.bv, +el.dataset.d); ctx.rerender(); },
    'bm-today'(ctx) { ctx.state.bv.y = ctx.now.getFullYear(); ctx.state.bv.m = ctx.now.getMonth(); ctx.rerender(); },
    'add-cat'(ctx, el) {
      const g = findGroup(ctx.data(), el.dataset.g); const inp = ctx.$(`[data-newcat="${g.id}"]`); const v = inp.value.trim();
      if (!v) { inp.focus(); return; }
      if (g.cats.includes(v)) { ctx.toast('Taka kategoria już jest'); return; }
      g.cats.push(v); ctx.save(); ctx.rerender(); ctx.toast(`Dodano „${v}”`);
    },
    'del-cat'(ctx, el) {
      const { g, c } = el.dataset; const n = countTx(ctx.data(), g, c);
      const extra = n ? ` Ma ${n} ${n === 1 ? 'wpis' : 'wpisów'} w Finansach — zostaną i będą widoczne jako „usunięta” z możliwością przywrócenia.` : '';
      if (!ctx.confirm(`Usunąć kategorię „${c}”?${extra}`)) return;
      deleteCategory(ctx.data(), g, c); ctx.save(); ctx.rerender();
    },
    'ren-cat'(ctx, el) {
      const { g, c } = el.dataset;
      const to = ctx.prompt(`Nowa nazwa kategorii „${c}” (zmieni się też we wszystkich wpisach i planach):`, c);
      if (to === null) return;
      const err = renameCategory(ctx.data(), g, c, to);
      if (err) { ctx.toast(err); return; }
      ctx.save(); ctx.rerender(); if (to.trim() !== c) ctx.toast(`Zmieniono na „${to.trim()}”`);
    },
    'restore-cat'(ctx, el) { restoreCategory(ctx.data(), el.dataset.g, el.dataset.c); ctx.save(); ctx.rerender(); ctx.toast(`Przywrócono „${el.dataset.c}”`); }
  },
  change(ctx, t) {
    const ds = t.dataset; const key = mkey(ctx.state.bv.y, ctx.state.bv.m); const data = ctx.data();
    if (ds.plan !== undefined) { monthData(data, key).plans[ds.plan] = num(t.value); ctx.save(); ctx.rerender(); return true; }
    if (ds.start !== undefined) { monthData(data, key).start = num(t.value); ctx.save(); ctx.rerender(); return true; }
    if (ds.paid !== undefined) { monthData(data, key).paid[ds.paid] = t.checked; ctx.save(); ctx.rerender(); return true; }
    if (ds.due !== undefined) { data.budget.due[ds.due] = t.value.trim(); ctx.save(); return true; }
    return false;
  },
  enter(ctx, t) { if (t.dataset.newcat) { ctx.$(`[data-act="add-cat"][data-g="${t.dataset.newcat}"]`).click(); return true; } return false; }
};
