const { test } = require('node:test');
const assert = require('node:assert/strict');
const { setup } = require('./helpers/env');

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
