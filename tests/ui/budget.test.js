import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, plain } from '../helpers/env.js';

const tx = (id, date, group, cat, amount) => ({ id, date, group, cat, amount });
const heroValue = (env) => env.text('.hero-val');
const kpiValue = (env, label) => {
  const card = env.$$('#view-budzet .kpi3d').find((k) => env.text(k.querySelector('.k-lbl')) === label);
  return env.text(card.querySelector('.k-val'));
};

test('budżet pokazuje bieżący miesiąc', (t) => {
  const env = setup(); t.after(() => env.close());
  assert.equal(env.text('#view-budzet .h1'), 'Marzec 2026');
  assert.ok(env.$('#view-budzet').classList.contains('active'));
  assert.equal(env.$$('#view-budzet .cat-card').length, 6);
});

test('dodanie wpisu w Finansach (kwota z przecinkiem) trafia do budżetu', (t) => {
  const env = setup(); t.after(() => env.close());
  env.tab('finanse');
  assert.equal(env.$('#tx-date').value, '2026-03-18', 'data wpisuje się sama');
  env.change('#tx-group', 'jedzenie');
  env.fill('#tx-cat', 'Zakupy spożywcze');
  env.fill('#tx-desc', '  Biedronka ');
  env.fill('#tx-amount', '49,99');
  env.act('add-tx');

  assert.equal(env.toast(), 'Dodano wpis');
  const [saved] = env.saved().budget.tx;
  assert.deepEqual({ ...saved, id: undefined }, { id: undefined, date: '2026-03-18', desc: 'Biedronka', group: 'jedzenie', cat: 'Zakupy spożywcze', amount: 49.99 });
  assert.match(env.text('#view-finanse tbody'), /Biedronka.*Jedzenie.*Zakupy spożywcze.*− 49,99 zł/);

  env.tab('budzet');
  assert.equal(kpiValue(env, 'Wydatki'), '49,99 zł');
  assert.equal(heroValue(env), '-49,99 zł');
  assert.equal(sessionStorage(env), 'jedzenie');
});
const sessionStorage = (env) => env.window.sessionStorage.getItem('lastGroup');

test('wpis bez kwoty nie jest dodawany', (t) => {
  const env = setup(); t.after(() => env.close());
  env.tab('finanse');
  env.fill('#tx-amount', '');
  env.act('add-tx');
  assert.equal(env.toast(), 'Wpisz kwotę');
  assert.equal(env.data.budget.tx.length, 0);
});

test('Enter w polu kwoty dodaje wpis', (t) => {
  const env = setup(); t.after(() => env.close());
  env.tab('finanse');
  env.fill('#tx-amount', '10');
  env.enter('#tx-amount');
  assert.equal(env.data.budget.tx.length, 1);
});

test('zmiana grupy podmienia listę kategorii', (t) => {
  const env = setup(); t.after(() => env.close());
  env.tab('finanse');
  env.change('#tx-group', 'moda');
  assert.deepEqual(env.$$('#tx-cat option').map((o) => o.textContent), ['Ubrania', 'Buty', 'Dodatki', 'Biżuteria']);
});

test('wpis z innego miesiąca przełącza widok na ten miesiąc', (t) => {
  const env = setup(); t.after(() => env.close());
  env.tab('finanse');
  env.fill('#tx-date', '2026-01-05');
  env.fill('#tx-amount', '20');
  env.act('add-tx');
  assert.equal(env.text('#view-finanse .month-name'), 'Styczeń 2026');
});

test('saldo: start + przychody − wydatki − oszczędności', (t) => {
  const env = setup({ data: { budget: {
    months: { '2026-03': { start: 1000, plans: {}, paid: {} } },
    tx: [
      tx('1', '2026-03-02', 'przychody', 'Stypendium', 2000),
      tx('2', '2026-03-03', 'rachunki', 'Czynsz', 900),
      tx('3', '2026-03-04', 'jedzenie', 'Kawa i przekąski', 100),
      tx('4', '2026-03-05', 'oszczednosci', 'Wakacje', 300),
      tx('5', '2026-02-27', 'wydatki', 'Transport', 999) // inny miesiąc — pomijany
    ]
  } } });
  t.after(() => env.close());
  assert.equal(heroValue(env), '1700,00 zł');
  assert.equal(kpiValue(env, 'Przychody'), '2000,00 zł');
  assert.equal(kpiValue(env, 'Wydatki'), '1000,00 zł', 'oszczędności nie są wydatkiem');
  assert.equal(kpiValue(env, 'Oszczędności'), '300,00 zł');
  assert.match(env.text('.hero-sub'), /14 dni do końca/);
  assert.match(env.text('.hero-strong'), /≈ 121,43 zł dziennie/);
});

