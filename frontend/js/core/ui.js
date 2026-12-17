// Wspólne elementy interfejsu: toast, okno modalne, wykresy.

export function createUI(win) {
  const doc = win.document;
  const $ = (s, r = doc) => r.querySelector(s);
  const $$ = (s, r = doc) => Array.from(r.querySelectorAll(s));
  const charts = {};
  let toastTimer = null;

  const ui = {
    $, $$,
    toast(msg) {
      const t = $('#toast'); if (!t) return;
      t.textContent = msg; t.classList.add('show');
      win.clearTimeout(toastTimer); toastTimer = win.setTimeout(() => t.classList.remove('show'), 2200);
    },
    modal(html) {
      let m = $('#modal');
      if (!m) {
        m = doc.createElement('div'); m.id = 'modal'; m.className = 'modal'; doc.body.appendChild(m);
        m.addEventListener('click', (e) => { if (e.target === m) ui.closeModal(); });
      }
      m.innerHTML = `<div class="card">${html}</div>`; m.classList.add('open'); doc.body.style.overflow = 'hidden';
    },
    closeModal() { const m = $('#modal'); if (m) m.classList.remove('open'); doc.body.style.overflow = ''; },
    modalOpen() { const m = $('#modal'); return !!(m && m.classList.contains('open')); },
    chart(id, cfg) {
      const Chart = win.Chart; if (!Chart) return;
      const el = doc.getElementById(id); if (!el) return;
      if (charts[id]) charts[id].destroy();
      cfg.options = Object.assign({ responsive: true, maintainAspectRatio: false }, cfg.options || {});
      charts[id] = new Chart(el, cfg);
    }
  };
  setupCharts(win.Chart);
  return ui;
}

const chartsReady = new WeakSet(); // wtyczki rejestrujemy raz na każdą kopię Chart.js
function setupCharts(Chart) {
  if (!Chart || chartsReady.has(Chart)) return;
  chartsReady.add(Chart);
  Chart.defaults.font.family = "'Montserrat', system-ui, sans-serif";
  Chart.defaults.color = '#702449';
  Chart.defaults.plugins.legend.labels.boxWidth = 12;
  Chart.register({
    id: 'emptyText',
    afterDraw(c) {
      const o = c.options.plugins.emptyText; const txt = o && o.text;
      if (!txt) return;
      const has = c.data.datasets.some((d) => d.data.some((v) => (typeof v === 'number' ? v : v && v.y) > 0));
      if (has) return;
      const a = c.chartArea; const ctx = c.ctx;
      ctx.save(); ctx.fillStyle = '#9a6b80'; ctx.textAlign = 'center'; ctx.font = "13px 'Montserrat', sans-serif";
      ctx.fillText(txt, (a.left + a.right) / 2, (a.top + a.bottom) / 2); ctx.restore();
    }
  });
  Chart.register({
    id: 'centerText',
    afterDraw(c) {
      const ct = c.options.plugins.centerText;
      if (!ct || !ct.text) return;
      const m = c.getDatasetMeta(0); if (!m || !m.data[0]) return;
      const { x, y } = m.data[0];
      const ctx = c.ctx; ctx.save(); ctx.textAlign = 'center';
      ctx.fillStyle = ct.color || '#4a0e2e'; ctx.font = "600 19px 'Playfair Display', serif"; ctx.fillText(ct.text, x, y + 4);
      ctx.fillStyle = '#9a6b80'; ctx.font = "11px 'Montserrat', sans-serif"; ctx.fillText(ct.sub || '', x, y + 22);
      ctx.restore();
    }
  });
}

