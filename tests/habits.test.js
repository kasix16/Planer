const { test } = require('node:test');
const assert = require('node:assert/strict');
const { setup, plain } = require('./helpers/env');

const kpi = (env, label) => {
  const k = env.$$('#view-nawyki .kpi').find((el) => env.text(el.querySelector('.lbl')) === label);
  return env.text(k.querySelector('.val'));
};
const addHabit = (env, name, target) => {
  env.fill('#h-name', name);
  if (target !== undefined) env.fill('#h-target', target);
  env.act('add-habit');
};

test('dodawanie nawyku z ograniczeniem celu do 1–7', (t) => {
  const env = setup({ hash: 'nawyki' }); t.after(() => env.close());
  addHabit(env, '  Spacer ', '3');
  addHabit(env, 'Woda', '12');
  addHabit(env, 'Czytanie', 'abc');
  const list = env.saved().habits.list;
  assert.deepEqual(list.map((h) => [h.name, h.target, h.cat]), [
    ['Spacer', 3, 'Zdrowie i forma'], ['Woda', 7, 'Zdrowie i forma'], ['Czytanie', 7, 'Zdrowie i forma']
  ]);
  assert.equal(kpi(env, 'Nawyki'), '3');
});

test('nawyk bez nazwy nie jest dodawany', (t) => {
  const env = setup({ hash: 'nawyki' }); t.after(() => env.close());
  addHabit(env, '   ');
  assert.equal(env.data.habits.list.length, 0);
  assert.match(env.text('#view-nawyki'), /Nie masz jeszcze nawyków/);
});

test('odhaczanie dni zapisuje posortowaną listę i liczy realizację', (t) => {
  const env = setup({ hash: 'nawyki', data: { habits: { list: [{ id: 'h1', name: 'Spacer', cat: 'Dom', target: 7 }] } } });
  t.after(() => env.close());
  env.change('[data-hd="h1|18"]', true);
  env.change('[data-hd="h1|2"]', true);
  env.change('[data-hd="h1|10"]', true);
  assert.deepEqual(env.saved().habits.checks['2026-03'].h1, [2, 10, 18]);
  assert.equal(kpi(env, 'Odhaczone'), '3');
  assert.equal(kpi(env, 'Dziś'), '1 / 1');
  assert.equal(kpi(env, 'Realizacja celu'), '10%'); // 3 z 31 dni

  env.change('[data-hd="h1|10"]', false);
  assert.deepEqual(env.saved().habits.checks['2026-03'].h1, [2, 18]);
});

test('cel tygodniowy przelicza się na miesiąc', (t) => {
  const checks = { '2026-03': { h1: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14] } };
  const env = setup({ hash: 'nawyki', data: { habits: { list: [{ id: 'h1', name: 'Siłownia', cat: 'Dom', target: 3.5 }], checks } } });
  t.after(() => env.close());
  // 3,5 × 31 / 7 = 15,5 → 14 / 15,5 ≈ 90%
  assert.equal(env.text('#view-nawyki tbody .pct'), '90%');
  env.change('[data-htarget="h1"]', '2');
  assert.ok(env.$('#view-nawyki tbody tr').classList.contains('goal'), 'cel osiągnięty → wiersz oznaczony');
  env.change('[data-htarget="h1"]', '99');
  assert.equal(env.data.habits.list[0].target, 7);
});

test('zmiana nazwy i kategorii nawyku (pusta nazwa ignorowana)', (t) => {
  const env = setup({ hash: 'nawyki', data: { habits: { list: [{ id: 'h1', name: 'Spacer', cat: 'Dom', target: 7 }] } } });
  t.after(() => env.close());
  env.change('[data-hname="h1"]', '  Długi spacer ');
  env.change('[data-hcat="h1"]', 'Hobby');
  env.change('[data-hname="h1"]', '   ');
  assert.deepEqual(plain(env.saved().habits.list[0]), { id: 'h1', name: 'Długi spacer', cat: 'Hobby', target: 7 });
});

test('kolejne miesiące mają osobne odhaczenia', (t) => {
  const env = setup({ hash: 'nawyki', data: { habits: { list: [{ id: 'h1', name: 'Spacer', cat: 'Dom', target: 7 }], checks: { '2026-03': { h1: [1] } } } } });
  t.after(() => env.close());
  env.act('hm', '[data-d="1"]');
  assert.equal(env.text('#view-nawyki .month-name'), 'Kwiecień 2026');
  assert.equal(env.$$('#view-nawyki th.day').length, 30);
  assert.equal(kpi(env, 'Odhaczone'), '0');
  assert.equal(kpi(env, 'Dziś'), '—');
});

test('nazwa nawyku jest escapowana (brak wstrzyknięcia HTML)', (t) => {
  const env = setup({ hash: 'nawyki' }); t.after(() => env.close());
  addHabit(env, '<img src=x onerror="window.pwned=1">');
  assert.equal(env.$('#view-nawyki img'), null);
  assert.equal(env.$('[data-hname]').value, '<img src=x onerror="window.pwned=1">');
  assert.equal(env.window.pwned, undefined);
});

test('usuwanie nawyku po potwierdzeniu', (t) => {
  const env = setup({ hash: 'nawyki', data: { habits: { list: [{ id: 'h1', name: 'Spacer', cat: 'Dom', target: 7 }] } } });
  t.after(() => env.close());
  env.act('del-habit', '[data-id="h1"]');
  assert.match(env.confirms[0], /Spacer/);
  assert.equal(env.saved().habits.list.length, 0);
});