test('ranking wydatków jest posortowany malejąco i pomija przychody', (t) => {
  const env = setup({ data: { budget: { tx: [
    tx('1', '2026-03-02', 'jedzenie', 'Kawa i przekąski', 30),
    tx('2', '2026-03-03', 'moda', 'Buty', 250),
    tx('3', '2026-03-04', 'jedzenie', 'Kawa i przekąski', 40),
    tx('4', '2026-03-04', 'przychody', 'Wypłata', 5000)
  ] } } });
  t.after(() => env.close());
  const names = env.$$('.rank-row').map((r) => env.text(r.children[1]));
  assert.deepEqual(names, ['Buty Moda', 'Kawa i przekąski Jedzenie']);
  assert.match(env.text(env.$$('.rank-row')[1]), /70,00 zł 22%/);
});

test('wpisanie planu zapisuje go i oznacza przekroczenie', (t) => {
  const env = setup({ data: { budget: { tx: [tx('1', '2026-03-02', 'moda', 'Buty', 150)] } } });
  t.after(() => env.close());
  env.change('[data-plan="moda|Buty"]', '100');
  assert.equal(env.saved().budget.months['2026-03'].plans['moda|Buty'], 100);
  const row = env.$('[data-plan="moda|Buty"]').closest('.crow');
  assert.ok(row.classList.contains('over'));
  assert.match(env.text(row), /ponad plan o 50,00 zł/);
});

test('nowy miesiąc kopiuje plany z poprzedniego (jako kopię)', (t) => {
  const env = setup(); t.after(() => env.close());
  env.change('[data-plan="jedzenie|Zakupy spożywcze"]', '600,50');
  env.act('bm', '[data-d="1"]');
  assert.equal(env.text('#view-budzet .h1'), 'Kwiecień 2026');
  assert.equal(env.$('[data-plan="jedzenie|Zakupy spożywcze"]').value, '600,50');

  env.change('[data-plan="jedzenie|Zakupy spożywcze"]', '700');
  const months = env.saved().budget.months;
  assert.equal(months['2026-04'].plans['jedzenie|Zakupy spożywcze'], 700);
  assert.equal(months['2026-03'].plans['jedzenie|Zakupy spożywcze'], 600.5, 'marzec bez zmian');

  env.act('bm-today');
  assert.equal(env.text('#view-budzet .h1'), 'Marzec 2026');
});

test('nawigacja miesiącami przechodzi przez przełom roku', (t) => {
  const env = setup({ now: '2026-01-10T12:00:00' }); t.after(() => env.close());
  env.act('bm', '[data-d="-1"]');
  assert.equal(env.text('#view-budzet .h1'), 'Grudzień 2025');
  env.act('bm', '[data-d="1"]');
  env.act('bm', '[data-d="1"]');
  assert.equal(env.text('#view-budzet .h1'), 'Luty 2026');
});

test('saldo początkowe i opłacenie rachunku są zapisywane', (t) => {
  const env = setup(); t.after(() => env.close());
  env.change('[data-start]', '1 234,56');
  env.change('[data-paid="Czynsz"]', true);
  env.change('[data-due="Czynsz"]', ' 10. dnia ');
  const B = env.saved().budget;
  assert.equal(B.months['2026-03'].start, 1234.56);
  assert.equal(B.months['2026-03'].paid.Czynsz, true);
  assert.equal(B.due.Czynsz, '10. dnia');
  assert.ok(env.$('[data-paid="Czynsz"]').closest('.crow').classList.contains('done'));
});

test('dodawanie kategorii odrzuca duplikaty', (t) => {
  const env = setup(); t.after(() => env.close());
  env.fill('[data-newcat="moda"]', 'Torebki');
  env.act('add-cat', '[data-g="moda"]');
  assert.equal(env.toast(), 'Dodano „Torebki”');
  assert.deepEqual(plain(env.data.budget.groups.find((g) => g.id === 'moda').cats).slice(-1), ['Torebki']);

  env.fill('[data-newcat="moda"]', 'Buty');
  env.act('add-cat', '[data-g="moda"]');
  assert.equal(env.toast(), 'Taka kategoria już jest');
  assert.equal(env.data.budget.groups.find((g) => g.id === 'moda').cats.filter((c) => c === 'Buty').length, 1);
});

