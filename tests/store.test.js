const { test } = require('node:test');
const assert = require('node:assert/strict');
const { setup, plain, KEY } = require('./helpers/env');

test('bez zapisanych danych ładuje dane domyślne', (t) => {
  const env = setup({ app: false }); t.after(() => env.close());
  const d = plain(env.data);
  assert.deepEqual(plain(d.budget.groups.map((g) => g.id)), ['przychody', 'rachunki', 'wydatki', 'jedzenie', 'moda', 'oszczednosci']);
  assert.equal(d.gym.templates.length, 4);
  assert.deepEqual(plain(d.budget.tx), []);
  assert.deepEqual(plain(d.weight), { goal: 0, entries: [] });
  assert.deepEqual(plain(d.profile), { name: '', avatar: '' });
  assert.equal(env.Store.cloud.enabled, false);
});

test('uzupełnia brakujące pola, nie ruszając zapisanych danych', (t) => {
  const tx = [{ id: 'a', date: '2026-03-01', group: 'jedzenie', cat: 'Kawa i przekąski', amount: 12 }];
  const env = setup({ app: false, data: { version: 1, budget: { tx, groups: [{ id: 'przychody', name: 'Moje', type: 'income', cats: ['X'] }] } } });
  t.after(() => env.close());
  const d = plain(env.data);
  assert.deepEqual(plain(d.budget.tx), tx);
  assert.deepEqual(plain(d.budget.groups), [{ id: 'przychody', name: 'Moje', type: 'income', cats: ['X'] }], 'zapisane grupy nie są nadpisywane');
  assert.deepEqual(plain(d.budget.months), {});
  assert.ok(Array.isArray(d.habits.list));
  assert.deepEqual(plain(d.meals), { weeks: {} });
  assert.equal(d.wishlist.cats.length, 7);
});

test('zastępuje pola o złym typie wartościami domyślnymi', (t) => {
  const env = setup({ app: false, data: { habits: { list: { zly: 'typ' } }, weight: 'x', budget: { tx: null } } });
  t.after(() => env.close());
  assert.deepEqual(plain(env.data.habits.list), []);
  assert.deepEqual(plain(env.data.weight), { goal: 0, entries: [] });
  assert.deepEqual(plain(env.data.budget.tx), []);
});

test('uszkodzony JSON w localStorage nie psuje aplikacji', (t) => {
  const env = setup({ app: false, data: '{to nie jest json' }); t.after(() => env.close());
  assert.equal(env.data.budget.groups.length, 6);
});

test('save() zapisuje dane i znacznik czasu w localStorage', (t) => {
  const env = setup({ app: false }); t.after(() => env.close());
  env.data.weight.goal = 58;
  env.Store.save();
  const saved = env.saved();
  assert.equal(saved.weight.goal, 58);
  assert.equal(saved.updatedAt, env.window.Date.now());
  assert.ok(saved.updatedAt > 0);
});

test('replace() uzupełnia dane, zapisuje je i powiadamia słuchaczy', (t) => {
  const env = setup({ app: false }); t.after(() => env.close());
  let calls = 0;
  env.Store.onChange(() => { calls++; });
  env.Store.replace({ weight: { goal: 61, entries: [] } });
  assert.equal(calls, 1);
  assert.equal(env.Store.dataChanged, true);
  assert.equal(env.data.weight.goal, 61);
  assert.equal(env.data.budget.groups.length, 6);
  assert.equal(JSON.parse(env.window.localStorage.getItem(KEY)).weight.goal, 61);
});

test('błąd w jednym słuchaczu nie blokuje pozostałych', (t) => {
  const env = setup({ app: false }); t.after(() => env.close());
  env.window.console.error = () => {};
  let ok = false;
  env.Store.onChange(() => { throw new Error('boom'); });
  env.Store.onChange(() => { ok = true; });
  env.Store.emit();
  assert.ok(ok);
});

test('uid() generuje unikalne identyfikatory', (t) => {
  const env = setup({ app: false }); t.after(() => env.close());
  const ids = new Set(Array.from({ length: 2000 }, () => env.Store.uid()));
  assert.equal(ids.size, 2000);
});
