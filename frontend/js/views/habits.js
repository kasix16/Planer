// Widok: Habit Tracker.
import { MONTHS, DOW, esc, pctF, num, mkey, daysIn, dowIdx, shift, mix } from '../core/utils.js';

const clampTarget = (v, fallback) => Math.min(7, Math.max(1, num(v) || fallback));

/** Realizacja celu nawyku w miesiącu (0–1). Cel jest tygodniowy, więc przeliczamy go na liczbę dni. */
export function habitProgress(target, done, daysInMonth) {
  const goal = num(target) * daysInMonth / 7;
  return goal > 0 ? Math.min(1, done / goal) : 0;
}

function render(ctx) {
  const { hv } = ctx.state; const now = ctx.now;
  const H = ctx.data().habits; const key = mkey(hv.y, hv.m); const nd = daysIn(hv.y, hv.m);
  const checks = H.checks[key] || {};
  const thisMonth = hv.y === now.getFullYear() && hv.m === now.getMonth();
  const isToday = (d) => thisMonth && d === now.getDate();
  const dayHead = Array.from({ length: nd }, (_, i) => { const d = i + 1, w = dowIdx(hv.y, hv.m, d); return `<th class="day ${w > 4 ? 'we' : ''} ${isToday(d) ? 'today' : ''}">${d}</th>`; }).join('');
  const dowHead = Array.from({ length: nd }, (_, i) => { const w = dowIdx(hv.y, hv.m, i + 1); return `<th class="dow ${w > 4 ? 'we' : ''}">${DOW[w]}</th>`; }).join('');
  const perDay = Array(nd).fill(0); let totalDone = 0, totalTarget = 0;
  const rows = H.list.map((h) => {
    const set = new Set(checks[h.id] || []); const done = [...set].filter((d) => d <= nd).length;
    const p = habitProgress(h.target, done, nd);
    totalDone += done; totalTarget += num(h.target) * nd / 7;
    const cells = Array.from({ length: nd }, (_, i) => {
      const d = i + 1; const on = set.has(d); if (on) perDay[i]++;
      const w = dowIdx(hv.y, hv.m, d);
      return `<td class="day ${on ? 'on' : ''} ${w > 4 && !on ? 'we' : ''} ${isToday(d) ? 'today' : ''}"><input type="checkbox" data-hd="${esc(h.id)}|${d}" ${on ? 'checked' : ''} aria-label="${esc(h.name)} ${d}"></td>`;
    }).join('');
    const catSel = `<select class="inp" style="padding:3px 6px;font-size:12px" data-hcat="${esc(h.id)}">${H.cats.map((c) => `<option ${c === h.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>`;
    return `<tr class="${p >= 1 ? 'goal' : ''}"><td class="name"><input class="cell left" data-hname="${esc(h.id)}" value="${esc(h.name)}"></td>
      <td>${catSel}</td><td><input class="cell" style="width:46px;text-align:center" inputmode="numeric" data-htarget="${esc(h.id)}" value="${esc(h.target)}"></td>
      <td><b>${done}</b></td><td><span class="pct" style="background:${mix('#fdf4f8', '#d3a1b4', p)}">${pctF.format(p)}</span></td>
      ${cells}<td><button class="x" data-act="del-habit" data-id="${esc(h.id)}" title="Usuń nawyk">×</button></td></tr>`;
  }).join('');
  const todayDone = thisMonth ? perDay[now.getDate() - 1] : null;
  ctx.$('#view-nawyki').innerHTML = `
    <div class="row-between">
      <div class="script-title" style="text-align:left">Habit Tracker</div>
      <div class="month-nav"><button class="btn soft round" data-act="hm" data-d="-1">‹</button>
        <div class="month-name" style="font-size:22px">${MONTHS[hv.m]} ${hv.y}</div>
        <button class="btn soft round" data-act="hm" data-d="1">›</button></div>
    </div>
    <div class="kpis section-gap">
      <div class="kpi"><div class="lbl">Nawyki</div><div class="val">${H.list.length}</div></div>
      <div class="kpi"><div class="lbl">Odhaczone</div><div class="val">${totalDone}</div></div>
      <div class="kpi"><div class="lbl">Realizacja celu</div><div class="val">${pctF.format(totalTarget ? Math.min(1, totalDone / totalTarget) : 0)}</div></div>
      <div class="kpi"><div class="lbl">Dziś</div><div class="val">${todayDone === null ? '—' : `${todayDone} / ${H.list.length}`}</div></div>
    </div>
    <div class="card section-gap"><div class="card-title">Nawyki zrobione każdego dnia</div><div class="chart-box" style="height:200px"><canvas id="ch-habits"></canvas></div></div>
    <div class="card section-gap"><div class="card-title">${MONTHS[hv.m]} ${hv.y}</div>
      ${H.list.length ? `<div class="habit-wrap"><table class="h">
        <thead><tr><th class="name">Nawyk</th><th>Kategoria</th><th>Cel / tydz.</th><th>Zrobione</th><th>% celu</th>${dayHead}<th></th></tr>
        <tr><th class="name dow"></th><th class="dow"></th><th class="dow"></th><th class="dow"></th><th class="dow"></th>${dowHead}<th class="dow"></th></tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr><td class="name" style="background:var(--l1)">Zrobione dziennie</td><td></td><td></td><td>${totalDone}</td><td></td>${perDay.map((v) => `<td>${v || ''}</td>`).join('')}<td></td></tr></tfoot>
      </table></div>` : '<div class="empty">Nie masz jeszcze nawyków — dodaj pierwszy poniżej ✨</div>'}
      <div class="card-body"><div class="form-row">
        <input class="inp" id="h-name" placeholder="Nowy nawyk (np. Spacer)">
        <select class="inp" id="h-cat">${H.cats.map((c) => `<option>${esc(c)}</option>`).join('')}</select>
        <input class="inp" id="h-target" inputmode="numeric" placeholder="Ile razy w tygodniu (1–7)" value="7">
        <button class="btn" data-act="add-habit">+ Dodaj nawyk</button>
      </div></div>
    </div>`;
  ctx.chart('ch-habits', {
    type: 'bar',
    data: { labels: perDay.map((_, i) => i + 1), datasets: [{ label: 'Zrobione', data: perDay, backgroundColor: '#d3a1b4', hoverBackgroundColor: '#954063', borderRadius: 4 }] },
    options: { plugins: { legend: { display: false }, emptyText: { text: 'Odhacz pierwsze nawyki, a tu pojawi się wykres' } },
      scales: { y: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: '#f5e0e8' }, suggestedMax: Math.max(1, H.list.length) }, x: { grid: { display: false } } } }
  });
}

const findHabit = (ctx, id) => ctx.data().habits.list.find((x) => x.id === id);

export default {
  id: 'nawyki',
  render,
  actions: {
    hm(ctx, el) { shift(ctx.state.hv, +el.dataset.d); ctx.rerender(); },
    'add-habit'(ctx) {
      const $ = ctx.$; const name = $('#h-name').value.trim(); if (!name) { $('#h-name').focus(); return; }
      ctx.data().habits.list.push({ id: ctx.store.uid(), name, cat: $('#h-cat').value, target: clampTarget($('#h-target').value, 7) });
      ctx.save(); ctx.rerender();
    },
    'del-habit'(ctx, el) {
      const h = findHabit(ctx, el.dataset.id); if (!h || !ctx.confirm(`Usunąć nawyk „${h.name}”?`)) return;
      ctx.data().habits.list = ctx.data().habits.list.filter((x) => x.id !== h.id); ctx.save(); ctx.rerender();
    }
  },
  change(ctx, t) {
    const ds = t.dataset;
    if (ds.hd !== undefined) {
      const i = ds.hd.lastIndexOf('|'); const hid = ds.hd.slice(0, i), d = +ds.hd.slice(i + 1);
      const { hv } = ctx.state; const hk = mkey(hv.y, hv.m); const C = ctx.data().habits.checks;
      C[hk] = C[hk] || {}; const set = new Set(C[hk][hid] || []); if (t.checked) set.add(d); else set.delete(d);
      C[hk][hid] = [...set].sort((a, b) => a - b); ctx.save(); ctx.rerender(); return true;
    }
    if (ds.hname !== undefined) { const h = findHabit(ctx, ds.hname); if (h && t.value.trim()) { h.name = t.value.trim(); ctx.save(); } return true; }
    if (ds.hcat !== undefined) { const h = findHabit(ctx, ds.hcat); if (h) { h.cat = t.value; ctx.save(); } return true; }
    if (ds.htarget !== undefined) { const h = findHabit(ctx, ds.htarget); if (h) { h.target = clampTarget(t.value, 1); ctx.save(); ctx.rerender(); } return true; }
    return false;
  },
  enterMap: { 'h-name': 'add-habit', 'h-target': 'add-habit' }
};
