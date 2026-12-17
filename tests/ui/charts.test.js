import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from '../helpers/env.js';

/** Atrapa Chart.js: zapisuje konfiguracje i zarejestrowane wtyczki. */
function fakeChart() {
  const made = [], plugins = [];
  class Chart {
    constructor(el, cfg) { this.el = el; this.cfg = cfg; this.destroyed = false; made.push(this); }
    destroy() { this.destroyed = true; }
    static register(p) { plugins.push(p); }
  }
  Chart.defaults = { font: {}, plugins: { legend: { labels: {} } } };
  return { Chart, made, plugins };
}
const fakeCtx = () => { const calls = []; return { calls, save() {}, restore() {}, fillText: (t) => calls.push(t) }; };

test('wykresy dostają dane i są niszczone przy odświeżeniu', (t) => {
  const { Chart, made, plugins } = fakeChart();
  const env = setup({ Chart, data: { budget: { tx: [{ id: '1', date: '2026-03-02', group: 'moda', cat: 'Buty', amount: 150 }] } } });
  t.after(() => env.close());

  const pie = made.find((c) => c.el.id === 'ch-pie');
  assert.equal(pie.cfg.type, 'doughnut');
  assert.deepEqual(pie.cfg.data.datasets[0].data, [0, 0, 0, 150]);
  assert.equal(pie.cfg.options.responsive, true);
  assert.match(pie.cfg.options.plugins.tooltip.callbacks.label({ dataset: { data: [0, 0, 0, 150] }, label: 'Moda', raw: 150 }), /Moda: 150,00\szł \(100%\)/);

  env.act('bm', '[data-d="1"]');
  assert.ok(pie.destroyed, 'stary wykres zniszczony');

  for (const tab of ['nawyki', 'trening', 'waga']) env.tab(tab);
  assert.deepEqual(made.filter((c) => !c.destroyed).map((c) => c.el.id).sort(), ['ch-gym', 'ch-habits', 'ch-pie', 'ch-weight']);
  const w = made.find((c) => c.el.id === 'ch-weight');
  assert.equal(w.cfg.options.plugins.tooltip.callbacks.label({ dataset: { label: 'Waga' }, raw: 61.5 }), ' Waga: 61,5 kg');
  assert.equal(made.find((c) => c.el.id === 'ch-gym').cfg.options.plugins.tooltip.callbacks.label({ raw: 40 }), ' 40 kg');
  assert.equal(Chart.defaults.color, '#702449');
  assert.deepEqual(plugins.map((p) => p.id), ['emptyText', 'centerText']);
});

test('wtyczki wykresów: napis „brak danych” i tekst w środku', () => {
  const { Chart, plugins } = fakeChart();
  const env = setup({ Chart }); env.close();
  assert.equal(plugins.length, 2);
  const [empty, center] = plugins;
  const ctx = fakeCtx();
  const area = { left: 0, right: 100, top: 0, bottom: 50 };
  empty.afterDraw({ options: { plugins: { emptyText: { text: 'Pusto' } } }, data: { datasets: [{ data: [0, { y: 0 }] }] }, chartArea: area, ctx });
  empty.afterDraw({ options: { plugins: { emptyText: { text: 'Pusto' } } }, data: { datasets: [{ data: [3] }] }, chartArea: area, ctx });
  empty.afterDraw({ options: { plugins: {} }, data: { datasets: [] }, chartArea: area, ctx });
  center.afterDraw({ options: { plugins: { centerText: { text: '50%', sub: 'planu' } } }, getDatasetMeta: () => ({ data: [{ x: 1, y: 2 }] }), ctx });
  center.afterDraw({ options: { plugins: { centerText: { text: 'x' } } }, getDatasetMeta: () => ({ data: [] }), ctx });
  assert.deepEqual(ctx.calls, ['Pusto', '50%', 'planu']);
});
