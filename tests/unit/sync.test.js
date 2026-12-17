import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { diff, merge, latest, mergeStamps, pruneStamps, pathOf, toDocs, fromDocs } from '../../frontend/js/core/sync.js';

const clone = (v) => JSON.parse(JSON.stringify(v));

describe('diff()', () => {
  test('oznacza zmienione, dodane i usunięte ścieżki', () => {
    const a = { w: { goal: 60 }, tx: [{ id: 'a', amount: 1 }, { id: 'b', amount: 2 }], cats: ['x'] };
    const b = { w: { goal: 61 }, tx: [{ id: 'a', amount: 5 }, { id: 'c', amount: 3 }], cats: ['x', 'y'] };
    assert.deepEqual(diff(a, b, 7), { '/w/goal': 7, '/tx/a/amount': 7, '/tx/b': 7, '/tx/c': 7, '/cats': 7 });
  });
  test('brak zmian → brak znaczników', () => {
    const a = { x: [{ id: '1', v: [1, 2] }], y: 'z' };
    assert.deepEqual(diff(a, clone(a), 1), {});
  });
  test('klucze z / i ~ są escapowane', () => {
    assert.deepEqual(diff({}, { 'a/b~c': 1 }, 2), { '/a~1b~0c': 2 });
    assert.equal(pathOf('budget', 'a/b'), '/budget/a~1b');
  });
  test('zmiana typu wartości to zmiana całej ścieżki', () => {
    assert.deepEqual(diff({ a: { b: 1 } }, { a: [1] }, 3), { '/a': 3 });
  });
});

describe('merge()', () => {
  test('łączy elementy dodane na dwóch urządzeniach', () => {
    const base = { tx: [{ id: 'a' }] };
    const A = { tx: [{ id: 'a' }, { id: 'b' }] }, B = { tx: [{ id: 'a' }, { id: 'c' }] };
    const m = merge(A, B, diff(base, A, 10), diff(base, B, 20));
    assert.deepEqual(m.tx.map((t) => t.id), ['a', 'b', 'c']);
  });
  test('usunięcie wygrywa ze starszą wersją, ale przegrywa z nowszą edycją', () => {
    const base = { tx: [{ id: 'a', v: 1 }, { id: 'b', v: 1 }] };
    const A = { tx: [{ id: 'b', v: 1 }] }; // A usuwa „a” (t=20)
    const B = { tx: [{ id: 'a', v: 1 }, { id: 'b', v: 2 }] }; // B edytuje „b” (t=10)
    const sa = diff(base, A, 20), sb = diff(base, B, 10);
    assert.deepEqual(merge(A, B, sa, sb).tx, [{ id: 'b', v: 2 }]);

    const B2 = { tx: [{ id: 'a', v: 9 }, { id: 'b', v: 1 }] }; // B edytuje „a” później (t=30)
    assert.deepEqual(merge(A, B2, sa, diff(base, B2, 30)).tx.map((t) => t.id).sort(), ['a', 'b']);
  });
  test('konflikt na tym samym polu — wygrywa nowsza zmiana', () => {
    const base = { w: { goal: 60, note: '' } };
    const A = { w: { goal: 58, note: '' } }, B = { w: { goal: 62, note: 'x' } };
    assert.deepEqual(merge(A, B, diff(base, A, 30), diff(base, B, 20)), { w: { goal: 58, note: 'x' } });
    assert.deepEqual(merge(A, B, diff(base, A, 10), diff(base, B, 20)), { w: { goal: 62, note: 'x' } });
  });
  test('remis bez znaczników rozstrzyga preferB', () => {
    assert.deepEqual(merge({ v: 1 }, { v: 2 }, {}, {}, false), { v: 1 });
    assert.deepEqual(merge({ v: 1 }, { v: 2 }, {}, {}, true), { v: 2 });
  });
  test('nowy klucz bez śladu usunięcia jest zawsze zachowany', () => {
    const m = merge({ months: { '2026-03': { plans: { a: 1 } } } }, { months: { '2026-03': { plans: { b: 2 } } } }, {}, {});
    assert.deepEqual(m.months['2026-03'].plans, { a: 1, b: 2 });
  });
  test('ponowne dodanie rodzica po usunięciu przywraca dzieci', () => {
    const sb = { '/weeks/w1': 10 }; // B usunęło tydzień w1 o t=10
    const sa = { '/weeks/w1': 20 }; // A dodało go ponownie o t=20
    assert.deepEqual(merge({ weeks: { w1: { x: 'A' } } }, { weeks: {} }, sa, sb), { weeks: { w1: { x: 'A' } } });
  });
  test('merge jest symetryczny co do zawartości', () => {
    const base = { a: [{ id: '1', n: 1 }], b: { x: 1 } };
    const A = { a: [{ id: '1', n: 2 }, { id: '2' }], b: { x: 1, y: 2 } };
    const B = { a: [], b: { x: 3 } };
    const sa = diff(base, A, 10), sb = diff(base, B, 20);
    const ab = merge(A, B, sa, sb), ba = merge(B, A, sb, sa);
    assert.deepEqual(clone(ab).b, clone(ba).b);
    assert.deepEqual(ab.a.map((x) => x.id).sort(), ba.a.map((x) => x.id).sort());
  });
});

