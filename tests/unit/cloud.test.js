import { test } from 'node:test';
import assert from 'node:assert/strict';
import { connectCloud, message } from '../../frontend/js/core/cloud.js';
import { createStore, defaultData } from '../../frontend/js/core/store.js';
import { memoryStorage, fakeDb, fakeSdk, flush } from '../helpers/memory.js';

const CFG = { apiKey: 'k', projectId: 'p' };
const USER = { uid: 'u1', email: 'ala@example.com', displayName: 'Ala', photoURL: 'https://example.com/a.jpg' };

/** Urządzenie: własny localStorage i zegar, wspólna baza. Wysyłka bez opóźnienia. */
async function device(db, { user = USER, clock } = {}) {
  let now = clock || 1000;
  const store = createStore({ storage: memoryStorage(), clock: () => now });
  const timers = [];
  const cloud = await connectCloud(store, CFG, {
    sdk: async () => fakeSdk(db, { user }),
    setTimeout: (fn) => { timers.push(fn); return timers.length; },
    clearTimeout: () => {}
  });
  await flush();
  return {
    store, cloud,
    async edit(fn, at) { now = at; fn(store.data); store.save(); while (timers.length) await timers.shift()(); await flush(); },
    async run() { while (timers.length) await timers.shift()(); await flush(); }
  };
}
const ids = (arr) => arr.map((x) => x.id).sort();

test('bez konfiguracji Firebase nic się nie łączy', async () => {
  const store = createStore({ storage: memoryStorage() });
  assert.equal(await connectCloud(store, {}), null);
  assert.equal(store.cloud.enabled, false);
});

test('błąd ładowania SDK (offline) zostawia tryb lokalny z komunikatem', async (t) => {
  t.mock.method(console, 'error', () => {});
  const store = createStore({ storage: memoryStorage() });
  const r = await connectCloud(store, CFG, { sdk: async () => { throw new Error('offline'); } });
  assert.equal(r, null);
  assert.equal(store.cloud.status, 'error');
  assert.match(store.cloud.error, /brak internetu/);
});

test('pierwsze logowanie wysyła dane w podziale na dokumenty', async () => {
  const db = fakeDb();
  const A = await device(db);
  await A.edit((d) => { d.budget.tx.push({ id: 't1', date: '2026-03-01', group: 'jedzenie', cat: 'Kawa i przekąski', amount: 9 }); }, 2000);
  assert.equal(A.store.cloud.status, 'synced');
  const paths = [...db.docs.keys()].sort();
  assert.ok(paths.includes('users/u1/sections/budget'));
  assert.ok(paths.includes('users/u1/sections/budget.tx.2026'));
  assert.ok(paths.every((p) => p.startsWith('users/u1/sections/')));
});

test('wysyłane są tylko zmienione dokumenty', async () => {
  const db = fakeDb();
  const A = await device(db);
  await A.edit((d) => { d.weight.goal = 60; }, 2000);
  const before = new Map(db.docs);
  await A.edit((d) => { d.weight.goal = 59; }, 3000);
  const changed = [...db.docs.keys()].filter((k) => db.docs.get(k) !== before.get(k)).sort();
  assert.deepEqual(changed, ['users/u1/sections/meta', 'users/u1/sections/weight']);
});

