import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from '../helpers/env.js';

const activeView = (env) => env.$('.view.active').id;

test('przełączanie zakładek zmienia widok i adres', (t) => {
  const env = setup(); t.after(() => env.close());
  for (const tab of ['finanse', 'nawyki', 'jadlospis', 'trening', 'waga', 'wishlista', 'budzet']) {
    env.tab(tab);
    assert.equal(activeView(env), 'view-' + tab);
    assert.equal(env.window.location.hash, '#' + tab);
    assert.equal(env.$$('.view.active').length, 1);
    assert.ok(env.$$(`button[data-tab="${tab}"]`).every((b) => b.classList.contains('active')));
  }
});

test('startowa zakładka z adresu; nieznana → Budżet', (t) => {
  const a = setup({ hash: 'waga' }); t.after(() => a.close());
  assert.equal(activeView(a), 'view-waga');

  const b = setup({ hash: 'nie-ma-takiej' }); t.after(() => b.close());
  assert.equal(activeView(b), 'view-budzet');
  assert.equal(b.window.location.hash, '#budzet');
});

test('menu „Więcej” otwiera się i zamyka po wyborze zakładki', (t) => {
  const env = setup(); t.after(() => env.close());
  env.act('more');
  assert.ok(env.$('#more').classList.contains('open'));
  assert.equal(env.$('#more').getAttribute('aria-hidden'), 'false');
  env.$('#more button[data-tab="waga"]').click();
  assert.ok(!env.$('#more').classList.contains('open'));
  assert.ok(env.$('#more-btn').classList.contains('active'), 'Waga jest w menu „Więcej”');
  env.tab('nawyki');
  assert.ok(!env.$('#more-btn').classList.contains('active'));
});

test('tryb lokalny: informacja o zapisie w przeglądarce', (t) => {
  const env = setup(); t.after(() => env.close());
  assert.match(env.text('#me'), /Mój profil.*Zapis w tej przeglądarce/);
  assert.match(env.text('#foot-note'), /tylko w tej przeglądarce/);
  assert.equal(env.$('#me [data-act="login"]'), null);
  assert.equal(env.text('#me .avatar.initial'), 'M');
});

test('profil: zapis imienia (przycięte do 40 znaków) i usunięcie awatara', (t) => {
  const env = setup({ data: { profile: { name: '', avatar: 'data:image/jpeg;base64,AAAA' } } });
  t.after(() => env.close());
  assert.ok(env.$('#me img.avatar'));
  env.act('profile');
  assert.ok(env.$('#modal').classList.contains('open'));
  env.act('avatar-remove');
  assert.equal(env.saved().profile.avatar, '');
  env.fill('#pf-name', '  ' + 'k'.repeat(50));
  env.act('profile-save');
  assert.equal(env.saved().profile.name, 'k'.repeat(40));
  assert.equal(env.text('#me .avatar.initial'), 'K');
  assert.equal(env.toast(), 'Zapisano profil');
});

test('dane z innego urządzenia (Store.replace) odświeżają widok', (t) => {
  const env = setup({ hash: 'waga' }); t.after(() => env.close());
  assert.match(env.text('#view-waga'), /brak pomiarów/);
  env.Store.replace({ weight: { goal: 0, entries: [{ id: 'x', date: '2026-03-17', kg: 61.3, note: '' }] } });
  assert.match(env.text('#view-waga'), /61,3 kg/);
  assert.equal(env.Store.dataChanged, false);
});

test('Store.replace nie przerywa otwartego okna (np. zapisu treningu)', (t) => {
  const env = setup({ hash: 'trening' }); t.after(() => env.close());
  env.$('[data-act="start-wo"]').click();
  env.Store.replace({ weight: { goal: 70, entries: [] } });
  assert.ok(env.$('#modal').classList.contains('open'));
  assert.equal(env.Store.dataChanged, false);
});

test('każda zmiana trafia do localStorage', (t) => {
  const env = setup({ hash: 'wishlista' }); t.after(() => env.close());
  assert.equal(env.saved(), null, 'samo otwarcie niczego nie zapisuje');
  env.fill('#w-name', 'Książka');
  env.act('add-wish');
  assert.equal(env.saved().wishlist.items[0].name, 'Książka');
});

test('status offline w panelu profilu', (t) => {
  const env = setup(); t.after(() => env.close());
  Object.defineProperty(env.window.navigator, 'onLine', { configurable: true, get: () => false });
  env.window.dispatchEvent(new env.window.Event('offline'));
  assert.match(env.text('#me'), /Offline — zapis lokalny/);
  Object.defineProperty(env.window.navigator, 'onLine', { configurable: true, get: () => true });
  env.window.dispatchEvent(new env.window.Event('online'));
  assert.match(env.text('#me'), /Zapis w tej przeglądarce/);
});

test('zalogowana osoba: status, zdjęcie z Google i wylogowanie', (t) => {
  const env = setup(); t.after(() => env.close());
  let out = 0;
  Object.assign(env.store.cloud, { enabled: true, status: 'synced', user: { uid: 'u', email: 'ala@example.com', name: 'Ala', photo: 'https://example.com/a.jpg' } });
  env.store.signOut = async () => { out++; };
  env.store.emit();
  assert.match(env.text('#me'), /Ala.*Zsynchronizowano/);
  env.act('profile');
  assert.match(env.text('#modal'), /ala@example\.com/);
  env.act('avatar-google');
  assert.equal(env.saved().profile.avatar, 'https://example.com/a.jpg');
  env.act('logout');
  assert.equal(out, 1);
});

test('niezalogowana z włączoną synchronizacją widzi przycisk logowania', (t) => {
  const env = setup(); t.after(() => env.close());
  let ins = 0; env.store.signIn = async () => { ins++; };
  Object.assign(env.store.cloud, { enabled: true, status: 'signedout', user: null });
  env.store.emit();
  env.act('login');
  assert.equal(ins, 1);
  assert.equal(env.text('#foot-note'), '');
});

test('kliknięcie w tło menu „Więcej” i w tło okna je zamyka', (t) => {
  const env = setup({ hash: 'trening' }); t.after(() => env.close());
  env.act('more');
  env.$('#more').click();
  assert.ok(!env.$('#more').classList.contains('open'));
  env.act('start-wo', '[data-id="tpl-back"]');
  env.$('#modal').click();
  assert.ok(!env.$('#modal').classList.contains('open'));
});

test('zmiana rozmiaru okna przełącza układ na jedną kolumnę', (t) => {
  const env = setup({ hash: 'waga' }); t.after(() => env.close());
  env.window.innerWidth = 500;
  env.window.dispatchEvent(new env.window.Event('resize'));
  assert.equal(env.$('#w-grid').style.gridTemplateColumns, '1fr');
  env.tab('trening');
  env.window.dispatchEvent(new env.window.Event('resize'));
  assert.equal(env.$('#gym-grid').style.gridTemplateColumns, '1fr');
});

test('zmiana adresu (#) przełącza zakładkę', (t) => {
  const env = setup(); t.after(() => env.close());
  env.window.location.hash = '#nawyki';
  env.window.dispatchEvent(new env.window.HashChangeEvent('hashchange'));
  assert.ok(env.$('#view-nawyki').classList.contains('active'));
});