test('usunięcie kategorii wymaga potwierdzenia', (t) => {
  const kept = setup({ confirm: false }); t.after(() => kept.close());
  kept.act('del-cat', '[data-g="moda"][data-c="Buty"]');
  assert.ok(kept.data.budget.groups.find((g) => g.id === 'moda').cats.includes('Buty'));
  assert.equal(kept.confirms.length, 1);

  const removed = setup(); t.after(() => removed.close());
  removed.act('del-cat', '[data-g="moda"][data-c="Buty"]');
  assert.ok(!removed.saved().budget.groups.find((g) => g.id === 'moda').cats.includes('Buty'));
});

test('usunięcie wpisu w Finansach', (t) => {
  const env = setup({ hash: 'finanse', data: { budget: { tx: [tx('abc', '2026-03-02', 'moda', 'Buty', 150)] } } });
  t.after(() => env.close());
  env.act('del-tx', '[data-id="abc"]');
  assert.equal(env.saved().budget.tx.length, 0);
  assert.match(env.text('#view-finanse'), /Brak wpisów w tym miesiącu/);
});

test('przycisk „Dodaj wpis” przenosi do Finansów', (t) => {
  const env = setup(); t.after(() => env.close());
  env.act('quick-add');
  assert.ok(env.$('#view-finanse').classList.contains('active'));
  assert.equal(env.window.location.hash, '#finanse');
});

test('zmiana nazwy kategorii z poziomu karty przenosi plan i wpisy', (t) => {
  const env = setup({ prompt: '  Sneakersy ', data: { budget: { tx: [tx('1', '2026-03-02', 'moda', 'Buty', 150)], months: { '2026-03': { start: 0, plans: { 'moda|Buty': 200 }, paid: {} } } } } });
  t.after(() => env.close());
  env.act('ren-cat', '[data-g="moda"][data-c="Buty"]');
  assert.equal(env.prompts[0][1], 'Buty', 'podpowiedź = obecna nazwa');
  assert.equal(env.toast(), 'Zmieniono na „Sneakersy”');
  const B = env.saved().budget;
  assert.ok(B.groups.find((g) => g.id === 'moda').cats.includes('Sneakersy'));
  assert.equal(B.months['2026-03'].plans['moda|Sneakersy'], 200);
  assert.equal(B.tx[0].cat, 'Sneakersy');
  assert.equal(env.$('[data-plan="moda|Sneakersy"]').value, '200,00');
});

test('zmiana nazwy: anulowanie i duplikat', (t) => {
  const cancel = setup({ prompt: null }); t.after(() => cancel.close());
  cancel.act('ren-cat', '[data-g="moda"][data-c="Buty"]');
  assert.ok(cancel.data.budget.groups.find((g) => g.id === 'moda').cats.includes('Buty'));
  assert.equal(cancel.saved(), null, 'nic nie zapisano');

  const dup = setup({ prompt: 'Ubrania' }); t.after(() => dup.close());
  dup.act('ren-cat', '[data-g="moda"][data-c="Buty"]');
  assert.equal(dup.toast(), 'Taka kategoria już jest');
});

test('usunięta kategoria z wpisami jest widoczna i można ją przywrócić', (t) => {
  const env = setup({ data: { budget: { tx: [tx('1', '2026-03-02', 'moda', 'Buty', 150), tx('2', '2026-03-03', 'moda', 'Buty', 50)] } } });
  t.after(() => env.close());
  env.act('del-cat', '[data-g="moda"][data-c="Buty"]');
  assert.match(env.confirms[0], /Ma 2 wpisów w Finansach/);

  const card = env.$('[data-newcat="moda"]').closest('.cat-card');
  const orphan = card.querySelector('.crow.orphan');
  assert.ok(orphan, 'wiersz usuniętej kategorii');
  assert.match(env.text(orphan), /Buty \(usunięta\).*200,00 zł/);
  assert.equal(env.text(card.querySelector('.sum-chip')), '200,00 zł', 'suma karty zgadza się z wpisami');
  assert.match(env.text(card.querySelector('.cat-sum')), /Zostało-200,00 zł/);

  env.act('restore-cat', '[data-g="moda"][data-c="Buty"]');
  assert.equal(env.toast(), 'Przywrócono „Buty”');
  assert.ok(env.saved().budget.groups.find((g) => g.id === 'moda').cats.includes('Buty'));
  assert.equal(card.ownerDocument.querySelector('.crow.orphan'), null);
});
