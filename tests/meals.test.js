const { test } = require('node:test');
const assert = require('node:assert/strict');
const { setup, plain } = require('./helpers/env');

const WEEK = '2026-03-16'; // poniedziałek tygodnia z 18.03.2026
const PREV = '2026-03-09';

test('pokazuje bieżący tydzień od poniedziałku i zaznacza dziś', (t) => {
  const env = setup({ hash: 'jadlospis' }); t.after(() => env.close());
  const nav = env.text('#view-jadlospis .month-nav');
  assert.match(nav, /Ten tydzień/);
  assert.match(nav, /16\.03\.2026 – 22\.03\.2026/);
  const cards = env.$$('.day-card');
  assert.equal(cards.length, 7);
  assert.equal(env.$$('textarea[data-meal]').length, 28);
  assert.equal(cards.findIndex((c) => c.classList.contains('is-today')), 2, 'środa');
  assert.match(env.text('.day-card.is-today .card-title'), /Środa18\.03 · dziś/);
});

test('niedziela należy do tygodnia zaczętego w poniedziałek', (t) => {
  const env = setup({ hash: 'jadlospis', now: '2026-03-22T20:00:00' }); t.after(() => env.close());
  assert.match(env.text('#view-jadlospis .month-nav'), /16\.03\.2026 – 22\.03\.2026/);
});

test('wpisany posiłek zapisuje się, a wyczyszczenie usuwa pusty tydzień', (t) => {
  const env = setup({ hash: 'jadlospis' }); t.after(() => env.close());
  env.change('[data-meal="0|obiad"]', '  Pierogi ');
  assert.deepEqual(plain(env.saved().meals.weeks[WEEK]), { '0|obiad': 'Pierogi' });

  env.change('[data-meal="0|obiad"]', '  ');
  assert.equal(env.saved().meals.weeks[WEEK], undefined);
});

test('kopiowanie planu z poprzedniego tygodnia', (t) => {
  const prev = { '0|sniadanie': 'Owsianka', '4|kolacja': 'Pizza' };
  const env = setup({ hash: 'jadlospis', data: { meals: { weeks: { [PREV]: prev } } } });
  t.after(() => env.close());
  env.act('meal-copy');
  assert.equal(env.toast(), 'Skopiowano jadłospis');
  assert.equal(env.confirms.length, 0, 'pusty tydzień — bez pytania');
  assert.deepEqual(plain(env.saved().meals.weeks[WEEK]), prev);
  assert.equal(env.$('[data-meal="0|sniadanie"]').value, 'Owsianka');

  env.change('[data-meal="0|sniadanie"]', 'Jajecznica');
  assert.equal(env.saved().meals.weeks[PREV]['0|sniadanie'], 'Owsianka', 'poprzedni tydzień bez zmian');
});

test('kopiowanie pyta o zgodę, gdy tydzień ma już posiłki', (t) => {
  const env = setup({ hash: 'jadlospis', confirm: false, data: { meals: { weeks: { [PREV]: { '0|obiad': 'A' }, [WEEK]: { '0|obiad': 'B' } } } } });
  t.after(() => env.close());
  env.act('meal-copy');
  assert.equal(env.confirms.length, 1);
  assert.equal(env.data.meals.weeks[WEEK]['0|obiad'], 'B');
});

test('przycisk kopiowania jest tylko, gdy poprzedni tydzień ma posiłki', (t) => {
  const env = setup({ hash: 'jadlospis' }); t.after(() => env.close());
  assert.equal(env.$('[data-act="meal-copy"]'), null);
  assert.equal(env.$('[data-act="meal-clear"]'), null);
});

test('nawigacja między tygodniami i powrót', (t) => {
  const env = setup({ hash: 'jadlospis' }); t.after(() => env.close());
  env.act('mw', '[data-d="-7"]');
  assert.match(env.text('#view-jadlospis .month-nav'), /Poprzedni tydzień.*09\.03\.2026 – 15\.03\.2026/);
  env.act('mw', '[data-d="7"]');
  env.act('mw', '[data-d="7"]');
  assert.match(env.text('#view-jadlospis .month-nav'), /Następny tydzień/);
  env.act('mw-today');
  assert.match(env.text('#view-jadlospis .month-nav'), /Ten tydzień/);
});

test('czyszczenie tygodnia', (t) => {
  const env = setup({ hash: 'jadlospis', data: { meals: { weeks: { [WEEK]: { '0|obiad': 'A', '1|obiad': 'B' } } } } });
  t.after(() => env.close());
  assert.match(env.text('#view-jadlospis'), /Zaplanowane posiłki: 2 \/ 28/);
  env.act('meal-clear');
  assert.equal(env.saved().meals.weeks[WEEK], undefined);
  assert.match(env.text('#view-jadlospis'), /Zaplanowane posiłki: 0 \/ 28/);
});
