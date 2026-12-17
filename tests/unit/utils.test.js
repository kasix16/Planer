process.env.TZ = 'Europe/Warsaw';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { esc, num, money, fmtDate, mkey, daysIn, dowIdx, addDays, weekStart, shift, mix, kg, kgDiff, safeUrl } from '../../frontend/js/core/utils.js';
import { habitProgress } from '../../frontend/js/views/habits.js';
import { volume, lastSets, sortLogs } from '../../frontend/js/views/gym.js';
import { entryBefore } from '../../frontend/js/views/weight.js';
import { sortWishes } from '../../frontend/js/views/wishlist.js';
import { syncLine } from '../../frontend/js/views/profile.js';

const nb = (s) => s.replace(/\s/g, ' ');

test('num() rozumie polski zapis liczb', () => {
  assert.equal(num('49,99'), 49.99);
  assert.equal(num(' 1 234,5 '), 1234.5);
  assert.equal(num('1 000'), 1000);
  assert.equal(num(12), 12);
  for (const bad of ['', 'abc', null, undefined, NaN, Infinity]) assert.equal(num(bad), 0);
});

test('esc() escapuje znaki HTML', () => {
  assert.equal(esc(`<a href="x">'&'</a>`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  assert.equal(esc(null), '');
  assert.equal(esc(0), '0');
});

test('money(), kg(), kgDiff() — format polski', () => {
  assert.equal(nb(money(1234.5)), '1234,50 zł');
  assert.equal(nb(money(12345)), '12 345,00 zł');
  assert.equal(nb(money(undefined)), '0,00 zł');
  assert.equal(kg(62), '62,0 kg');
  assert.equal(kgDiff(1.25), '+1,3 kg');
  assert.equal(kgDiff(-0.4), '−0,4 kg');
  assert.equal(kgDiff(0), '±0,0 kg');
});

test('daty: klucze miesięcy, dni w miesiącu, dzień tygodnia', () => {
  assert.equal(fmtDate('2026-03-05'), '05.03.2026');
  assert.equal(fmtDate('zły'), 'zły');
  assert.equal(mkey(2026, 0), '2026-01');
  assert.equal(daysIn(2024, 1), 29);
  assert.equal(daysIn(2026, 1), 28);
  assert.equal(dowIdx(2026, 2, 16), 0, '16.03.2026 to poniedziałek');
  assert.equal(dowIdx(2026, 2, 22), 6);
});

test('addDays() i weekStart() działają przez zmianę czasu i przełom roku', () => {
  assert.equal(addDays('2026-03-28', 1), '2026-03-29');
  assert.equal(addDays('2026-03-29', 1), '2026-03-30', 'zmiana czasu na letni');
  assert.equal(addDays('2025-12-29', 7), '2026-01-05');
  assert.equal(weekStart(new Date(2026, 0, 1)), '2025-12-29');
  assert.equal(weekStart(new Date(2026, 2, 22, 23, 59)), '2026-03-16', 'niedziela → poprzedni poniedziałek');
  assert.equal(weekStart(new Date(2026, 2, 16)), '2026-03-16');
});

test('shift() przesuwa miesiąc przez granice roku', () => {
  assert.deepEqual(shift({ y: 2026, m: 0 }, -1), { y: 2025, m: 11 });
  assert.deepEqual(shift({ y: 2025, m: 11 }, 1), { y: 2026, m: 0 });
  assert.deepEqual(shift({ y: 2026, m: 5 }, -18), { y: 2024, m: 11 });
});

test('mix() i safeUrl()', () => {
  assert.equal(mix('#000000', '#ffffff', 0.5), 'rgb(128,128,128)');
  assert.equal(safeUrl('sklep.pl/x'), 'https://sklep.pl/x');
  assert.equal(safeUrl('HTTP://a.b'), 'HTTP://a.b');
  assert.equal(safeUrl('javascript:alert(1)'), 'https://javascript:alert(1)');
});

test('habitProgress(): cel tygodniowy przeliczony na miesiąc', () => {
  assert.equal(habitProgress(7, 31, 31), 1);
  assert.equal(habitProgress(3.5, 14, 31).toFixed(3), (14 / 15.5).toFixed(3));
  assert.equal(habitProgress(0, 5, 31), 0);
  assert.equal(habitProgress(1, 100, 28), 1, 'maksymalnie 100%');
});

test('trening: objętość, ostatnie serie, sortowanie', () => {
  const logs = [
    { id: 'a', date: '2026-03-01', exercises: [{ name: 'X', sets: [{ kg: 10, reps: 10 }] }] },
    { id: 'b', date: '2026-03-05', exercises: [{ name: 'Y', sets: [{ kg: '20', reps: '5' }, { kg: 0, reps: 10 }] }, { name: 'X', sets: [] }] }
  ];
  assert.equal(volume(logs[1]), 100);
  assert.deepEqual(sortLogs(logs).map((l) => l.id), ['b', 'a']);
  assert.deepEqual(lastSets(logs, 'X'), [{ kg: 10, reps: 10 }], 'pusta lista serii jest pomijana');
  assert.deepEqual(lastSets(logs, 'Z'), []);
});

test('waga: pomiar sprzed N dni', () => {
  const list = [{ date: '2026-02-01' }, { date: '2026-02-16' }, { date: '2026-03-10' }];
  assert.equal(entryBefore(list, new Date(2026, 2, 18), 30).date, '2026-02-16');
  assert.equal(entryBefore(list, new Date(2026, 0, 1), 30), null);
});

test('wishlista: niekupione i ważniejsze najpierw', () => {
  const items = [{ id: 1, bought: true, prio: 'Wysoki' }, { id: 2, bought: false, prio: 'Niski' }, { id: 3, bought: false, prio: 'Wysoki' }];
  assert.deepEqual(sortWishes(items).map((i) => i.id), [3, 2, 1]);
});

test('syncLine(): status synchronizacji', () => {
  const s = (c, online) => syncLine({ enabled: true, user: null, status: 'local', ...c }, online).replace(/<[^>]+>/g, '');
  assert.equal(s({}, false), 'Offline — zapis lokalny');
  assert.equal(s({ enabled: false }), 'Zapis w tej przeglądarce');
  assert.equal(s({ status: 'connecting' }), 'Łączenie…');
  assert.equal(s({ status: 'error' }), 'Brak połączenia');
  assert.equal(s({ status: 'signedout' }), 'Niezalogowana');
  assert.equal(s({ user: {}, status: 'error' }), 'Błąd synchronizacji');
  assert.equal(s({ user: {}, status: 'saving' }), 'Zapisywanie…');
  assert.equal(s({ user: {}, status: 'synced' }), 'Zsynchronizowano');
});
