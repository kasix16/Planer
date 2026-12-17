// Widok: Plan treningowy, zapis sesji, szablony.
import { MONTHS, DOW, esc, num, mkey, daysIn, dowIdx, fmtDate, shift, weekStart, iso } from '../core/utils.js';

/** Objętość treningu: suma kg × powtórzenia. */
export const volume = (log) => log.exercises.reduce((a, e) => a + e.sets.reduce((b, s) => b + num(s.kg) * num(s.reps), 0), 0);
export const sortLogs = (logs) => logs.slice().sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id));
/** Serie z ostatniego treningu, w którym było dane ćwiczenie. */
export function lastSets(logs, name) {
  for (const l of sortLogs(logs)) { const e = l.exercises.find((x) => x.name === name); if (e && e.sets.length) return e.sets; }
  return [];
}

const twoCols = (ctx, id) => { const g = ctx.$(id); if (g) g.style.gridTemplateColumns = ctx.win.innerWidth < 900 ? '1fr' : 'minmax(0,2fr) minmax(280px,1fr)'; };

function render(ctx) {
  const { gv } = ctx.state; const now = ctx.now; const today = iso(now);
  const GY = ctx.data().gym; const logs = sortLogs(GY.logs);
  const mk = mkey(now.getFullYear(), now.getMonth()); const ws = weekStart(now);
  const thisMonth = logs.filter((l) => l.date.startsWith(mk)).length;
  const thisWeek = logs.filter((l) => l.date >= ws && l.date <= today).length;
  const tpls = GY.templates.map((t) => `<div class="card">
      <div class="tpl-head"><div><div class="tpl-name">${esc(t.name)} ${esc(t.emoji || '')}</div><div class="muted">${t.exercises.length} ćwiczeń</div></div></div>
      <ul class="ex-list">${t.exercises.map((e) => `<li><span>${esc(e.name)}</span><span class="sr">${esc(e.sets)} × ${esc(e.reps)}</span></li>`).join('')}</ul>
      <div class="tpl-foot"><button class="btn" data-act="start-wo" data-id="${esc(t.id)}">▶ Zacznij trening</button><button class="btn ghost" data-act="edit-tpl" data-id="${esc(t.id)}">Edytuj</button></div>
    </div>`).join('');
  const cmk = mkey(gv.y, gv.m); const days = new Set(logs.filter((l) => l.date.startsWith(cmk)).map((l) => +l.date.slice(8, 10)));
  const off = dowIdx(gv.y, gv.m, 1); let cal = DOW.map((d) => `<div class="dn">${d}</div>`).join('') + '<div></div>'.repeat(off);
  for (let d = 1; d <= daysIn(gv.y, gv.m); d++) {
    const td = gv.y === now.getFullYear() && gv.m === now.getMonth() && d === now.getDate();
    cal += `<div class="c ${days.has(d) ? 'on' : ''} ${td ? 'td' : ''}">${d}</div>`;
  }
  const names = [...new Set([...logs.flatMap((l) => l.exercises.map((e) => e.name)), ...GY.templates.flatMap((t) => t.exercises.map((e) => e.name))])];
  const st = ctx.state;
  if (!st.gymExerciseManual || !names.includes(st.gymExercise)) st.gymExercise = logs[0] && logs[0].exercises[0] ? logs[0].exercises[0].name : (names[0] || '');
  const hist = logs.slice(0, 20).map((l) => `<details class="hist-item"><summary><span><b>${fmtDate(l.date)}</b> · ${esc(l.name)}</span><span class="muted">${Math.round(volume(l)).toLocaleString('pl-PL')} kg obj.</span></summary>
      <div class="det">${l.exercises.map((e) => `<div><b>${esc(e.name)}:</b> ${e.sets.map((s) => `${esc(s.kg || 0)} kg × ${esc(s.reps || 0)}`).join(', ')}</div>`).join('')}
      ${l.note ? `<div class="muted" style="margin-top:4px">📝 ${esc(l.note)}</div>` : ''}
      <button class="btn ghost small" style="margin-top:8px" data-act="del-log" data-id="${esc(l.id)}">Usuń trening</button></div></details>`).join('');
  ctx.$('#view-trening').innerHTML = `
    <div class="row-between"><div class="script-title" style="text-align:left">Plan treningowy</div><button class="btn soft" data-act="new-tpl">+ Nowy szablon</button></div>
    <div class="kpis section-gap">
      <div class="kpi"><div class="lbl">W tym tygodniu</div><div class="val">${thisWeek}</div></div>
      <div class="kpi"><div class="lbl">W tym miesiącu</div><div class="val">${thisMonth}</div></div>
      <div class="kpi"><div class="lbl">Łącznie</div><div class="val">${logs.length}</div></div>
      <div class="kpi"><div class="lbl">Ostatni trening</div><div class="val" style="font-size:18px">${logs[0] ? fmtDate(logs[0].date) : '—'}</div></div>
    </div>
    <div class="grid section-gap" style="grid-template-columns:minmax(0,2fr) minmax(280px,1fr)" id="gym-grid">
      <div class="grid g2" style="align-content:start">${tpls}</div>
      <div class="stack">
        <div class="card"><div class="card-title">Kalendarz treningów</div><div class="card-body">
          <div class="month-nav" style="justify-content:center;margin:0 0 10px"><button class="btn soft round" data-act="gm" data-d="-1">‹</button><b style="min-width:140px;text-align:center">${MONTHS[gv.m]} ${gv.y}</b><button class="btn soft round" data-act="gm" data-d="1">›</button></div>
          <div class="cal">${cal}</div></div></div>
        <div class="card"><div class="card-title">Postęp</div><div class="card-body" style="padding-bottom:0">
          <select class="inp" style="width:100%" data-gymex="1">${names.map((n) => `<option ${n === st.gymExercise ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
          <div class="chart-box"><canvas id="ch-gym"></canvas></div></div>
        <div class="card"><div class="card-title">Historia</div><div class="card-body">${hist || '<div class="empty">Tu pojawią się zapisane treningi.</div>'}</div></div>
      </div>
    </div>`;
  twoCols(ctx, '#gym-grid');
  const pts = logs.slice().reverse().map((l) => {
    const e = l.exercises.find((x) => x.name === st.gymExercise); if (!e || !e.sets.length) return null;
    return { x: fmtDate(l.date).slice(0, 5), y: Math.max(...e.sets.map((s) => num(s.kg))) };
  }).filter(Boolean);
  ctx.chart('ch-gym', {
    type: 'line',
    data: { labels: pts.map((p) => p.x), datasets: [{ label: 'Największy ciężar (kg)', data: pts.map((p) => p.y), borderColor: '#954063', backgroundColor: '#e9c4d1', pointBackgroundColor: '#954063', tension: .25, fill: true }] },
    options: { plugins: { legend: { display: false }, emptyText: { text: 'Zapisz trening, a tu zobaczysz postęp' },
      tooltip: { callbacks: { label: (c) => ` ${c.raw} kg` } } }, scales: { y: { beginAtZero: false, grid: { color: '#f5e0e8' }, ticks: { callback: (v) => v + ' kg' } }, x: { grid: { display: false } } } }
  });
}

function setRow(i, s, target) {
  return `<div class="set-row"><span class="lbl">Seria ${i + 1}</span>
    <input class="inp" inputmode="decimal" data-kg placeholder="kg" value="${esc(s && s.kg !== undefined ? s.kg : '')}">
    <input class="inp" inputmode="numeric" data-reps placeholder="powt. (${esc(target)})" value="${esc(s && s.reps !== undefined ? s.reps : '')}">
    <button class="x" style="opacity:.7" data-act="rm-set" title="Usuń serię">×</button></div>`;
}
function openWorkout(ctx, tplId) {
  const GY = ctx.data().gym; const t = GY.templates.find((x) => x.id === tplId); if (!t) return;
  const blocks = t.exercises.map((e) => {
    const prev = lastSets(GY.logs, e.name); const n = Math.max(1, num(e.sets) || prev.length || 3);
    const rows = Array.from({ length: n }, (_, i) => setRow(i, prev[i] ? { kg: prev[i].kg, reps: '' } : null, e.reps)).join('');
    return `<div class="log-ex" data-ex="${esc(e.name)}"><h4><span>${esc(e.name)}</span><small>cel: ${esc(e.sets)} × ${esc(e.reps)}${prev.length ? ` · ostatnio: ${prev.map((s) => esc(s.kg || 0)).join('/')} kg` : ''}</small></h4>
      <div data-sets>${rows}</div><div style="padding:4px 12px 10px"><button class="btn ghost small" data-act="add-set" data-target="${esc(e.reps)}">+ seria</button></div></div>`;
  }).join('');
  ctx.modal(`<div class="card-title">${esc(t.name)} ${esc(t.emoji || '')}</div><div class="card-body">
    <div class="form-row" style="margin-bottom:12px"><label class="muted" style="flex:0 0 auto">Data</label><input type="date" class="inp" id="wo-date" value="${iso(ctx.now)}"></div>
    <div class="muted" style="margin-bottom:10px">Ciężar podpowiada się z ostatniego treningu. Puste serie nie zostaną zapisane.</div>
    ${blocks}
    <input class="inp" id="wo-note" style="width:100%;margin-bottom:12px" placeholder="Notatka (opcjonalnie)">
    <div class="row-between"><button class="btn ghost" data-act="close-modal">Anuluj</button><button class="btn" data-act="save-wo" data-id="${esc(t.id)}">Zapisz trening 💪</button></div>
  </div>`);
}
function saveWorkout(ctx, tplId) {
  const { $, $$ } = ctx;
  const t = ctx.data().gym.templates.find((x) => x.id === tplId);
  const exercises = $$('#modal .log-ex').map((b) => ({
    name: b.dataset.ex,
    sets: $$('.set-row', b).map((r) => ({ kg: num($('[data-kg]', r).value), reps: num($('[data-reps]', r).value) })).filter((s) => s.kg || s.reps)
  })).filter((e) => e.sets.length);
  if (!exercises.length) { ctx.toast('Wpisz przynajmniej jedną serię'); return; }
  ctx.data().gym.logs.push({ id: ctx.store.uid(), date: $('#wo-date').value || iso(ctx.now), templateId: tplId, name: (t ? t.name + ' ' + (t.emoji || '') : 'Trening').trim(), exercises, note: $('#wo-note').value.trim() });
  ctx.save(); ctx.closeModal(); ctx.rerender(); ctx.toast('Zapisano trening 💪');
}
function exRow(e) {
  return `<div class="set-row" style="grid-template-columns:1fr 70px 80px 34px;padding:4px 0" data-exrow>
    <input class="inp" data-exname placeholder="Nazwa ćwiczenia" value="${esc(e ? e.name : '')}">
    <input class="inp" data-exsets inputmode="numeric" placeholder="serie" value="${esc(e ? e.sets : 3)}">
    <input class="inp" data-exreps placeholder="powt." value="${esc(e ? e.reps : '10')}">
    <button class="x" style="opacity:.7" data-act="rm-exrow">×</button></div>`;
}
function openTemplate(ctx, id) {
  const t = id ? ctx.data().gym.templates.find((x) => x.id === id) : { id: '', name: '', emoji: '🩷', exercises: [] };
  if (!t) return;
  ctx.modal(`<div class="card-title">${id ? 'Edytuj szablon' : 'Nowy szablon'}</div><div class="card-body">
    <div class="form-row" style="margin-bottom:12px"><input class="inp" id="tp-name" placeholder="Nazwa, np. glute day" value="${esc(t.name)}">
      <input class="inp" id="tp-emoji" style="flex:0 0 70px;text-align:center" value="${esc(t.emoji || '')}" placeholder="💗"></div>
    <div class="muted" style="display:grid;grid-template-columns:1fr 70px 80px 34px;gap:8px"><span>Ćwiczenie</span><span>Serie</span><span>Powt.</span><span></span></div>
    <div id="tp-ex">${(t.exercises.length ? t.exercises : [null]).map(exRow).join('')}</div>
    <button class="btn ghost small" data-act="add-exrow" style="margin:8px 0 16px">+ ćwiczenie</button>
    <div class="row-between">${id ? `<button class="btn ghost" data-act="del-tpl" data-id="${esc(id)}" style="color:var(--red)">Usuń szablon</button>` : '<span></span>'}
      <div style="display:flex;gap:8px"><button class="btn ghost" data-act="close-modal">Anuluj</button><button class="btn" data-act="save-tpl" data-id="${esc(id)}">Zapisz</button></div></div>
  </div>`);
}
function saveTemplate(ctx, id) {
  const { $, $$ } = ctx;
  const name = $('#tp-name').value.trim(); if (!name) { ctx.toast('Podaj nazwę szablonu'); return; }
  const exercises = $$('#tp-ex [data-exrow]').map((r) => ({ name: $('[data-exname]', r).value.trim(), sets: num($('[data-exsets]', r).value) || 3, reps: $('[data-exreps]', r).value.trim() || '10' })).filter((e) => e.name);
  const T = ctx.data().gym.templates; const emoji = $('#tp-emoji').value.trim();
  const existing = id && T.find((x) => x.id === id);
  if (existing) Object.assign(existing, { name, emoji, exercises });
  else T.push({ id: ctx.store.uid(), name, emoji, exercises });
  ctx.save(); ctx.closeModal(); ctx.rerender(); ctx.toast('Zapisano szablon');
}

export default {
  id: 'trening',
  render,
  resize(ctx) { twoCols(ctx, '#gym-grid'); },
  actions: {
    gm(ctx, el) { shift(ctx.state.gv, +el.dataset.d); ctx.rerender(); },
    'start-wo'(ctx, el) { openWorkout(ctx, el.dataset.id); },
    'save-wo'(ctx, el) { saveWorkout(ctx, el.dataset.id); },
    'add-set'(ctx, el) { const box = el.closest('.log-ex').querySelector('[data-sets]'); box.insertAdjacentHTML('beforeend', setRow(box.children.length, null, el.dataset.target)); },
    'rm-set'(ctx, el) { const box = el.closest('[data-sets]'); el.closest('.set-row').remove(); ctx.$$('.lbl', box).forEach((l, i) => { l.textContent = 'Seria ' + (i + 1); }); },
    'edit-tpl'(ctx, el) { openTemplate(ctx, el.dataset.id); },
    'new-tpl'(ctx) { openTemplate(ctx, ''); },
    'add-exrow'(ctx) { ctx.$('#tp-ex').insertAdjacentHTML('beforeend', exRow(null)); },
    'rm-exrow'(ctx, el) { el.closest('[data-exrow]').remove(); },
    'save-tpl'(ctx, el) { saveTemplate(ctx, el.dataset.id); },
    'del-tpl'(ctx, el) {
      if (!ctx.confirm('Usunąć ten szablon? Zapisane treningi zostaną w historii.')) return;
      const GY = ctx.data().gym; GY.templates = GY.templates.filter((t) => t.id !== el.dataset.id); ctx.save(); ctx.closeModal(); ctx.rerender();
    },
    'del-log'(ctx, el) {
      if (!ctx.confirm('Usunąć ten trening z historii?')) return;
      const GY = ctx.data().gym; GY.logs = GY.logs.filter((l) => l.id !== el.dataset.id); ctx.save(); ctx.rerender();
    }
  },
  change(ctx, t) {
    if (t.dataset.gymex === undefined) return false;
    ctx.state.gymExercise = t.value; ctx.state.gymExerciseManual = true; ctx.rerender(); return true;
  }
};
