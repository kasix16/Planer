const { test } = require('node:test');
const assert = require('node:assert/strict');
const { setup } = require('./helpers/env');

const kpi = (env, label) => {
  const k = env.$$('#view-wishlista .kpi').find((el) => env.text(el.querySelector('.lbl')) === label);
  return env.text(k.querySelector('.val'));
};
const item = (id, name, prio, price, bought = false) => ({ id, name, cat: 'Inne', prio, price, link: '', bought });

test('dodanie pozycji z ceną i linkiem bez protokołu', (t) => {
  const env = setup({ hash: 'wishlista' }); t.after(() => env.close());
  env.fill('#w-name', ' Sukienka ');
  env.fill('#w-cat', 'Moda');
  env.fill('#w-prio', 'Wysoki');
  env.fill('#w-price', '199,99');
  env.fill('#w-link', 'sklep.example/sukienka');
  env.act('add-wish');

  const [i] = env.saved().wishlist.items;
  assert.equal(i.name, 'Sukienka');
  assert.equal(i.cat, 'Moda');
  assert.equal(i.prio, 'Wysoki');
  assert.equal(i.price, 199.99);
  assert.equal(i.bought, false);
  const a = env.$('#view-wishlista tbody a');
  assert.equal(a.getAttribute('href'), 'https://sklep.example/sukienka');
  assert.equal(a.getAttribute('rel'), 'noopener');
  assert.equal(kpi(env, 'Do kupienia'), '199,99 zł');
});

test('link nie pozwala na javascript:', (t) => {
  const env = setup({ hash: 'wishlista' }); t.after(() => env.close());
  env.fill('#w-name', 'X');
  env.fill('#w-link', 'javascript:alert(1)');
  env.act('add-wish');
  assert.match(env.$('#view-wishlista tbody a').getAttribute('href'), /^https:\/\//);
});

test('pozycja bez nazwy nie jest dodawana', (t) => {
  const env = setup({ hash: 'wishlista' }); t.after(() => env.close());
  env.fill('#w-name', '  ');
  env.act('add-wish');
  assert.equal(env.data.wishlist.items.length, 0);
});

test('sortowanie: niekupione najpierw, potem wg priorytetu; sumy', (t) => {
  const env = setup({ hash: 'wishlista', data: { wishlist: { items: [
    item('1', 'Niski', 'Niski', 10),
    item('2', 'Kupiony', 'Wysoki', 100, true),
    item('3', 'Wysoki', 'Wysoki', 30),
    item('4', 'Średni', 'Średni', 20)
  ] } } });
  t.after(() => env.close());
  assert.deepEqual(env.$$('#view-wishlista tbody b').map((b) => b.textContent), ['Wysoki', 'Średni', 'Niski', 'Kupiony']);
  assert.equal(kpi(env, 'Do kupienia'), '60,00 zł');
  assert.equal(kpi(env, 'Kupione'), '100,00 zł');
  assert.equal(kpi(env, 'Pozycji na liście'), '3');
});

test('oznaczanie jako kupione i usuwanie', (t) => {
  const env = setup({ hash: 'wishlista', data: { wishlist: { items: [item('1', 'Buty', 'Średni', 250)] } } });
  t.after(() => env.close());
  env.change('[data-wbought="1"]', true);
  assert.equal(env.saved().wishlist.items[0].bought, true);
  assert.equal(kpi(env, 'Kupione'), '250,00 zł');
  assert.ok(env.$('#view-wishlista tbody tr').classList.contains('done'));

  env.act('del-wish', '[data-id="1"]');
  assert.equal(env.saved().wishlist.items.length, 0);
  assert.match(env.text('#view-wishlista'), /Lista jest pusta/);
});