test('latest() bierze najnowszy znacznik z poddrzewa, nie z sąsiadów', () => {
  const s = { '/a': 1, '/a/b': 5, '/ab': 9 };
  assert.equal(latest(s, '/a'), 5);
  assert.equal(latest(s, '/x'), 0);
});

test('mergeStamps() i pruneStamps()', () => {
  assert.deepEqual(mergeStamps({ a: 1, b: 5 }, { b: 3, c: 4 }), { a: 1, b: 5, c: 4 });
  assert.deepEqual(pruneStamps({ old: 1, new: 100 }, 110, 50), { new: 100 });
});

describe('toDocs() / fromDocs()', () => {
  const data = {
    version: 1, updatedAt: 5,
    budget: { groups: [{ id: 'g' }], months: {}, due: {}, tx: [
      { id: 't1', date: '2025-12-31', amount: 1 }, { id: 't2', date: '2026-01-01', amount: 2 }, { id: 't3', date: '2026-05-01', amount: 3 }
    ] },
    gym: { templates: [], logs: [{ id: 'l1', date: '2026-02-02', exercises: [] }] },
    weight: { goal: 60, entries: [] },
    profile: { name: 'A', avatar: 'data:image/jpeg;base64,xyz' },
    habits: { cats: [], list: [], checks: {} }, meals: { weeks: {} }, wishlist: { cats: [], items: [] }
  };

  test('dzieli dane na dokumenty modułów i lat', () => {
    const docs = toDocs(data);
    assert.deepEqual(Object.keys(docs).sort(), ['budget', 'budget.tx.2025', 'budget.tx.2026', 'gym', 'gym.logs.2026', 'habits', 'meals', 'meta', 'profile', 'weight', 'wishlist']);
    assert.deepEqual(JSON.parse(docs['budget.tx.2026']).d.map((t) => t.id), ['t2', 't3']);
    assert.ok(!('tx' in JSON.parse(docs.budget).d), 'transakcje nie są w dokumencie bazowym');
    assert.deepEqual(JSON.parse(docs.meta).d, { version: 1, updatedAt: 5 });
  });

  test('znaczniki trafiają do dokumentu z danym elementem', () => {
    const stamps = { '/budget/tx/t1/amount': 3, '/budget/tx/gone': 4, '/budget/groups': 5, '/weight/goal': 6, '/version': 7 };
    const docs = toDocs(data, stamps);
    assert.deepEqual(JSON.parse(docs['budget.tx.2025']).s, { '/budget/tx/t1/amount': 3 });
    assert.deepEqual(JSON.parse(docs.budget).s, { '/budget/tx/gone': 4, '/budget/groups': 5 });
    assert.deepEqual(JSON.parse(docs.weight).s, { '/weight/goal': 6 });
    assert.deepEqual(JSON.parse(docs.meta).s, { '/version': 7 });
  });

  test('fromDocs() odtwarza dane i znaczniki', () => {
    const stamps = { '/budget/tx/t1/amount': 3, '/weight/goal': 6 };
    const back = fromDocs(toDocs(data, stamps));
    assert.deepEqual(back.data, data);
    assert.deepEqual(back.stamps, stamps);
  });

  test('wpisy bez daty trafiają do dokumentu „0000”', () => {
    const docs = toDocs({ budget: { tx: [{ id: 'x' }] } });
    assert.ok('budget.tx.0000' in docs);
    assert.deepEqual(fromDocs(docs).data.budget.tx, [{ id: 'x' }]);
  });

  test('żaden dokument nie przekracza limitu przy kilku latach danych', () => {
    const tx = [];
    for (let i = 0; i < 20000; i++) tx.push({ id: 'id' + i, date: `${2020 + (i % 5)}-0${1 + (i % 9)}-15`, desc: 'Zakupy spożywcze w sklepie', group: 'jedzenie', cat: 'Zakupy spożywcze', amount: 49.99 });
    const docs = toDocs({ budget: { groups: [], months: {}, due: {}, tx } });
    const biggest = Math.max(...Object.values(docs).map((s) => Buffer.byteLength(s)));
    assert.ok(biggest < 900 * 1024, `największy dokument: ${biggest} B`);
    assert.ok(Buffer.byteLength(JSON.stringify(tx)) > 1024 * 1024, 'jako jeden dokument przekroczyłoby 1 MB');
  });
});
