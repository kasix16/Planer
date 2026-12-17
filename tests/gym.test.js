const { test } = require('node:test');
const assert = require('node:assert/strict');
const { setup, plain } = require('./helpers/env');

const TPL = { id: 't1', name: 'push day', emoji: '💪', exercises: [
  { name: 'Wyciskanie', sets: 3, reps: '8' },
  { name: 'Pompki', sets: 2, reps: '12' }
] };
const gym = (logs = []) => ({ gym: { templates: [TPL], logs } });
const kpi = (env, label) => {
  const k = env.$$('#view-trening .kpi').find((el) => env.text(el.querySelector('.lbl')) === label);
  return env.text(k.querySelector('.val'));
};
const exBlock = (env, name) => env.$(`#modal .log-ex[data-ex="${name}"]`);

test('pokazuje domyślne szablony treningów', (t) => {
  const env = setup({ hash: 'trening' }); t.after(() => env.close());
  assert.equal(env.$$('#view-trening .tpl-name').length, 4);
  assert.equal(kpi(env, 'Łącznie'), '0');
  assert.match(env.text('#view-trening'), /Tu pojawią się zapisane treningi/);
});

test('zapis treningu pomija puste serie i ćwiczenia', (t) => {
  const env = setup({ hash: 'trening', data: gym() }); t.after(() => env.close());
  env.act('start-wo', '[data-id="t1"]');
  assert.ok(env.$('#modal').classList.contains('open'));
  const rows = env.$$('.set-row', exBlock(env, 'Wyciskanie'));
  assert.equal(rows.length, 3, 'liczba serii z szablonu');
  env.fill(rows[0].querySelector('[data-kg]'), '40');
  env.fill(rows[0].querySelector('[data-reps]'), '8');
  env.fill(rows[1].querySelector('[data-kg]'), '42,5');
  env.fill('#wo-note', ' dobra forma ');
  env.act('save-wo', '[data-id="t1"]');

  assert.equal(env.toast(), 'Zapisano trening 💪');
  assert.ok(!env.$('#modal').classList.contains('open'));
  const [log] = env.saved().gym.logs;
  assert.equal(log.date, '2026-03-18');
  assert.equal(log.name, 'push day 💪');
  assert.equal(log.note, 'dobra forma');
  assert.deepEqual(plain(log.exercises), [{ name: 'Wyciskanie', sets: [{ kg: 40, reps: 8 }, { kg: 42.5, reps: 0 }] }]);
  assert.equal(kpi(env, 'W tym tygodniu'), '1');
  assert.equal(kpi(env, 'Ostatni trening'), '18.03.2026');
});

test('pusty trening nie jest zapisywany', (t) => {
  const env = setup({ hash: 'trening', data: gym() }); t.after(() => env.close());
  env.act('start-wo', '[data-id="t1"]');
  env.act('save-wo', '[data-id="t1"]');
  assert.equal(env.toast(), 'Wpisz przynajmniej jedną serię');
  assert.equal(env.data.gym.logs.length, 0);
  assert.ok(env.$('#modal').classList.contains('open'));
});

test('ciężar podpowiada się z ostatniego treningu', (t) => {
  const logs = [
    { id: 'a', date: '2026-03-02', name: 'x', exercises: [{ name: 'Wyciskanie', sets: [{ kg: 30, reps: 8 }] }] },
    { id: 'b', date: '2026-03-10', name: 'x', exercises: [{ name: 'Wyciskanie', sets: [{ kg: 45, reps: 8 }, { kg: 47.5, reps: 6 }] }] }
  ];
  const env = setup({ hash: 'trening', data: gym(logs) }); t.after(() => env.close());
  env.act('start-wo', '[data-id="t1"]');
  const block = exBlock(env, 'Wyciskanie');
  assert.deepEqual(env.$$('[data-kg]', block).map((i) => i.value), ['45', '47.5', '']);
  assert.deepEqual(env.$$('[data-reps]', block).map((i) => i.value), ['', '', '']);
  assert.match(env.text(block.querySelector('h4')), /ostatnio: 45\/47.5 kg/);
});

test('dodawanie i usuwanie serii przenumerowuje etykiety', (t) => {
  const env = setup({ hash: 'trening', data: gym() }); t.after(() => env.close());
  env.act('start-wo', '[data-id="t1"]');
  const block = exBlock(env, 'Pompki');
  block.querySelector('[data-act="add-set"]').click();
  assert.equal(env.$$('.set-row', block).length, 3);
  env.$$('[data-act="rm-set"]', block)[0].click();
  assert.deepEqual(env.$$('.set-row .lbl', block).map((l) => l.textContent), ['Seria 1', 'Seria 2']);
});

test('nowy szablon wymaga nazwy i pomija ćwiczenia bez nazwy', (t) => {
  const env = setup({ hash: 'trening', data: gym() }); t.after(() => env.close());
  env.act('new-tpl');
  env.act('save-tpl');
  assert.equal(env.toast(), 'Podaj nazwę szablonu');

  env.fill('#tp-name', ' glute day ');
  const row = env.$('#tp-ex [data-exrow]');
  env.fill(row.querySelector('[data-exname]'), 'Hip thrust');
  env.fill(row.querySelector('[data-exsets]'), '');
  env.fill(row.querySelector('[data-exreps]'), '');
  env.act('add-exrow'); // pusty wiersz — pominięty
  env.act('save-tpl');

  const tpl = env.saved().gym.templates.find((x) => x.name === 'glute day');
  assert.ok(tpl.id);
  assert.deepEqual(plain(tpl.exercises), [{ name: 'Hip thrust', sets: 3, reps: '10' }]);
});

test('edycja i usunięcie szablonu', (t) => {
  const env = setup({ hash: 'trening', data: gym() }); t.after(() => env.close());
  env.act('edit-tpl', '[data-id="t1"]');
  assert.equal(env.$('#tp-name').value, 'push day');
  env.fill('#tp-name', 'push day A');
  env.act('save-tpl', '[data-id="t1"]');
  assert.equal(env.saved().gym.templates[0].name, 'push day A');
  assert.equal(env.saved().gym.templates[0].exercises.length, 2);

  env.act('edit-tpl', '[data-id="t1"]');
  env.act('del-tpl', '[data-id="t1"]');
  assert.equal(env.saved().gym.templates.length, 0);
});

test('kalendarz i historia; usunięcie treningu', (t) => {
  const logs = [{ id: 'L1', date: '2026-03-05', name: 'push day 💪', exercises: [{ name: 'Wyciskanie', sets: [{ kg: 40, reps: 10 }, { kg: 40, reps: 8 }] }] }];
  const env = setup({ hash: 'trening', data: gym(logs) }); t.after(() => env.close());
  assert.deepEqual(env.$$('.cal .c.on').map((c) => c.textContent), ['5']);
  assert.equal(env.text('.cal .c.td'), '18');
  assert.match(env.text('.hist-item summary'), /05\.03\.2026 · push day 💪 ?720 kg obj\./);

  env.act('del-log', '[data-id="L1"]');
  assert.equal(env.saved().gym.logs.length, 0);
});

test('Escape zamyka okno treningu', (t) => {
  const env = setup({ hash: 'trening', data: gym() }); t.after(() => env.close());
  env.act('start-wo', '[data-id="t1"]');
  env.document.dispatchEvent(new env.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.ok(!env.$('#modal').classList.contains('open'));
});
