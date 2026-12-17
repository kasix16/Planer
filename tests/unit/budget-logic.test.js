import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { defaultData } from '../../frontend/js/core/store.js';
import { monthData, totals, ranking, orphanCats, countTx, renameCategory, deleteCategory, restoreCategory, realMap } from '../../frontend/js/logic/budget.js';

const tx = (id, date, group, cat, amount) => ({ id, date, group, cat, amount });
const fresh = (txs = []) => { const d = defaultData(); d.budget.tx.push(...txs); return d; };

describe('monthData()', () => {
  test('nowy miesiąc kopiuje plany z najbliższego wcześniejszego', () => {
    const d = fresh();
    d.budget.months['2026-01'] = { start: 0, plans: { a: 1 }, paid: {} };
    d.budget.months['2026-02'] = { start: 5, plans: { a: 2 }, paid: { Czynsz: true } };
    d.budget.months['2026-06'] = { start: 0, plans: { a: 9 }, paid: {} };
    const m = monthData(d, '2026-04');
    assert.deepEqual(m, { start: 0, plans: { a: 2 }, paid: {} });
    m.plans.a = 3;
    assert.equal(d.budget.months['2026-02'].plans.a, 2, 'kopia, nie referencja');
  });
  test('pierwszy miesiąc ma puste plany', () => {
    assert.deepEqual(monthData(fresh(), '2026-03'), { start: 0, plans: {}, paid: {} });
  });
});

test('totals(): saldo, wydatki, oszczędności; inne miesiące pomijane', () => {
  const d = fresh([
    tx('1', '2026-03-02', 'przychody', 'Stypendium', '2000'),
    tx('2', '2026-03-03', 'rachunki', 'Czynsz', 900),
    tx('3', '2026-03-04', 'jedzenie', 'Kawa i przekąski', '100,50'),
    tx('4', '2026-03-05', 'oszczednosci', 'Wakacje', 300),
    tx('5', '2026-02-27', 'wydatki', 'Transport', 999)
  ]);
  d.budget.months['2026-03'] = { start: 1000, plans: { 'jedzenie|Kawa i przekąski': 80, 'jedzenie|Usunięta': 50 }, paid: {} };
  const T = totals(d, '2026-03');
  assert.equal(T.leftReal, 1000 + 2000 - 900 - 100.5 - 300);
  assert.equal(T.spent, 1000.5);
  assert.equal(T.jedzenie.plan, 80, 'plan usuniętej kategorii się nie liczy');
  assert.equal(T.leftPlan, 1000 - 80);
});

test('ranking() sortuje wydatki malejąco, bez przychodów i oszczędności', () => {
  const d = fresh([tx('1', '2026-03-01', 'moda', 'Buty', 50), tx('2', '2026-03-01', 'rachunki', 'Czynsz', 900), tx('3', '2026-03-01', 'oszczednosci', 'Wakacje', 5000)]);
  assert.deepEqual(ranking(d, '2026-03').map((r) => [r.name, r.v]), [['Czynsz', 900], ['Buty', 50]]);
});

describe('kategorie (zmiana nazwy, usuwanie, przywracanie)', () => {
  test('zmiana nazwy przenosi plany, opłacenia, terminy i wpisy', () => {
    const d = fresh([tx('1', '2026-02-01', 'rachunki', 'Czynsz', 900), tx('2', '2026-03-01', 'rachunki', 'Czynsz', 900), tx('3', '2026-03-01', 'wydatki', 'Czynsz', 1)]);
    d.budget.months['2026-02'] = { start: 0, plans: { 'rachunki|Czynsz': 900 }, paid: { Czynsz: true } };
    d.budget.months['2026-03'] = { start: 0, plans: { 'rachunki|Czynsz': 950 }, paid: {} };
    d.budget.due.Czynsz = '10.';
    assert.equal(renameCategory(d, 'rachunki', 'Czynsz', '  Mieszkanie '), '');
    const g = d.budget.groups.find((x) => x.id === 'rachunki');
    assert.equal(g.cats[0], 'Mieszkanie', 'kolejność zachowana');
    assert.deepEqual(d.budget.months['2026-02'], { start: 0, plans: { 'rachunki|Mieszkanie': 900 }, paid: { Mieszkanie: true } });
    assert.deepEqual(d.budget.months['2026-03'].plans, { 'rachunki|Mieszkanie': 950 });
    assert.deepEqual(d.budget.due, { Mieszkanie: '10.' });
    assert.deepEqual(d.budget.tx.map((t) => t.cat), ['Mieszkanie', 'Mieszkanie', 'Czynsz'], 'wpis z innej grupy bez zmian');
    assert.equal(totals(d, '2026-03').rachunki.real, 900);
  });
  test('zmiana nazwy odrzuca pustą, istniejącą i nieznaną kategorię', () => {
    const d = fresh();
    assert.equal(renameCategory(d, 'moda', 'Buty', ' '), 'Podaj nazwę');
    assert.equal(renameCategory(d, 'moda', 'Buty', 'Ubrania'), 'Taka kategoria już jest');
    assert.equal(renameCategory(d, 'moda', 'Nie ma', 'X'), 'Nie ma takiej kategorii');
    assert.equal(renameCategory(d, 'nie-ma', 'Buty', 'X'), 'Nie ma takiej kategorii');
    assert.equal(renameCategory(d, 'moda', 'Buty', 'Buty'), '');
  });
  test('usunięta kategoria z wpisami jest wykrywana i można ją przywrócić', () => {
    const d = fresh([tx('1', '2026-03-01', 'moda', 'Buty', 100), tx('2', '2026-03-02', 'moda', 'Buty', 20), tx('3', '2026-04-01', 'moda', 'Ubrania', 5)]);
    assert.equal(countTx(d, 'moda', 'Buty'), 2);
    deleteCategory(d, 'moda', 'Buty');
    assert.deepEqual(orphanCats(d, 'moda', '2026-03'), ['Buty']);
    assert.deepEqual(orphanCats(d, 'moda', '2026-04'), []);
    assert.equal(realMap(d, '2026-03')['moda|Buty'], 120, 'wpisy dalej się liczą');
    restoreCategory(d, 'moda', 'Buty');
    restoreCategory(d, 'moda', 'Buty');
    assert.equal(d.budget.groups.find((g) => g.id === 'moda').cats.filter((c) => c === 'Buty').length, 1);
    assert.deepEqual(orphanCats(d, 'moda', '2026-03'), []);
    assert.deepEqual(orphanCats(d, 'nie-ma', '2026-03'), []);
  });
});
