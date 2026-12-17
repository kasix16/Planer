import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, defaultData, fill, KEY, STAMPS_KEY } from '../../frontend/js/core/store.js';
import { memoryStorage } from '../helpers/memory.js';

const make = (data, clock = () => 1000) => {
  const storage = memoryStorage(data === undefined ? {} : { [KEY]: typeof data === 'string' ? data : JSON.stringify(data) });
  return { storage, store: createStore({ storage, clock }) };
};

test('bez zapisanych danych ładuje dane domyślne', () => {
  const { store } = make();
  const d = store.data;
  assert.deepEqual(d.budget.groups.map((g) => g.id), ['przychody', 'rachunki', 'wydatki', 'jedzenie', 'moda', 'oszczednosci']);
  assert.deepEqual(d.gym.templates.map((t) => t.id), ['tpl-back', 'tpl-lower-2', 'tpl-lower', 'tpl-upper'], 'stałe id szablonów');
  assert.deepEqual(d.budget.tx, []);
  assert.deepEqual(d.weight, { goal: 0, entries: [] });
  assert.deepEqual(d.profile, { name: '', avatar: '' });
  assert.equal(d.updatedAt, 0);
  assert.equal(store.cloud.enabled, false);
});

test('uzupełnia brakujące pola, nie ruszając zapisanych danych', () => {
  const tx = [{ id: 'a', date: '2026-03-01', group: 'jedzenie', cat: 'Kawa i przekąski', amount: 12 }];
  const groups = [{ id: 'przychody', name: 'Moje', type: 'income', cats: ['X'] }];
  const { store } = make({ version: 1, budget: { tx, groups } });
  assert.deepEqual(store.data.budget.tx, tx);
  assert.deepEqual(store.data.budget.groups, groups);
  assert.deepEqual(store.data.budget.months, {});
  assert.deepEqual(store.data.meals, { weeks: {} });
  assert.equal(store.data.wishlist.cats.length, 7);
});

test('fill(): zły typ zastępuje wartością domyślną', () => {
  const out = fill({ habits: { list: { zly: 'typ' } }, weight: 'x', budget: { tx: null } }, defaultData());
  assert.deepEqual(out.habits.list, []);
  assert.deepEqual(out.weight, { goal: 0, entries: [] });
  assert.deepEqual(out.budget.tx, []);
});

test('uszkodzony JSON w localStorage nie psuje aplikacji', () => {
  assert.equal(make('{to nie jest json').store.data.budget.groups.length, 6);
  assert.equal(make('42').store.data.budget.groups.length, 6);
});

test('save() zapisuje dane, czas i znaczniki zmian', () => {
  let now = 5000;
  const { store, storage } = make(undefined, () => now);
  store.data.weight.goal = 58;
  store.save();
  const saved = JSON.parse(storage.getItem(KEY));
  assert.equal(saved.weight.goal, 58);
  assert.equal(saved.updatedAt, 5000);
  assert.deepEqual(JSON.parse(storage.getItem(STAMPS_KEY)), { '/weight/goal': 5000 });

  now = 7000;
  store.data.budget.tx.push({ id: 't1', date: '2026-03-01', amount: 5 });
  store.save();
  assert.equal(store.stamps['/budget/tx/t1'], 7000);
  assert.equal(store.stamps['/weight/goal'], 5000, 'niezmienione pole zachowuje znacznik');
  assert.ok(!('/updatedAt' in store.stamps), 'updatedAt nie jest śledzony');
});

test('save() usuwa znaczniki starsze niż 60 dni', () => {
  let now = 1000;
  const { store } = make(undefined, () => now);
  store.data.weight.goal = 1; store.save();
  now += 61 * 24 * 3600 * 1000;
  store.data.profile.name = 'A'; store.save();
  assert.deepEqual(Object.keys(store.stamps), ['/profile/name']);
});

test('save() wywołuje afterSave (wysyłka do chmury)', () => {
  const { store } = make();
  let n = 0; store.afterSave = () => { n++; };
  store.save(); store.save();
  assert.equal(n, 2);
});

test('replace() uzupełnia dane, zapisuje je i powiadamia słuchaczy', () => {
  const { store, storage } = make();
  let calls = 0;
  const off = store.onChange(() => { calls++; });
  store.replace({ weight: { goal: 61, entries: [] } }, { '/weight/goal': 9 });
  assert.equal(calls, 1);
  assert.equal(store.dataChanged, true);
  assert.equal(store.data.weight.goal, 61);
  assert.equal(store.data.budget.groups.length, 6);
  assert.deepEqual(store.stamps, { '/weight/goal': 9 });
  assert.equal(JSON.parse(storage.getItem(KEY)).weight.goal, 61);
  off(); store.emit();
  assert.equal(calls, 1, 'wypisany słuchacz nie jest wołany');
});

test('applyRemote() scala zmiany z dwóch urządzeń', () => {
  const now = 1000;
  const { store } = make(undefined, () => now);
  store.data.budget.tx.push({ id: 'local', date: '2026-03-01', amount: 1 });
  store.save();
  let emitted = 0; store.onChange(() => { emitted++; });

  const remote = JSON.parse(JSON.stringify(defaultData()));
  remote.budget.tx.push({ id: 'remote', date: '2026-03-02', amount: 2 });
  remote.updatedAt = 1500;
  const needPush = store.applyRemote(remote, { '/budget/tx/remote': 1500 });

  assert.deepEqual(store.data.budget.tx.map((t) => t.id).sort(), ['local', 'remote']);
  assert.equal(needPush, true, 'zdalna wersja nie ma wpisu „local” → trzeba wysłać');
  assert.equal(store.data.updatedAt, 1500);
  assert.equal(emitted, 1);
  assert.equal(store.dataChanged, true);
});

test('applyRemote() bez różnic nic nie zmienia i nie wymaga wysyłki', () => {
  const { store } = make();
  let emitted = 0; store.onChange(() => { emitted++; });
  const needPush = store.applyRemote(JSON.parse(JSON.stringify(store.data)), {});
  assert.equal(needPush, false);
  assert.equal(emitted, 0);
});

test('applyRemote() uwzględnia niezapisane zmiany (np. utworzony miesiąc)', () => {
  let now = 1000;
  const { store } = make(undefined, () => now);
  store.data.budget.months['2026-03'] = { start: 100, plans: {}, paid: {} }; // bez save()
  now = 2000;
  store.applyRemote(JSON.parse(JSON.stringify(defaultData())), {});
  assert.equal(store.data.budget.months['2026-03'].start, 100);
});

test('błąd w jednym słuchaczu nie blokuje pozostałych', (t) => {
  const { store } = make();
  t.mock.method(console, 'error', () => {});
  let ok = false;
  store.onChange(() => { throw new Error('boom'); });
  store.onChange(() => { ok = true; });
  store.emit();
  assert.ok(ok);
});

test('uid() generuje unikalne identyfikatory', () => {
  const { store } = make();
  assert.equal(new Set(Array.from({ length: 2000 }, () => store.uid())).size, 2000);
});

test('błąd zapisu (np. pełny localStorage) nie wysypuje aplikacji', (t) => {
  const storage = memoryStorage();
  storage.setItem = () => { throw new Error('QuotaExceeded'); };
  const store = createStore({ storage });
  t.mock.method(console, 'warn', () => {});
  assert.doesNotThrow(() => store.save());
});
