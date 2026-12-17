// Widok: Jadłospis tygodniowy.
import { esc, fmtDate, addDays, weekStart, iso } from '../core/utils.js';

const MEALS = [
  { id: 'sniadanie', name: 'Śniadanie', icon: '🥐' },
  { id: 'uczelnia', name: 'Na uczelnię', icon: '🎒' },
  { id: 'obiad', name: 'Obiad', icon: '🍲' },
  { id: 'kolacja', name: 'Kolacja', icon: '🌙' }
];
const DAY_NAMES = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota', 'Niedziela'];
const hasMeals = (plan) => Object.values(plan).some((v) => v && String(v).trim());

function weekPlan(ctx, key, create) {
  const W = ctx.data().meals.weeks;
  if (!W[key] && create) W[key] = {};
  return W[key] || {};
}

function render(ctx) {
  const week = ctx.state.mealWeek;
  const plan = weekPlan(ctx, week, false);
  const thisWeek = weekStart(ctx.now); const today = iso(ctx.now);
  const end = addDays(week, 6);
  const filled = Object.values(plan).filter((v) => v && String(v).trim()).length;
  const prevHas = hasMeals(weekPlan(ctx, addDays(week, -7), false));
  const label = week === thisWeek ? 'Ten tydzień' : week === addDays(thisWeek, 7) ? 'Następny tydzień' : week === addDays(thisWeek, -7) ? 'Poprzedni tydzień' : 'Tydzień';
  const days = DAY_NAMES.map((dn, i) => {
    const date = addDays(week, i);
    const fields = MEALS.map((m) => {
      const k = i + '|' + m.id;
      return `<label class="meal"><span>${m.icon} ${m.name}</span>
        <textarea class="inp" rows="2" data-meal="${k}" placeholder="—">${esc(plan[k] || '')}</textarea></label>`;
    }).join('');
    return `<div class="card day-card ${date === today ? 'is-today' : ''}">
      <div class="card-title">${dn}<small>${fmtDate(date).slice(0, 5)}${date === today ? ' · dziś' : ''}</small></div>
      <div class="card-body">${fields}</div></div>`;
  }).join('');
  ctx.$('#view-jadlospis').innerHTML = `
    <div class="row-between">
      <div class="script-title" style="text-align:left">Jadłospis</div>
      <div class="month-nav"><button class="btn soft round" data-act="mw" data-d="-7" aria-label="Poprzedni tydzień">‹</button>
        <div style="text-align:center;min-width:190px"><div class="month-name" style="font-size:20px;letter-spacing:.08em">${label}</div>
        <div class="muted">${fmtDate(week)} – ${fmtDate(end)}</div></div>
        <button class="btn soft round" data-act="mw" data-d="7" aria-label="Następny tydzień">›</button></div>
    </div>
    <div class="row-between section-gap">
      <div class="muted">Zaplanowane posiłki: <b>${filled} / 28</b>. Każdy nowy tydzień zaczyna się pusty — poprzednie zostają w historii (strzałka ‹).</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        ${week !== thisWeek ? '<button class="btn ghost small" data-act="mw-today">Wróć do tego tygodnia</button>' : ''}
        ${prevHas ? '<button class="btn soft small" data-act="meal-copy">Skopiuj z poprzedniego tygodnia</button>' : ''}
        ${filled ? '<button class="btn ghost small" data-act="meal-clear">Wyczyść tydzień</button>' : ''}
      </div>
    </div>
    <div class="week-grid section-gap">${days}</div>`;
}

export default {
  id: 'jadlospis',
  render,
  afterShow(ctx) {
    if (ctx.win.innerWidth < 560) { const t = ctx.$('.day-card.is-today'); if (t) ctx.win.setTimeout(() => t.scrollIntoView({ block: 'start' }), 50); }
  },
  actions: {
    mw(ctx, el) { ctx.state.mealWeek = addDays(ctx.state.mealWeek, +el.dataset.d); ctx.rerender(); },
    'mw-today'(ctx) { ctx.state.mealWeek = weekStart(ctx.now); ctx.rerender(); },
    'meal-copy'(ctx) {
      const week = ctx.state.mealWeek;
      if (hasMeals(weekPlan(ctx, week, false)) && !ctx.confirm('Zastąpić posiłki w tym tygodniu posiłkami z poprzedniego?')) return;
      ctx.data().meals.weeks[week] = { ...weekPlan(ctx, addDays(week, -7), false) };
      ctx.save(); ctx.rerender(); ctx.toast('Skopiowano jadłospis');
    },
    'meal-clear'(ctx) {
      if (!ctx.confirm('Wyczyścić wszystkie posiłki w tym tygodniu?')) return;
      delete ctx.data().meals.weeks[ctx.state.mealWeek]; ctx.save(); ctx.rerender();
    }
  },
  change(ctx, t) {
    if (t.dataset.meal === undefined) return false;
    const week = ctx.state.mealWeek; const p = weekPlan(ctx, week, true); const v = t.value.trim();
    if (v) p[t.dataset.meal] = v; else delete p[t.dataset.meal];
    if (!Object.keys(p).length) delete ctx.data().meals.weeks[week];
    ctx.save(); return true;
  }
};