test('dwa urządzenia: zmiany offline z obu stron są scalane, nic nie ginie', async () => {
  const db = fakeDb();
  const A = await device(db);
  await A.edit((d) => { d.wishlist.items.push({ id: 'w1', name: 'Książka', price: 30, bought: false }); }, 2000);
  const B = await device(db);
  assert.deepEqual(ids(B.store.data.wishlist.items), ['w1'], 'nowe urządzenie pobiera dane');

  // Oba urządzenia „offline”: odłączamy nasłuch i edytujemy niezależnie.
  const listeners = [...db.listeners]; db.listeners.clear();
  await A.edit((d) => { d.budget.tx.push({ id: 'tA', date: '2026-03-02', group: 'moda', cat: 'Buty', amount: 200 }); d.wishlist.items.push({ id: 'wA', name: 'Z A' }); }, 3000);
  await B.edit((d) => { d.weight.entries.push({ id: 'wB', date: '2026-03-02', kg: 60, note: '' }); d.wishlist.items[0].bought = true; d.wishlist.items.push({ id: 'wB2', name: 'Z B' }); }, 3500);
  assert.deepEqual(ids(JSON.parse(db.docs.get('users/u1/sections/wishlist').json).d.items), ['w1', 'wB2'], 'B nadpisało dokument wishlisty');

  // Powrót do sieci: każde dostaje stan bazy.
  listeners.forEach((l) => db.listeners.add(l));
  for (const l of listeners) l.cb({ metadata: { hasPendingWrites: false }, docs: [...db.docs.entries()].filter(([p]) => p.startsWith('users/u1/sections/')).map(([p, v]) => ({ id: p.split('/').pop(), data: () => v })) });
  await A.run(); await B.run(); await flush(10);

  for (const dev of [A, B]) {
    assert.deepEqual(ids(dev.store.data.budget.tx), ['tA']);
    assert.deepEqual(ids(dev.store.data.weight.entries), ['wB']);
    assert.deepEqual(ids(dev.store.data.wishlist.items), ['w1', 'wA', 'wB2']);
    assert.equal(dev.store.data.wishlist.items.find((i) => i.id === 'w1').bought, true);
  }
  assert.deepEqual(ids(JSON.parse(db.docs.get('users/u1/sections/wishlist').json).d.items), ['w1', 'wA', 'wB2'], 'baza też ma komplet');
});

test('usunięcie na jednym urządzeniu znika też na drugim', async () => {
  const db = fakeDb();
  const A = await device(db);
  await A.edit((d) => { d.weight.entries.push({ id: 'e1', date: '2026-03-01', kg: 60, note: '' }); }, 2000);
  const B = await device(db);
  assert.equal(B.store.data.weight.entries.length, 1);
  await A.edit((d) => { d.weight.entries = []; }, 3000);
  await B.run();
  assert.deepEqual(B.store.data.weight.entries, []);
  assert.ok(![...db.docs.keys()].some((k) => k.includes('weight.entries')), 'pusty dokument roku jest usuwany');
});

test('nowe urządzenie bez zmian przejmuje dane z chmury w całości', async () => {
  const db = fakeDb();
  const A = await device(db);
  await A.edit((d) => { d.gym.templates = d.gym.templates.slice(0, 1); }, 2000);
  const B = await device(db);
  assert.deepEqual(ids(B.store.data.gym.templates), ['tpl-back']);
});

test('migracja ze starego formatu (jeden dokument users/{uid})', async () => {
  const db = fakeDb();
  const old = defaultData();
  old.budget.tx.push({ id: 'old1', date: '2025-06-01', group: 'moda', cat: 'Buty', amount: 100 });
  old.updatedAt = 500;
  db.docs.set('users/u1', { data: JSON.stringify(old), updatedAt: 500 });
  const A = await device(db);
  assert.deepEqual(ids(A.store.data.budget.tx), ['old1']);
  assert.ok(db.docs.has('users/u1/sections/budget.tx.2025'), 'dane zapisane w nowym formacie');
  assert.ok(db.docs.has('users/u1'), 'stary dokument zostaje jako kopia');
});

test('migracja scala stary dokument z lokalnymi zmianami', async () => {
  const db = fakeDb();
  const old = defaultData(); old.wishlist.items.push({ id: 'cloud', name: 'A' }); old.updatedAt = 500;
  db.docs.set('users/u1', { data: JSON.stringify(old) });
  const now = 100;
  const store = createStore({ storage: memoryStorage(), clock: () => now });
  store.data.wishlist.items.push({ id: 'local', name: 'B' }); store.save();
  await connectCloud(store, CFG, { sdk: async () => fakeSdk(db, { user: USER }), setTimeout: (f) => f(), clearTimeout: () => {} });
  await flush();
  assert.deepEqual(ids(store.data.wishlist.items), ['cloud', 'local']);
});

test('logowanie i wylogowanie aktualizują status i użytkownika', async () => {
  const db = fakeDb();
  const A = await device(db, { user: null });
  assert.equal(A.store.cloud.status, 'signedout');
  await A.store.signIn(); await flush();
  assert.equal(A.store.cloud.user.uid, 'u1');
  assert.equal(A.store.cloud.status, 'synced');
  await A.store.signOut(); await flush();
  assert.equal(A.store.cloud.user, null);
  assert.equal(A.store.cloud.status, 'signedout');
});

