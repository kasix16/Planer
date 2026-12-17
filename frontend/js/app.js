// Mój Planer — nawigacja, obsługa zdarzeń i wspólny kontekst widoków.
import { createUI } from './core/ui.js';
import { weekStart } from './core/utils.js';
import budget from './views/budget.js';
import finanse from './views/finanse.js';
import habits from './views/habits.js';
import meals from './views/meals.js';
import gym from './views/gym.js';
import weight from './views/weight.js';
import wishlist from './views/wishlist.js';
import profile, { renderMe, bindAvatarInput } from './views/profile.js';

const VIEWS = [budget, finanse, habits, meals, gym, weight, wishlist];
const MORE_TABS = ['finanse', 'jadlospis', 'waga', 'wishlista'];

/**
 * Uruchamia interfejs na danym oknie.
 * @param {Window} win
 * @param {ReturnType<import('./core/store.js').createStore>} store
 * @param {{ now?: Date }} [opts]
 */
export function createApp(win, store, opts = {}) {
  const doc = win.document;
  const ui = createUI(win);
  const now = opts.now || new Date();
  const views = Object.fromEntries(VIEWS.map((v) => [v.id, v]));

  const actions = {};
  for (const v of [...VIEWS, profile]) for (const [name, fn] of Object.entries(v.actions || {})) {
    if (actions[name]) throw new Error(`Akcja „${name}” jest zdefiniowana dwa razy`);
    actions[name] = fn;
  }
  const enterMap = Object.assign({}, ...VIEWS.map((v) => v.enterMap || {}));

  let current = 'budzet';
  const ctx = {
    win, doc, store, now, ...ui,
    data: () => store.data,
    save: () => store.save(),
    confirm: (msg) => win.confirm(msg),
    prompt: (msg, def) => win.prompt(msg, def),
    state: {
      bv: { y: now.getFullYear(), m: now.getMonth() }, // miesiąc budżetu i finansów
      hv: { y: now.getFullYear(), m: now.getMonth() }, // miesiąc nawyków
      gv: { y: now.getFullYear(), m: now.getMonth() }, // miesiąc kalendarza treningów
      mealWeek: weekStart(now),
      wRange: 90, // dni na wykresie wagi; 0 = wszystko
      gymExercise: '', gymExerciseManual: false
    },
    get current() { return current; },
    rerender: () => views[current].render(ctx),
    show,
    toggleMore
  };

  function toggleMore(force) {
    const m = ui.$('#more'); if (!m) return;
    const open = force === undefined ? !m.classList.contains('open') : force;
    m.classList.toggle('open', open); m.setAttribute('aria-hidden', open ? 'false' : 'true');
  }

  function show(tab) {
    if (!views[tab]) tab = 'budzet';
    current = tab;
    ui.$$('button[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    const more = ui.$('#more-btn'); if (more) more.classList.toggle('active', MORE_TABS.includes(tab));
    toggleMore(false);
    ui.$$('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + tab));
    if (win.location.hash !== '#' + tab) win.history.replaceState(null, '', '#' + tab);
    views[tab].render(ctx);
    if (views[tab].afterShow) views[tab].afterShow(ctx);
  }

  const handlers = {
    click(e) {
      const tabBtn = e.target.closest('button[data-tab]');
      if (tabBtn) { if (tabBtn.dataset.tab !== current) win.scrollTo(0, 0); show(tabBtn.dataset.tab); return; }
      if (e.target.id === 'more') { toggleMore(false); return; }
      const el = e.target.closest('[data-act]'); if (!el) return;
      const a = el.dataset.act;
      if (a === 'more') { toggleMore(); return; }
      if (a === 'close-modal') { ui.closeModal(); return; }
      if (a === 'quick-add') {
        toggleMore(false); show('finanse'); win.scrollTo(0, 0);
        win.setTimeout(() => { const f = ui.$('#tx-amount'); if (f) f.focus(); }, 60);
        return;
      }
      if (actions[a]) actions[a](ctx, el, e);
    },
    change(e) {
      for (const v of VIEWS) if (v.change && v.change(ctx, e.target)) return;
    },
    keydown(e) {
      if (e.key === 'Escape') { ui.closeModal(); toggleMore(false); return; }
      if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
      const t = e.target;
      for (const v of VIEWS) if (v.enter && v.enter(ctx, t)) return;
      if (enterMap[t.id]) { const b = ui.$(`[data-act="${enterMap[t.id]}"]`); if (b) b.click(); return; }
      if (t.classList.contains('cell')) t.blur();
    },
    hashchange() { show(win.location.hash.slice(1)); },
    resize() { const v = views[current]; if (v.resize) v.resize(ctx); },
    online() { renderMe(ctx); },
    offline() { renderMe(ctx); }
  };
  doc.addEventListener('click', handlers.click);
  doc.addEventListener('change', handlers.change);
  doc.addEventListener('keydown', handlers.keydown);
  for (const ev of ['hashchange', 'resize', 'online', 'offline']) win.addEventListener(ev, handlers[ev]);
  bindAvatarInput(ctx);

  store.onChange(() => {
    renderMe(ctx);
    if (store.dataChanged) { store.dataChanged = false; if (!ui.modalOpen()) ctx.rerender(); }
  });

  renderMe(ctx);
  show(win.location.hash.slice(1) || 'budzet');
  return ctx;
}
