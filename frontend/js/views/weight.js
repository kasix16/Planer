// Widok: Waga.
import { esc, num, iso, fmtDate, kg, kgDiff } from '../core/utils.js';

const twoCols = (ctx) => { const g = ctx.$('#w-grid'); if (g) g.style.gridTemplateColumns = ctx.win.innerWidth < 900 ? '1fr' : 'minmax(0,2fr) minmax(280px,1fr)'; };

/** Ostatni pomiar nie późniejszy niż `days` dni przed `now`. */
export function entryBefore(sorted, now, days) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days); const k = iso(d);
  let e = null; for (const x of sorted) if (x.date <= k) e = x; return e;
}

function render(ctx) {
  const W = ctx.data().weight; const now = ctx.now; const range = ctx.state.wRange;
  const list = W.entries.slice().sort((a, b) => a.date.localeCompare(b.date));
  const first = list[0], last = list[list.length - 1];
  const goal = num(W.goal);
  const m30 = entryBefore(list, now, 30);
  const toGoal = last && goal ? last.kg - goal : null;
  const from = range ? iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - range)) : '';
  const shown = list.filter((e) => !from || e.date >= from);
  const hist = list.slice().reverse().map((e, i, arr) => {
    const prev = arr[i + 1];
    return `<tr><td>${fmtDate(e.date)}</td><td class="num"><b>${kg(e.kg)}</b></td>
      <td class="num muted">${prev ? kgDiff(e.kg - prev.kg) : '—'}</td><td>${esc(e.note || '')}</td>
      <td style="width:30px"><button class="x" style="opacity:.7" data-act="del-weight" data-id="${esc(e.id)}" title="Usuń">×</button></td></tr>`;
  }).join('');
  const rb = (v, label) => `<button class="${range === v ? 'active' : ''}" data-act="wrange" data-v="${v}">${label}</button>`;
  ctx.$('#view-waga').innerHTML = `
    <div class="script-title" style="text-align:left">Waga</div>
    <div class="kpis section-gap">
      <div class="kpi"><div class="lbl">Aktualna waga</div><div class="val">${last ? kg(last.kg) : '—'}</div><div class="muted">${last ? fmtDate(last.date) : 'brak pomiarów'}</div></div>
      <div class="kpi"><div class="lbl">Od początku</div><div class="val">${list.length > 1 ? kgDiff(last.kg - first.kg) : '—'}</div><div class="muted">${list.length > 1 ? 'od ' + fmtDate(first.date) : ''}</div></div>
      <div class="kpi"><div class="lbl">Ostatnie 30 dni</div><div class="val">${m30 && m30 !== last ? kgDiff(last.kg - m30.kg) : '—'}</div><div class="muted">${m30 && m30 !== last ? 'od ' + fmtDate(m30.date) : ''}</div></div>
      <div class="kpi"><div class="lbl">Cel</div>
        <div class="val"><input class="inp" style="width:110px;text-align:center;font-family:var(--serif);font-size:18px" inputmode="decimal" data-wgoal="1" placeholder="np. 60" value="${goal ? String(goal).replace('.', ',') : ''}"></div>
        <div class="muted">${toGoal === null ? 'wpisz cel (kg)' : Math.abs(toGoal) < 0.05 ? 'cel osiągnięty 🎉' : 'do celu: ' + kg(Math.abs(toGoal))}</div></div>
    </div>
    <div class="grid section-gap" style="grid-template-columns:minmax(0,2fr) minmax(280px,1fr);align-items:start" id="w-grid">
      <div class="card"><div class="card-title">Wykres wagi</div>
        <div class="card-body" style="padding-bottom:0;text-align:center"><div class="range">${rb(30, '30 dni')}${rb(90, '3 mies.')}${rb(365, 'Rok')}${rb(0, 'Wszystko')}</div></div>
        <div class="chart-box tall"><canvas id="ch-weight"></canvas></div></div>
      <div class="stack">
        <div class="card"><div class="card-title">Dodaj pomiar</div><div class="card-body">
          <div class="form-col">
            <input type="date" class="inp" id="wg-date" value="${iso(now)}">
            <input class="inp" id="wg-kg" inputmode="decimal" placeholder="Waga w kg, np. 62,4">
            <input class="inp" id="wg-note" placeholder="Notatka (opcjonalnie)">
            <button class="btn" data-act="add-weight">+ Zapisz pomiar</button>
          </div>
          <div class="muted" style="margin-top:8px">Jeden pomiar na dzień — nowy wpis z tą samą datą zastąpi poprzedni.</div>
        </div></div>
        <div class="card"><div class="card-title">Historia</div>
          ${list.length ? `<div style="max-height:360px;overflow-y:auto"><table class="t"><thead><tr><th>Data</th><th class="num">Waga</th><th class="num">Zmiana</th><th>Notatka</th><th></th></tr></thead><tbody>${hist}</tbody></table></div>`
            : '<div class="empty">Dodaj pierwszy pomiar ✨</div>'}</div>
      </div>
    </div>`;
  twoCols(ctx);
  const sets = [{ label: 'Waga', data: shown.map((e) => e.kg), borderColor: '#954063', backgroundColor: 'rgba(233,196,209,.45)', pointBackgroundColor: '#954063', pointRadius: shown.length > 60 ? 0 : 3, tension: .3, fill: true }];
  if (goal) sets.push({ label: 'Cel', data: shown.map(() => goal), borderColor: '#b77a92', borderDash: [6, 5], borderWidth: 1.5, pointRadius: 0, fill: false });
  ctx.chart('ch-weight', {
    type: 'line',
    data: { labels: shown.map((e) => fmtDate(e.date).slice(0, range && range <= 90 ? 5 : 10)), datasets: sets },
    options: { plugins: { legend: { display: !!goal, position: 'bottom' }, emptyText: { text: list.length ? 'Brak pomiarów w tym okresie' : 'Dodaj pierwszy pomiar' },
      tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}: ${kg(c.raw)}` } } },
      scales: { y: { display: shown.length > 0, grace: '5%', grid: { color: '#f5e0e8' }, ticks: { callback: (v) => v + ' kg' } }, x: { display: shown.length > 0, grid: { display: false }, ticks: { maxTicksLimit: 8 } } } }
  });
}

export default {
  id: 'waga',
  render,
  resize: twoCols,
  actions: {
    'add-weight'(ctx) {
      const $ = ctx.$; const v = num($('#wg-kg').value);
      if (v <= 0 || v > 400) { ctx.toast('Wpisz wagę w kg'); $('#wg-kg').focus(); return; }
      const date = $('#wg-date').value || iso(ctx.now); const W = ctx.data().weight;
      W.entries = W.entries.filter((e) => e.date !== date);
      W.entries.push({ id: ctx.store.uid(), date, kg: Math.round(v * 10) / 10, note: $('#wg-note').value.trim() });
      ctx.save(); ctx.rerender(); ctx.toast('Zapisano pomiar');
    },
    'del-weight'(ctx, el) {
      if (!ctx.confirm('Usunąć ten pomiar?')) return;
      const W = ctx.data().weight; W.entries = W.entries.filter((e) => e.id !== el.dataset.id); ctx.save(); ctx.rerender();
    },
    wrange(ctx, el) { ctx.state.wRange = +el.dataset.v; ctx.rerender(); }
  },
  change(ctx, t) {
    if (t.dataset.wgoal === undefined) return false;
    ctx.data().weight.goal = Math.max(0, num(t.value)); ctx.save(); ctx.rerender(); return true;
  },
  enterMap: { 'wg-kg': 'add-weight', 'wg-note': 'add-weight' }
};