const fbError = (code, msg = '') => Object.assign(new Error(msg || code), { code });

test('odmowa dostępu przy zapisie: odświeża logowanie i ponawia — błąd znika', async (t) => {
  const logs = t.mock.method(console, 'error', () => {});
  const db = fakeDb();
  const A = await device(db);
  db.fail.push(fbError('permission-denied', 'Missing or insufficient permissions.'));
  await A.edit((d) => { d.weight.goal = 60; }, 2000);
  assert.equal(db.tokenRefreshes, 1, 'token odświeżony');
  assert.equal(A.store.cloud.status, 'synced');
  assert.equal(A.store.cloud.error, '');
  assert.ok(db.docs.has('users/u1/sections/weight'), 'zapis po ponowieniu się udał');
  assert.match(logs.mock.calls[0].arguments[0], /^\[Planer\] zapis — odmowa dostępu/);
});

test('odmowa dostępu przy pierwszym odczycie też jest ponawiana', async (t) => {
  t.mock.method(console, 'error', () => {});
  const db = fakeDb();
  db.fail.push(fbError('permission-denied'));
  const A = await device(db);
  assert.equal(db.tokenRefreshes, 1);
  assert.equal(A.store.cloud.status, 'synced');
});

test('powtórna odmowa dostępu: konkretny komunikat i przyczyna w konsoli', async (t) => {
  const logs = t.mock.method(console, 'error', () => {});
  const db = fakeDb();
  const A = await device(db);
  db.fail.push(fbError('permission-denied', 'Missing or insufficient permissions.'), fbError('permission-denied', 'Missing or insufficient permissions.'));
  await A.edit((d) => { d.weight.goal = 60; }, 2000);
  assert.equal(db.tokenRefreshes, 1, 'tylko jedna próba odświeżenia');
  assert.equal(A.store.cloud.status, 'error');
  assert.match(A.store.cloud.error, /Baza odmówiła dostępu.*zaloguj ponownie/);
  const last = logs.mock.calls.at(-1).arguments;
  assert.equal(last[0], '[Planer] zapis:');
  assert.equal(last[1], 'permission-denied');
  assert.equal(last[2], 'Missing or insufficient permissions.');
});

test('za duże dane i brak internetu — osobne komunikaty, bez ponawiania', async (t) => {
  t.mock.method(console, 'error', () => {});
  const db = fakeDb();
  const A = await device(db);
  db.fail.push(fbError('invalid-argument', 'Document cannot be written because its size (1,200,000 bytes) exceeds the maximum allowed size of 1,048,576 bytes.'));
  await A.edit((d) => { d.weight.goal = 60; }, 2000);
  assert.match(A.store.cloud.error, /Dane są za duże/);

  db.fail.push(fbError('unavailable', 'Failed to get document because the client is offline.'));
  await A.edit((d) => { d.weight.goal = 61; }, 3000);
  assert.match(A.store.cloud.error, /Brak internetu/);
  assert.equal(db.tokenRefreshes, 0);

  await A.edit((d) => { d.weight.goal = 62; }, 4000);
  assert.equal(A.store.cloud.status, 'synced', 'po powrocie sieci zapis przechodzi');
  assert.equal(A.store.cloud.error, '');
});

test('message() tłumaczy typowe błędy Firebase', () => {
  assert.match(message({ code: 'auth/unauthorized-domain' }), /Autoryzowane domeny/);
  assert.match(message({ code: 'permission-denied' }), /odmówiła dostępu/);
  assert.match(message({ code: 'invalid-argument', message: 'Transaction too big. Decrease transaction size.' }), /za duże/);
  assert.match(message({ code: 'unavailable' }), /Brak internetu/);
  assert.match(message({ code: 'auth/network-request-failed' }), /Brak internetu/);
  assert.equal(message({ code: 'auth/popup-closed-by-user' }), '');
  assert.equal(message({ message: 'x' }), 'x');
  assert.equal(message(null), 'Wystąpił błąd synchronizacji.');
});
