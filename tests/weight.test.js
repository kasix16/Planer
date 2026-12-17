const { test } = require('node:test');
const assert = require('node:assert/strict');
const { setup, plain } = require('./helpers/env');

const kpi = (env, label) => {
  const k = env.$$('#view-waga .kpi').find((el) => env.text(el.querySelector('.lbl')) === label);
  return env.text(k);
};
const entry = (id, date, kg, note = '') => ({ id, date, kg, note });

test('dodanie pomiaru zaokrągla do 0,1 kg', (t) => {
  const env = setup({ hash: 'waga' }); t.after(() => env.close());
  env.fill('#wg-kg', '62,46');
  env.fill('#wg-note', ' rano ');
  env.act('add-weight');
  assert.equal(env.toast(), 'Zapisano pomiar');
  const [e] = env.saved().weight.entries;
  assert.deepEqual({ date: e.date, kg: e.kg, note: e.note }, { date: '2026-03-18', kg: 62.5, note: 'rano' });
  assert.match(kpi(env, 'Aktualna waga'), /62,5 kg/);
});

test('nieprawidłowa waga jest odrzucana', (t) => {
  const env = setup({ hash: 'waga' }); t.after(() => env.close());
  for (const v of ['', '0', '-5', '401', 'abc']) {
    env.fill('#wg-kg', v);
    env.act('add-weight');
    assert.equal(env.toast(), 'Wpisz wagę w kg', `wartość „${v}”`);
  }
  assert.equal(env.data.weight.entries.length, 0);
});

test('jeden pomiar na dzień — nowy zastępuje stary', (t) => {
  const env = setup({ hash: 'waga', data: { weight: { goal: 0, entries: [entry('a', '2026-03-18', 63)] } } });
  t.after(() => env.close());
  env.fill('#wg-kg', '62');
  env.enter('#wg-kg');
  const entries = env.saved().weight.entries;
  assert.equal(entries.length, 1);
  assert.equal(entries[0].kg, 62);
});

test('zmiany: od początku, z 30 dni i do celu', (t) => {
  const env = setup({ hash: 'waga', data: { weight: { goal: 0, entries: [
    entry('a', '2025-12-01', 66),
    entry('c', '2026-03-17', 63.2),
    entry('b', '2026-02-10', 64.5)
  ] } } });
  t.after(() => env.close());
  assert.match(kpi(env, 'Aktualna waga'), /63,2 kg ?17\.03\.2026/);
  assert.match(kpi(env, 'Od początku'), /−2,8 kg ?od 01\.12\.2025/);
  assert.match(kpi(env, 'Ostatnie 30 dni'), /−1,3 kg ?od 10\.02\.2026/);
  assert.match(kpi(env, 'Cel'), /wpisz cel/);

  env.change('[data-wgoal]', '60');
  assert.equal(env.saved().weight.goal, 60);
  assert.match(kpi(env, 'Cel'), /do celu: 3,2 kg/);
  env.change('[data-wgoal]', '63,2');
  assert.match(kpi(env, 'Cel'), /cel osiągnięty/);
});

test('historia od najnowszego ze zmianą względem poprzedniego', (t) => {
  const env = setup({ hash: 'waga', data: { weight: { goal: 0, entries: [entry('a', '2026-03-01', 64), entry('b', '2026-03-10', 64.4)] } } });
  t.after(() => env.close());
  const rows = env.$$('#view-waga tbody tr').map((r) => env.text(r));
  assert.match(rows[0], /^10\.03\.2026 ?64,4 kg \+0,4 kg/);
  assert.match(rows[1], /^01\.03\.2026 ?64,0 kg —/);
});

test('usunięcie pomiaru wymaga potwierdzenia', (t) => {
  const env = setup({ hash: 'waga', confirm: false, data: { weight: { goal: 0, entries: [entry('a', '2026-03-01', 64)] } } });
  t.after(() => env.close());
  env.act('del-weight', '[data-id="a"]');
  assert.equal(env.data.weight.entries.length, 1);
});

test('wybór zakresu wykresu', (t) => {
  const env = setup({ hash: 'waga' }); t.after(() => env.close());
  assert.equal(env.text('.range button.active'), '3 mies.');
  env.act('wrange', '[data-v="0"]');
  assert.equal(env.text('.range button.active'), 'Wszystko');
  assert.deepEqual(plain(env.data.weight.entries), []);
});
