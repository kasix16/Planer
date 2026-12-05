/* Mój Planer — logika strony. */
(function () {
  const S = window.Store;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MONTHS = ['Styczeń', 'Luty', 'Marzec', 'Kwiecień', 'Maj', 'Czerwiec', 'Lipiec', 'Sierpień', 'Wrzesień', 'Październik', 'Listopad', 'Grudzień'];
  const DOW = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd'];
  const PAL = ['#4a0e2e', '#702449', '#954063', '#b77a92', '#d3a1b4', '#e9c4d1', '#f5e0e8'];
  const COINS = `<svg class="coins" width="112" height="104" viewBox="0 0 112 104" aria-hidden="true"><defs>
    <linearGradient id="cTop" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fdf4f8"/><stop offset=".55" stop-color="#e9c4d1"/><stop offset="1" stop-color="#d3a1b4"/></linearGradient>
    <linearGradient id="cSide" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#b77a92"/><stop offset=".5" stop-color="#d3a1b4"/><stop offset="1" stop-color="#954063"/></linearGradient></defs>
    <path d="M20 82v10c0 6 16 11 36 11s36-5 36-11V82z" fill="url(#cSide)"/><ellipse cx="56" cy="82" rx="36" ry="11" fill="url(#cTop)"/>
    <path d="M24 66v10c0 6 16 11 36 11s36-5 36-11V66z" fill="url(#cSide)"/><ellipse cx="60" cy="66" rx="36" ry="11" fill="url(#cTop)"/>
    <path d="M18 50v10c0 6 16 11 36 11s36-5 36-11V50z" fill="url(#cSide)"/><ellipse cx="54" cy="50" rx="36" ry="11" fill="url(#cTop)"/>
    <ellipse cx="54" cy="50" rx="22" ry="6" fill="none" stroke="#b77a92" stroke-width="2"/><ellipse cx="46" cy="46" rx="10" ry="2.5" fill="#fff" opacity=".7"/></svg>`;
  const pln = new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN' });
  const pctF = new Intl.NumberFormat('pl-PL', { style: 'percent', maximumFractionDigits: 0 });
  const money = (v) => pln.format(v || 0);
  const num = (v) => { const n = parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.')); return isFinite(n) ? n : 0; };
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const todayISO = () => iso(new Date());
  const mkey = (y, m) => `${y}-${pad(m + 1)}`;
  const daysIn = (y, m) => new Date(y, m + 1, 0).getDate();
  const fmtDate = (s) => { const [y, m, d] = String(s).split('-'); return d ? `${d}.${m}.${y}` : s; };
  const dowIdx = (y, m, d) => (new Date(y, m, d).getDay() + 6) % 7; // 0 = poniedziałek

  const now = new Date();
  const bv = { y: now.getFullYear(), m: now.getMonth() }; // miesiąc budżetu/finansów
  const hv = { y: now.getFullYear(), m: now.getMonth() }; // miesiąc nawyków
  const gv = { y: now.getFullYear(), m: now.getMonth() }; // miesiąc kalendarza treningów
  let gymExercise = ''; let gymExerciseManual = false;

  const D = () => S.data;
  const save = () => S.save();
  const toast = (msg) => { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2200); };
  const shift = (v, d) => { v.m += d; if (v.m < 0) { v.m = 11; v.y--; } if (v.m > 11) { v.m = 0; v.y++; } };

  // ───────── Wykresy ─────────
  const charts = {};
  if (window.Chart) {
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
  function chart(id, cfg) {
    if (!window.Chart) return;
    const el = document.getElementById(id); if (!el) return;
    if (charts[id]) charts[id].destroy();
    cfg.options = Object.assign({ responsive: true, maintainAspectRatio: false }, cfg.options || {});
    charts[id] = new Chart(el, cfg);
  }
  const moneyTick = (v) => (Math.abs(v) >= 1000 ? (v / 1000).toLocaleString('pl-PL') + ' tys.' : v.toLocaleString('pl-PL')) + ' zł';

  // ═════════════════════ BUDŻET ═════════════════════
  const groups = () => D().budget.groups;
  const G = (id) => groups().find((g) => g.id === id);
  function monthData(key) {
    const B = D().budget;
    if (!B.months[key]) {
      const prev = Object.keys(B.months).filter((k) => k < key).sort().pop();
      B.months[key] = { start: 0, plans: prev ? Object.assign({}, B.months[prev].plans) : {}, paid: {} };
    }
    return B.months[key];
  }
  const txOf = (key) => D().budget.tx.filter((t) => t.date && t.date.startsWith(key));
  function realMap(key) {
    const m = {};
    for (const t of txOf(key)) { const k = t.group + '|' + t.cat; m[k] = (m[k] || 0) + num(t.amount); }
    return m;
  }
  function totals(key) {
    const md = monthData(key); const rm = realMap(key); const out = {};
    for (const g of groups()) {
      let plan = 0, real = 0;
      for (const c of g.cats) plan += num(md.plans[g.id + '|' + c]);
      for (const k of Object.keys(rm)) if (k.startsWith(g.id + '|')) real += rm[k];
      out[g.id] = { plan, real };
    }
    const outIds = ['rachunki', 'wydatki', 'jedzenie', 'moda', 'oszczednosci'];
    const start = num(md.start);
    out.leftPlan = start + out.przychody.plan - outIds.reduce((a, id) => a + out[id].plan, 0);
    out.leftReal = start + out.przychody.real - outIds.reduce((a, id) => a + out[id].real, 0);
    out.spent = ['rachunki', 'wydatki', 'jedzenie', 'moda'].reduce((a, id) => a + out[id].real, 0);
    out.start = start;
    return out;
  }

  function groupTable(g, key) {
    const md = monthData(key); const rm = realMap(key);
    const isBill = g.type === 'bill', isExp = g.type === 'expense', isSav = g.type === 'saving', isInc = g.type === 'income';
    let sp = 0, sr = 0, left = 0;
    const rows = g.cats.map((c) => {
      const k = g.id + '|' + c; const plan = num(md.plans[k]); const real = rm[k] || 0; sp += plan; sr += real;
      const rest = plan - real; if (isSav) left += Math.max(0, rest); else left += rest;
      const over = (isExp || isBill) && plan > 0 && real > plan;
      const paid = isBill && md.paid[c];
      const pct = plan > 0 ? Math.min(100, real / plan * 100) : (real > 0 ? 100 : 0);
      let note = '';
      if (plan <= 0) note = '';
      else if (isInc) note = `<span class="tag">${real >= plan ? 'cel osiągnięty' : 'brakuje ' + money(plan - real)}</span>`;
      else if (isSav) note = `<span class="tag">${real >= plan ? 'cel osiągnięty 🎉' : 'brakuje ' + money(plan - real)}</span>`;
      else note = over ? `<span class="tag bad">ponad plan o ${money(real - plan)}</span>` : `<span class="tag">zostało ${money(rest)}</span>`;
      const planIn = `<label class="plan-in" title="Plan na ten miesiąc"><input inputmode="decimal" data-plan="${esc(k)}" value="${plan ? plan.toFixed(2).replace('.', ',') : ''}" placeholder="plan" aria-label="Plan: ${esc(c)}"><span>zł</span></label>`;
      return `<div class="crow ${over ? 'over' : ''} ${paid ? 'done' : ''}">
        <div class="crow-top">
          ${isBill ? `<input type="checkbox" class="crow-chk" data-paid="${esc(c)}" ${paid ? 'checked' : ''} aria-label="Opłacone: ${esc(c)}">` : ''}
          <span class="crow-name">${esc(c)}</span>
          ${isBill ? `<input class="due-in" data-due="${esc(c)}" value="${esc(D().budget.due[c] || '')}" placeholder="termin" aria-label="Termin: ${esc(c)}">` : ''}
          ${planIn}
          <button class="x" title="Usuń kategorię" data-act="del-cat" data-g="${g.id}" data-c="${esc(c)}">×</button>
        </div>
        <div class="crow-bot">
          <div class="pbar ${over ? 'over' : ''} ${isInc ? 'income' : ''} ${plan <= 0 ? 'noplan' : ''}"><i style="width:${pct.toFixed(1)}%"></i></div>
          <span class="crow-real num">${money(real)}</span>
        </div>
        ${note ? `<div class="crow-note">${note}</div>` : ''}
      </div>`;
    }).join('');
    const lbl3 = isSav ? 'Brakuje' : isInc ? 'Różnica' : 'Zostało';
    const v3 = isInc ? sr - sp : left;
    return `<div class="card cat-card">
      <div class="card-title">${esc(g.name)}<span class="sum-chip num">${money(sr)}</span></div>
      <div class="cat-list">${rows || '<div class="empty">Brak kategorii</div>'}</div>
      <div class="cat-sum num"><div><small>Plan</small><b>${money(sp)}</b></div><div><small>${isInc ? 'Wpłynęło' : isSav ? 'Odłożone' : 'Wydane'}</small><b>${money(sr)}</b></div>
        <div><small>${lbl3}</small><b class="${!isSav && v3 < 0 && !isInc ? 'neg' : ''}">${money(v3)}</b></div></div>
      <div class="add-row"><input class="inp" placeholder="Nowa ${isSav ? 'pozycja' : 'kategoria'}…" data-newcat="${g.id}"><button class="btn soft small" data-act="add-cat" data-g="${g.id}">+ Dodaj</button></div>
    </div>`;
  }

  function renderBudget() {
    const key = mkey(bv.y, bv.m); const md = monthData(key); const T = totals(key);
    const flowRows = [
      ['+', 'Saldo początkowe', T.start, T.start],
      ['+', 'Przychody', T.przychody.plan, T.przychody.real],
      ['−', 'Rachunki', T.rachunki.plan, T.rachunki.real],
      ['−', 'Wydatki', T.wydatki.plan, T.wydatki.real],
      ['−', 'Jedzenie', T.jedzenie.plan, T.jedzenie.real],
      ['−', 'Moda', T.moda.plan, T.moda.real],
      ['−', 'Oszczędności', T.oszczednosci.plan, T.oszczednosci.real]
    ].map((r) => `<tr><td><b style="color:var(--m1)">${r[0]}</b>&nbsp; ${r[1]}</td><td class="num">${money(r[2])}</td><td class="num calc">${money(r[3])}</td></tr>`).join('');

    // ranking kategorii wydatków
    const rm = realMap(key); const rank = [];
    for (const g of groups()) if (g.type === 'bill' || g.type === 'expense') {
      for (const k of Object.keys(rm)) if (k.startsWith(g.id + '|') && rm[k] > 0) rank.push({ name: k.slice(g.id.length + 1), group: g, v: rm[k] });
    }
    rank.sort((a, b) => b.v - a.v);
    const maxV = rank.length ? rank[0].v : 1;
    const totalSpent = rank.reduce((a, r) => a + r.v, 0) || 1;
    const rankHtml = rank.length ? rank.map((r, i) => `<div class="rank-row"><div class="n">${i + 1}.</div>
      <div>${esc(r.name)} <span class="pill g-${r.group.id}">${esc(r.group.name)}</span></div>
      <div class="bar"><i style="width:${(r.v / maxV * 100).toFixed(1)}%"></i></div>
      <div class="v">${money(r.v)} <span class="muted">${pctF.format(r.v / totalSpent)}</span></div></div>`).join('')
      : '<div class="empty">Brak wydatków w tym miesiącu — dodaj je w zakładce <b>Finanse</b>.</div>';

    const sec = (ids) => ids.map((id) => groupTable(G(id), key)).join('');
    const isNow = bv.y === now.getFullYear() && bv.m === now.getMonth();
    const nd = daysIn(bv.y, bv.m);
    const daysLeft = isNow ? nd - now.getDate() + 1 : 0;
    const expPlan = ['rachunki', 'wydatki', 'jedzenie', 'moda'].reduce((a, id) => a + T[id].plan, 0);
    const pctOf = (r, p) => (p > 0 ? Math.round(r / p * 100) : 0);
    const kpi = (label, val, plan, what) => `<div class="card kpi3d lift"><span class="k-lbl">${label}</span><span class="k-val num">${money(val)}</span>
        <div class="pbar ${plan > 0 && val > plan && what !== 'income' ? 'over' : ''}"><i style="width:${Math.min(100, pctOf(val, plan))}%"></i></div>
        <span class="muted">${plan > 0 ? `${pctOf(val, plan)}% z ${what === 'goal' ? 'celu' : 'planu'} ${money(plan)}` : 'Brak planu — wpisz go w tabelach niżej'}</span></div>`;
    const perDay = isNow && daysLeft > 0 && T.leftReal > 0 ? `<span class="hero-strong">≈ ${money(T.leftReal / daysLeft)} dziennie</span>` : '';
    const planRows = ['przychody', 'rachunki', 'wydatki', 'jedzenie', 'moda', 'oszczednosci'].map((id) => {
      const t = T[id]; const over = id !== 'przychody' && id !== 'oszczednosci' && t.plan > 0 && t.real > t.plan;
      return `<div class="pv-row"><span>${esc(G(id).name)}</span><div class="pbar thick ${over ? 'over' : ''} ${id === 'przychody' ? 'income' : ''}"><i style="width:${t.plan > 0 ? Math.min(100, pctOf(t.real, t.plan)) : (t.real > 0 ? 100 : 0)}%"></i></div>
        <span class="num pv-val">${Math.round(t.real).toLocaleString('pl-PL')} / ${Math.round(t.plan).toLocaleString('pl-PL')}</span></div>`;
    }).join('');
    $('#view-budzet').innerHTML = `
      <header class="page-head">
        <div><span class="eyebrow">Budżet miesięczny</span><h1 class="h1">${MONTHS[bv.m]} ${bv.y}</h1></div>
        <div class="head-actions">
          <div class="seg"><button data-act="bm" data-d="-1" aria-label="Poprzedni miesiąc">‹</button><span>1–${nd}.${pad(bv.m + 1)}</span><button data-act="bm" data-d="1" aria-label="Następny miesiąc">›</button></div>
          ${isNow ? '' : '<button class="btn ghost" data-act="bm-today">Bieżący miesiąc</button>'}
          <label class="start-field">Saldo początkowe<input class="inp num" inputmode="decimal" data-start="1" value="${md.start ? num(md.start).toFixed(2).replace('.', ',') : ''}" placeholder="0,00"></label>
          <button class="btn primary" data-act="quick-add"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Dodaj wpis</button>
        </div>
      </header>
      <section class="kpi-grid">
        ${kpi('Przychody', T.przychody.real, T.przychody.plan, 'income')}
        ${kpi('Wydatki', T.spent, expPlan, 'exp')}
        ${kpi('Oszczędności', T.oszczednosci.real, T.oszczednosci.plan, 'goal')}
        <div class="hero tilt">
          <div class="hero-glow"></div>${COINS}
          <span class="hero-lbl">Zostało do wydania</span>
          <span class="hero-val num ${T.leftReal < 0 ? 'neg' : ''}">${money(T.leftReal)}</span>
          <span class="hero-sub">Saldo początkowe ${money(T.start)}${isNow ? ` · ${daysLeft} ${daysLeft === 1 ? 'dzień' : 'dni'} do końca` : ''}</span>
          ${perDay}
        </div>
      </section>
      <section class="grid g3 section-gap">
        <div class="card"><div class="card-title">Plan a wykonanie <span class="muted">zł</span></div><div class="card-body pv">${planRows}</div></div>
        <div class="card"><div class="card-title">Struktura wydatków</div><div class="chart-box donut"><canvas id="ch-pie"></canvas></div></div>
        <div class="card"><div class="card-title">Przepływy</div>
          <table class="t"><thead><tr><th>Kategoria</th><th class="num">Plan</th><th class="num">Realne</th></tr></thead>
          <tbody>${flowRows}</tbody>
          <tfoot><tr><td>Zostało</td><td class="num ${T.leftPlan < 0 ? 'neg' : ''}">${money(T.leftPlan)}</td><td class="num ${T.leftReal < 0 ? 'neg' : ''}">${money(T.leftReal)}</td></tr></tfoot></table></div>
      </section>
      <h2 class="sec-h">Kategorie i plany</h2>
      <div class="cat-masonry">${sec(['przychody', 'rachunki', 'wydatki', 'jedzenie', 'moda', 'oszczednosci'])}</div>
      <div class="card section-gap"><div class="card-title">Ranking wydatków — na co wydajesz najwięcej</div><div class="card-body"><div class="rank">${rankHtml}</div></div></div>
      <p class="muted" style="text-align:center;margin-top:14px">Plany wpisujesz w tabelach, a wydatki i przychody — przyciskiem „Dodaj wpis” albo w zakładce Finanse. Nowy miesiąc kopiuje plany z poprzedniego.</p>`;

    const pg = ['rachunki', 'wydatki', 'jedzenie', 'moda'];
    chart('ch-pie', {
      type: 'doughnut',
      data: { labels: pg.map((id) => G(id).name), datasets: [{ data: pg.map((id) => T[id].real), backgroundColor: ['#4a0e2e', '#954063', '#d3a1b4', '#e9c4d1'], borderColor: '#fff', borderWidth: 3, hoverOffset: 6 }] },
      options: { cutout: '62%', plugins: { legend: { position: 'right', labels: { usePointStyle: true, pointStyle: 'rectRounded', padding: 14 } }, emptyText: { text: 'Brak wydatków w tym miesiącu' },
        tooltip: { callbacks: { label: (c) => { const s = c.dataset.data.reduce((a, b) => a + b, 0) || 1; return ` ${c.label}: ${money(c.raw)} (${pctF.format(c.raw / s)})`; } } } } }
    });
  }

  // ═════════════════════ FINANSE ═════════════════════
  function catOptions(gid, sel) { const g = G(gid); return (g ? g.cats : []).map((c) => `<option ${c === sel ? 'selected' : ''}>${esc(c)}</option>`).join(''); }
  function renderFinanse() {
    const key = mkey(bv.y, bv.m); const T = totals(key);
    const list = txOf(key).slice().sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id));
    const typeLabel = { income: 'Przychód', bill: 'Rachunek', expense: 'Wydatek', saving: 'Oszczędności' };
    const rows = list.map((t) => { const g = G(t.group) || { id: t.group, name: t.group, type: 'expense' };
      return `<tr><td>${fmtDate(t.date)}</td><td>${esc(t.desc || '—')}</td><td><span class="pill g-${g.id}">${esc(g.name)}</span></td><td>${esc(t.cat)}</td>
        <td class="num" style="font-weight:600;color:${g.type === 'income' ? '#2e7d4f' : 'inherit'}">${g.type === 'income' ? '+' : '−'} ${money(num(t.amount))}</td>
        <td style="width:30px"><button class="x" style="opacity:.7" data-act="del-tx" data-id="${t.id}" title="Usuń">×</button></td></tr>`; }).join('');
    const opts = groups().map((g) => `<option value="${g.id}">${esc(g.name)} (${typeLabel[g.type]})</option>`).join('');
    const lastGroup = sessionStorage.getItem('lastGroup') || 'jedzenie';
    $('#view-finanse').innerHTML = `
      <div class="row-between">
        <div class="script-title" style="text-align:left">Finanse</div>
        <div class="month-nav"><button class="btn soft round" data-act="bm" data-d="-1">‹</button>
          <div class="month-name" style="font-size:22px">${MONTHS[bv.m]} ${bv.y}</div>
          <button class="btn soft round" data-act="bm" data-d="1">›</button></div>
      </div>
      <div class="kpis section-gap">
        <div class="kpi"><div class="lbl">Przychody</div><div class="val">${money(T.przychody.real)}</div></div>
        <div class="kpi"><div class="lbl">Wydatki</div><div class="val">${money(T.spent)}</div></div>
        <div class="kpi"><div class="lbl">Oszczędności</div><div class="val">${money(T.oszczednosci.real)}</div></div>
        <div class="kpi"><div class="lbl">Zostało</div><div class="val ${T.leftReal < 0 ? 'neg' : ''}">${money(T.leftReal)}</div></div>
      </div>
      <div class="card section-gap"><div class="card-title">Dodaj wpis</div><div class="card-body">
        <div class="form-row">
          <input type="date" class="inp" id="tx-date" value="${todayISO()}">
          <input class="inp" id="tx-desc" placeholder="Opis (np. Biedronka)">
          <select class="inp" id="tx-group">${opts.replace(`value="${lastGroup}"`, `value="${lastGroup}" selected`)}</select>
          <select class="inp" id="tx-cat">${catOptions(lastGroup)}</select>
          <input class="inp" id="tx-amount" inputmode="decimal" placeholder="Kwota, np. 49,99">
          <button class="btn" data-act="add-tx">+ Dodaj</button>
        </div>
        <div class="muted" style="margin-top:8px">Data wpisuje się sama (dzisiejsza) — zmień ją tylko, jeśli dodajesz coś z innego dnia.</div>
      </div></div>
      <div class="card section-gap"><div class="card-title">Wpisy — ${MONTHS[bv.m]} ${bv.y}</div>
        ${list.length ? `<div style="overflow-x:auto"><table class="t"><thead><tr><th>Data</th><th>Opis</th><th>Grupa</th><th>Kategoria</th><th class="num">Kwota</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`
          : '<div class="empty">Brak wpisów w tym miesiącu.</div>'}
      </div>`;
  }

  // ═════════════════════ NAWYKI ═════════════════════
  function mix(a, b, t) { const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const A = p(a), B = p(b);
    return `rgb(${A.map((x, i) => Math.round(x + (B[i] - x) * t)).join(',')})`; }
  function renderNawyki() {
    const H = D().habits; const key = mkey(hv.y, hv.m); const nd = daysIn(hv.y, hv.m);
    const checks = H.checks[key] || {};
    const isToday = (d) => hv.y === now.getFullYear() && hv.m === now.getMonth() && d === now.getDate();
    const dayHead = Array.from({ length: nd }, (_, i) => { const d = i + 1, w = dowIdx(hv.y, hv.m, d); return `<th class="day ${w > 4 ? 'we' : ''} ${isToday(d) ? 'today' : ''}">${d}</th>`; }).join('');
    const dowHead = Array.from({ length: nd }, (_, i) => { const w = dowIdx(hv.y, hv.m, i + 1); return `<th class="dow ${w > 4 ? 'we' : ''}">${DOW[w]}</th>`; }).join('');
    const perDay = Array(nd).fill(0); let totalDone = 0, totalTarget = 0;
    const rows = H.list.map((h) => {
      const set = new Set(checks[h.id] || []); const done = [...set].filter((d) => d <= nd).length;
      const target = num(h.target) * nd / 7; const p = target > 0 ? Math.min(1, done / target) : 0;
      totalDone += done; totalTarget += target;
      const cells = Array.from({ length: nd }, (_, i) => { const d = i + 1; const on = set.has(d); if (on) perDay[i]++;
        const w = dowIdx(hv.y, hv.m, d);
        return `<td class="day ${on ? 'on' : ''} ${w > 4 && !on ? 'we' : ''} ${isToday(d) ? 'today' : ''}"><input type="checkbox" data-hd="${h.id}|${d}" ${on ? 'checked' : ''} aria-label="${esc(h.name)} ${d}"></td>`; }).join('');
      const catSel = `<select class="inp" style="padding:3px 6px;font-size:12px" data-hcat="${h.id}">${H.cats.map((c) => `<option ${c === h.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>`;
      return `<tr class="${p >= 1 ? 'goal' : ''}"><td class="name"><input class="cell left" data-hname="${h.id}" value="${esc(h.name)}"></td>
        <td>${catSel}</td><td><input class="cell" style="width:46px;text-align:center" inputmode="numeric" data-htarget="${h.id}" value="${esc(h.target)}"></td>
        <td><b>${done}</b></td><td><span class="pct" style="background:${mix('#fdf4f8', '#d3a1b4', p)}">${pctF.format(p)}</span></td>
        ${cells}<td><button class="x" data-act="del-habit" data-id="${h.id}" title="Usuń nawyk">×</button></td></tr>`;
    }).join('');
    const todayDone = (hv.y === now.getFullYear() && hv.m === now.getMonth()) ? perDay[now.getDate() - 1] : null;
    $('#view-nawyki').innerHTML = `
      <div class="row-between">
        <div class="script-title" style="text-align:left">Habit Tracker</div>
        <div class="month-nav"><button class="btn soft round" data-act="hm" data-d="-1">‹</button>
          <div class="month-name" style="font-size:22px">${MONTHS[hv.m]} ${hv.y}</div>
          <button class="btn soft round" data-act="hm" data-d="1">›</button></div>
      </div>
      <div class="kpis section-gap">
        <div class="kpi"><div class="lbl">Nawyki</div><div class="val">${H.list.length}</div></div>
        <div class="kpi"><div class="lbl">Odhaczone</div><div class="val">${totalDone}</div></div>
        <div class="kpi"><div class="lbl">Realizacja celu</div><div class="val">${pctF.format(totalTarget ? Math.min(1, totalDone / totalTarget) : 0)}</div></div>
        <div class="kpi"><div class="lbl">Dziś</div><div class="val">${todayDone === null ? '—' : `${todayDone} / ${H.list.length}`}</div></div>
      </div>
      <div class="card section-gap"><div class="card-title">Nawyki zrobione każdego dnia</div><div class="chart-box" style="height:200px"><canvas id="ch-habits"></canvas></div></div>
      <div class="card section-gap"><div class="card-title">${MONTHS[hv.m]} ${hv.y}</div>
        ${H.list.length ? `<div class="habit-wrap"><table class="h">
          <thead><tr><th class="name">Nawyk</th><th>Kategoria</th><th>Cel / tydz.</th><th>Zrobione</th><th>% celu</th>${dayHead}<th></th></tr>
          <tr><th class="name dow"></th><th class="dow"></th><th class="dow"></th><th class="dow"></th><th class="dow"></th>${dowHead}<th class="dow"></th></tr></thead>
          <tbody>${rows}</tbody>
          <tfoot><tr><td class="name" style="background:var(--l1)">Zrobione dziennie</td><td></td><td></td><td>${totalDone}</td><td></td>${perDay.map((v) => `<td>${v || ''}</td>`).join('')}<td></td></tr></tfoot>
        </table></div>` : '<div class="empty">Nie masz jeszcze nawyków — dodaj pierwszy poniżej ✨</div>'}
        <div class="card-body"><div class="form-row">
          <input class="inp" id="h-name" placeholder="Nowy nawyk (np. Spacer)">
          <select class="inp" id="h-cat">${H.cats.map((c) => `<option>${esc(c)}</option>`).join('')}</select>
          <input class="inp" id="h-target" inputmode="numeric" placeholder="Ile razy w tygodniu (1–7)" value="7">
          <button class="btn" data-act="add-habit">+ Dodaj nawyk</button>
        </div></div>
      </div>`;
    chart('ch-habits', {
      type: 'bar',
      data: { labels: perDay.map((_, i) => i + 1), datasets: [{ label: 'Zrobione', data: perDay, backgroundColor: '#d3a1b4', hoverBackgroundColor: '#954063', borderRadius: 4 }] },
      options: { plugins: { legend: { display: false }, emptyText: { text: 'Odhacz pierwsze nawyki, a tu pojawi się wykres' } },
        scales: { y: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: '#f5e0e8' }, suggestedMax: Math.max(1, H.list.length) }, x: { grid: { display: false } } } }
    });
  }


  // ═════════════════════ JADŁOSPIS ═════════════════════
  const MEALS = [
    { id: 'sniadanie', name: 'Śniadanie', icon: '🥐' },
    { id: 'uczelnia', name: 'Na uczelnię', icon: '🎒' },
    { id: 'obiad', name: 'Obiad', icon: '🍲' },
    { id: 'kolacja', name: 'Kolacja', icon: '🌙' }
  ];
  const DAY_NAMES = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota', 'Niedziela'];
  let mealWeek = weekStart(now);
  const addDays = (isoStr, n) => { const [y, m, d] = isoStr.split('-').map(Number); return iso(new Date(y, m - 1, d + n)); };
  function weekPlan(key, create) {
    const W = D().meals.weeks;
    if (!W[key] && create) W[key] = {};
    return W[key] || {};
  }
  function renderJadlospis() {
    const plan = weekPlan(mealWeek, false);
    const thisWeek = weekStart(now); const today = todayISO();
    const end = addDays(mealWeek, 6);
    const filled = Object.values(plan).filter((v) => v && String(v).trim()).length;
    const prevKey = addDays(mealWeek, -7);
    const prevHas = Object.values(weekPlan(prevKey, false)).some((v) => v && String(v).trim());
    const label = mealWeek === thisWeek ? 'Ten tydzień' : mealWeek === addDays(thisWeek, 7) ? 'Następny tydzień' : mealWeek === addDays(thisWeek, -7) ? 'Poprzedni tydzień' : 'Tydzień';
    const days = DAY_NAMES.map((dn, i) => {
      const date = addDays(mealWeek, i);
      const fields = MEALS.map((m) => {
        const k = i + '|' + m.id;
        return `<label class="meal"><span>${m.icon} ${m.name}</span>
          <textarea class="inp" rows="2" data-meal="${k}" placeholder="—">${esc(plan[k] || '')}</textarea></label>`;
      }).join('');
      return `<div class="card day-card ${date === today ? 'is-today' : ''}">
        <div class="card-title">${dn}<small>${fmtDate(date).slice(0, 5)}${date === today ? ' · dziś' : ''}</small></div>
        <div class="card-body">${fields}</div></div>`;
    }).join('');
    $('#view-jadlospis').innerHTML = `
      <div class="row-between">
        <div class="script-title" style="text-align:left">Jadłospis</div>
        <div class="month-nav"><button class="btn soft round" data-act="mw" data-d="-7" aria-label="Poprzedni tydzień">‹</button>
          <div style="text-align:center;min-width:190px"><div class="month-name" style="font-size:20px;letter-spacing:.08em">${label}</div>
          <div class="muted">${fmtDate(mealWeek)} – ${fmtDate(end)}</div></div>
          <button class="btn soft round" data-act="mw" data-d="7" aria-label="Następny tydzień">›</button></div>
      </div>
      <div class="row-between section-gap">
        <div class="muted">Zaplanowane posiłki: <b>${filled} / 28</b>. Każdy nowy tydzień zaczyna się pusty — poprzednie zostają w historii (strzałka ‹).</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          ${mealWeek !== thisWeek ? '<button class="btn ghost small" data-act="mw-today">Wróć do tego tygodnia</button>' : ''}
          ${prevHas ? '<button class="btn soft small" data-act="meal-copy">Skopiuj z poprzedniego tygodnia</button>' : ''}
          ${filled ? '<button class="btn ghost small" data-act="meal-clear">Wyczyść tydzień</button>' : ''}
        </div>
      </div>
      <div class="week-grid section-gap">${days}</div>`;
  }

  // ═════════════════════ TRENING ═════════════════════
  const vol = (log) => log.exercises.reduce((a, e) => a + e.sets.reduce((b, s) => b + num(s.kg) * num(s.reps), 0), 0);
  const logsSorted = () => D().gym.logs.slice().sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id));
  function lastSets(name) { for (const l of logsSorted()) { const e = l.exercises.find((x) => x.name === name); if (e && e.sets.length) return e.sets; } return []; }
  function weekStart(d) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return iso(x); }

  function renderTrening() {
    const GY = D().gym; const logs = logsSorted();
    const mk = mkey(now.getFullYear(), now.getMonth()); const ws = weekStart(now);
    const thisMonth = logs.filter((l) => l.date.startsWith(mk)).length;
    const thisWeek = logs.filter((l) => l.date >= ws && l.date <= todayISO()).length;
    const tpls = GY.templates.map((t) => `<div class="card">
        <div class="tpl-head"><div><div class="tpl-name">${esc(t.name)} ${esc(t.emoji || '')}</div><div class="muted">${t.exercises.length} ćwiczeń</div></div></div>
        <ul class="ex-list">${t.exercises.map((e) => `<li><span>${esc(e.name)}</span><span class="sr">${esc(e.sets)} × ${esc(e.reps)}</span></li>`).join('')}</ul>
        <div class="tpl-foot"><button class="btn" data-act="start-wo" data-id="${t.id}">▶ Zacznij trening</button><button class="btn ghost" data-act="edit-tpl" data-id="${t.id}">Edytuj</button></div>
      </div>`).join('');
    // kalendarz
    const cmk = mkey(gv.y, gv.m); const days = new Set(logs.filter((l) => l.date.startsWith(cmk)).map((l) => +l.date.slice(8, 10)));
    const off = dowIdx(gv.y, gv.m, 1); let cal = DOW.map((d) => `<div class="dn">${d}</div>`).join('') + '<div></div>'.repeat(off);
    for (let d = 1; d <= daysIn(gv.y, gv.m); d++) { const td = gv.y === now.getFullYear() && gv.m === now.getMonth() && d === now.getDate(); cal += `<div class="c ${days.has(d) ? 'on' : ''} ${td ? 'td' : ''}">${d}</div>`; }
    // ćwiczenia do wykresu postępu
    const names = [...new Set([...logs.flatMap((l) => l.exercises.map((e) => e.name)), ...GY.templates.flatMap((t) => t.exercises.map((e) => e.name))])];
    if (!gymExerciseManual || !names.includes(gymExercise)) gymExercise = logs[0] && logs[0].exercises[0] ? logs[0].exercises[0].name : (names[0] || '');
    const hist = logs.slice(0, 20).map((l) => `<details class="hist-item"><summary><span><b>${fmtDate(l.date)}</b> · ${esc(l.name)}</span><span class="muted">${Math.round(vol(l)).toLocaleString('pl-PL')} kg obj.</span></summary>
        <div class="det">${l.exercises.map((e) => `<div><b>${esc(e.name)}:</b> ${e.sets.map((s) => `${esc(s.kg || 0)} kg × ${esc(s.reps || 0)}`).join(', ')}</div>`).join('')}
        ${l.note ? `<div class="muted" style="margin-top:4px">📝 ${esc(l.note)}</div>` : ''}
        <button class="btn ghost small" style="margin-top:8px" data-act="del-log" data-id="${l.id}">Usuń trening</button></div></details>`).join('');
    $('#view-trening').innerHTML = `
      <div class="row-between"><div class="script-title" style="text-align:left">Plan treningowy</div><button class="btn soft" data-act="new-tpl">+ Nowy szablon</button></div>
      <div class="kpis section-gap">
        <div class="kpi"><div class="lbl">W tym tygodniu</div><div class="val">${thisWeek}</div></div>
        <div class="kpi"><div class="lbl">W tym miesiącu</div><div class="val">${thisMonth}</div></div>
        <div class="kpi"><div class="lbl">Łącznie</div><div class="val">${logs.length}</div></div>
        <div class="kpi"><div class="lbl">Ostatni trening</div><div class="val" style="font-size:18px">${logs[0] ? fmtDate(logs[0].date) : '—'}</div></div>
      </div>
      <div class="grid section-gap" style="grid-template-columns:minmax(0,2fr) minmax(280px,1fr)" id="gym-grid">
        <div class="grid g2" style="align-content:start">${tpls}</div>
        <div class="stack">
          <div class="card"><div class="card-title">Kalendarz treningów</div><div class="card-body">
            <div class="month-nav" style="justify-content:center;margin:0 0 10px"><button class="btn soft round" data-act="gm" data-d="-1">‹</button><b style="min-width:140px;text-align:center">${MONTHS[gv.m]} ${gv.y}</b><button class="btn soft round" data-act="gm" data-d="1">›</button></div>
            <div class="cal">${cal}</div></div></div>
          <div class="card"><div class="card-title">Postęp</div><div class="card-body" style="padding-bottom:0">
            <select class="inp" style="width:100%" data-gymex="1">${names.map((n) => `<option ${n === gymExercise ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
            <div class="chart-box"><canvas id="ch-gym"></canvas></div></div>
          <div class="card"><div class="card-title">Historia</div><div class="card-body">${hist || '<div class="empty">Tu pojawią się zapisane treningi.</div>'}</div></div>
        </div>
      </div>`;
    if (window.innerWidth < 900) $('#gym-grid').style.gridTemplateColumns = '1fr';
    const pts = logs.slice().reverse().map((l) => { const e = l.exercises.find((x) => x.name === gymExercise); if (!e || !e.sets.length) return null;
      return { x: fmtDate(l.date).slice(0, 5), y: Math.max(...e.sets.map((s) => num(s.kg))) }; }).filter(Boolean);
    chart('ch-gym', {
      type: 'line',
      data: { labels: pts.map((p) => p.x), datasets: [{ label: 'Największy ciężar (kg)', data: pts.map((p) => p.y), borderColor: '#954063', backgroundColor: '#e9c4d1', pointBackgroundColor: '#954063', tension: .25, fill: true }] },
      options: { plugins: { legend: { display: false }, emptyText: { text: 'Zapisz trening, a tu zobaczysz postęp' },
        tooltip: { callbacks: { label: (c) => ` ${c.raw} kg` } } }, scales: { y: { beginAtZero: false, grid: { color: '#f5e0e8' }, ticks: { callback: (v) => v + ' kg' } }, x: { grid: { display: false } } } }
    });
  }

  // Modal: zapis treningu i edycja szablonu
  function modal(html) {
    let m = $('#modal'); if (!m) { m = document.createElement('div'); m.id = 'modal'; m.className = 'modal'; document.body.appendChild(m);
      m.addEventListener('click', (e) => { if (e.target === m) closeModal(); }); }
    m.innerHTML = `<div class="card">${html}</div>`; m.classList.add('open'); document.body.style.overflow = 'hidden';
  }
  function closeModal() { const m = $('#modal'); if (m) m.classList.remove('open'); document.body.style.overflow = ''; }

  function setRow(i, s, target) {
    return `<div class="set-row"><span class="lbl">Seria ${i + 1}</span>
      <input class="inp" inputmode="decimal" data-kg placeholder="kg" value="${esc(s && s.kg !== undefined ? s.kg : '')}">
      <input class="inp" inputmode="numeric" data-reps placeholder="powt. (${esc(target)})" value="${esc(s && s.reps !== undefined ? s.reps : '')}">
      <button class="x" style="opacity:.7" data-act="rm-set" title="Usuń serię">×</button></div>`;
  }
  function openWorkout(tplId) {
    const t = D().gym.templates.find((x) => x.id === tplId); if (!t) return;
    const blocks = t.exercises.map((e, ei) => {
      const prev = lastSets(e.name); const n = Math.max(1, num(e.sets) || prev.length || 3);
      const rows = Array.from({ length: n }, (_, i) => setRow(i, prev[i] ? { kg: prev[i].kg, reps: '' } : null, e.reps)).join('');
      return `<div class="log-ex" data-ex="${esc(e.name)}"><h4><span>${esc(e.name)}</span><small>cel: ${esc(e.sets)} × ${esc(e.reps)}${prev.length ? ` · ostatnio: ${prev.map((s) => esc(s.kg || 0)).join('/')} kg` : ''}</small></h4>
        <div data-sets>${rows}</div><div style="padding:4px 12px 10px"><button class="btn ghost small" data-act="add-set" data-target="${esc(e.reps)}">+ seria</button></div></div>`;
    }).join('');
    modal(`<div class="card-title">${esc(t.name)} ${esc(t.emoji || '')}</div><div class="card-body">
      <div class="form-row" style="margin-bottom:12px"><label class="muted" style="flex:0 0 auto">Data</label><input type="date" class="inp" id="wo-date" value="${todayISO()}"></div>
      <div class="muted" style="margin-bottom:10px">Ciężar podpowiada się z ostatniego treningu. Puste serie nie zostaną zapisane.</div>
      ${blocks}
      <input class="inp" id="wo-note" style="width:100%;margin-bottom:12px" placeholder="Notatka (opcjonalnie)">
      <div class="row-between"><button class="btn ghost" data-act="close-modal">Anuluj</button><button class="btn" data-act="save-wo" data-id="${t.id}">Zapisz trening 💪</button></div>
    </div>`);
  }
  function saveWorkout(tplId) {
    const t = D().gym.templates.find((x) => x.id === tplId);
    const exercises = $$('#modal .log-ex').map((b) => ({ name: b.dataset.ex,
      sets: $$('.set-row', b).map((r) => ({ kg: num($('[data-kg]', r).value), reps: num($('[data-reps]', r).value) })).filter((s) => s.kg || s.reps) })).filter((e) => e.sets.length);
    if (!exercises.length) { toast('Wpisz przynajmniej jedną serię'); return; }
    D().gym.logs.push({ id: S.uid(), date: $('#wo-date').value || todayISO(), templateId: tplId, name: (t ? t.name + ' ' + (t.emoji || '') : 'Trening').trim(), exercises, note: $('#wo-note').value.trim() });
    save(); closeModal(); renderTrening(); toast('Zapisano trening 💪');
  }
  function exRow(e) {
    return `<div class="set-row" style="grid-template-columns:1fr 70px 80px 34px;padding:4px 0" data-exrow>
      <input class="inp" data-exname placeholder="Nazwa ćwiczenia" value="${esc(e ? e.name : '')}">
      <input class="inp" data-exsets inputmode="numeric" placeholder="serie" value="${esc(e ? e.sets : 3)}">
      <input class="inp" data-exreps placeholder="powt." value="${esc(e ? e.reps : '10')}">
      <button class="x" style="opacity:.7" data-act="rm-exrow">×</button></div>`;
  }
  function openTemplate(id) {
    const t = id ? D().gym.templates.find((x) => x.id === id) : { id: '', name: '', emoji: '🩷', exercises: [] };
    modal(`<div class="card-title">${id ? 'Edytuj szablon' : 'Nowy szablon'}</div><div class="card-body">
      <div class="form-row" style="margin-bottom:12px"><input class="inp" id="tp-name" placeholder="Nazwa, np. glute day" value="${esc(t.name)}">
        <input class="inp" id="tp-emoji" style="flex:0 0 70px;text-align:center" value="${esc(t.emoji || '')}" placeholder="💗"></div>
      <div class="muted" style="display:grid;grid-template-columns:1fr 70px 80px 34px;gap:8px"><span>Ćwiczenie</span><span>Serie</span><span>Powt.</span><span></span></div>
      <div id="tp-ex">${(t.exercises.length ? t.exercises : [null]).map(exRow).join('')}</div>
      <button class="btn ghost small" data-act="add-exrow" style="margin:8px 0 16px">+ ćwiczenie</button>
      <div class="row-between">${id ? `<button class="btn ghost" data-act="del-tpl" data-id="${id}" style="color:var(--red)">Usuń szablon</button>` : '<span></span>'}
        <div style="display:flex;gap:8px"><button class="btn ghost" data-act="close-modal">Anuluj</button><button class="btn" data-act="save-tpl" data-id="${id}">Zapisz</button></div></div>
    </div>`);
  }
  function saveTemplate(id) {
    const name = $('#tp-name').value.trim(); if (!name) { toast('Podaj nazwę szablonu'); return; }
    const exercises = $$('#tp-ex [data-exrow]').map((r) => ({ name: $('[data-exname]', r).value.trim(), sets: num($('[data-exsets]', r).value) || 3, reps: $('[data-exreps]', r).value.trim() || '10' })).filter((e) => e.name);
    const T = D().gym.templates;
    if (id) Object.assign(T.find((x) => x.id === id), { name, emoji: $('#tp-emoji').value.trim(), exercises });
    else T.push({ id: S.uid(), name, emoji: $('#tp-emoji').value.trim(), exercises });
    save(); closeModal(); renderTrening(); toast('Zapisano szablon');
  }


  // ═════════════════════ WAGA ═════════════════════
  let wRange = 90; // dni; 0 = wszystko
  const kg = (v) => v.toLocaleString('pl-PL', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' kg';
  const kgDiff = (d) => (d > 0 ? '+' : d < 0 ? '−' : '±') + Math.abs(d).toLocaleString('pl-PL', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' kg';
  function renderWaga() {
    const W = D().weight;
    const list = W.entries.slice().sort((a, b) => a.date.localeCompare(b.date));
    const first = list[0], last = list[list.length - 1];
    const goal = num(W.goal);
    const before = (days) => { const d = new Date(); d.setDate(d.getDate() - days); const k = iso(d); let e = null; for (const x of list) if (x.date <= k) e = x; return e; };
    const m30 = before(30);
    const toGoal = last && goal ? last.kg - goal : null;
    let from = '';
    if (wRange) { const d = new Date(); d.setDate(d.getDate() - wRange); from = iso(d); }
    const shown = list.filter((e) => !from || e.date >= from);
    const hist = list.slice().reverse().map((e, i, arr) => {
      const prev = arr[i + 1];
      return `<tr><td>${fmtDate(e.date)}</td><td class="num"><b>${kg(e.kg)}</b></td>
        <td class="num muted">${prev ? kgDiff(e.kg - prev.kg) : '—'}</td><td>${esc(e.note || '')}</td>
        <td style="width:30px"><button class="x" style="opacity:.7" data-act="del-weight" data-id="${e.id}" title="Usuń">×</button></td></tr>`;
    }).join('');
    const rb = (v, label) => `<button class="${wRange === v ? 'active' : ''}" data-act="wrange" data-v="${v}">${label}</button>`;
    $('#view-waga').innerHTML = `
      <div class="script-title" style="text-align:left">Waga</div>
      <div class="kpis section-gap">
        <div class="kpi"><div class="lbl">Aktualna waga</div><div class="val">${last ? kg(last.kg) : '—'}</div><div class="muted">${last ? fmtDate(last.date) : 'brak pomiarów'}</div></div>
        <div class="kpi"><div class="lbl">Od początku</div><div class="val">${list.length > 1 ? kgDiff(last.kg - first.kg) : '—'}</div><div class="muted">${list.length > 1 ? 'od ' + fmtDate(first.date) : ''}</div></div>
        <div class="kpi"><div class="lbl">Ostatnie 30 dni</div><div class="val">${m30 && m30 !== last ? kgDiff(last.kg - m30.kg) : '—'}</div><div class="muted">${m30 && m30 !== last ? 'od ' + fmtDate(m30.date) : ''}</div></div>
        <div class="kpi"><div class="lbl">Cel</div>
          <div class="val"><input class="inp" style="width:110px;text-align:center;font-family:var(--serif);font-size:18px" inputmode="decimal" data-wgoal="1" placeholder="np. 60" value="${goal ? String(goal).replace('.', ',') : ''}"></div>
          <div class="muted">${toGoal === null ? 'wpisz cel (kg)' : Math.abs(toGoal) < 0.05 ? 'cel osiągnięty 🎉' : 'do celu: ' + kg(Math.abs(toGoal))}</div></div>
      </div>
      <div class="grid section-gap" style="grid-template-columns:minmax(0,2fr) minmax(280px,1fr);align-items:start" id="w-grid">
        <div class="card"><div class="card-title">Wykres wagi</div>
          <div class="card-body" style="padding-bottom:0;text-align:center"><div class="range">${rb(30, '30 dni')}${rb(90, '3 mies.')}${rb(365, 'Rok')}${rb(0, 'Wszystko')}</div></div>
          <div class="chart-box tall"><canvas id="ch-weight"></canvas></div></div>
        <div class="stack">
          <div class="card"><div class="card-title">Dodaj pomiar</div><div class="card-body">
            <div class="form-col">
              <input type="date" class="inp" id="wg-date" value="${todayISO()}">
              <input class="inp" id="wg-kg" inputmode="decimal" placeholder="Waga w kg, np. 62,4">
              <input class="inp" id="wg-note" placeholder="Notatka (opcjonalnie)">
              <button class="btn" data-act="add-weight">+ Zapisz pomiar</button>
            </div>
            <div class="muted" style="margin-top:8px">Jeden pomiar na dzień — nowy wpis z tą samą datą zastąpi poprzedni.</div>
          </div></div>
          <div class="card"><div class="card-title">Historia</div>
            ${list.length ? `<div style="max-height:360px;overflow-y:auto"><table class="t"><thead><tr><th>Data</th><th class="num">Waga</th><th class="num">Zmiana</th><th>Notatka</th><th></th></tr></thead><tbody>${hist}</tbody></table></div>`
              : '<div class="empty">Dodaj pierwszy pomiar ✨</div>'}</div>
        </div>
      </div>`;
    if (window.innerWidth < 900) $('#w-grid').style.gridTemplateColumns = '1fr';
    const sets = [{ label: 'Waga', data: shown.map((e) => e.kg), borderColor: '#954063', backgroundColor: 'rgba(233,196,209,.45)', pointBackgroundColor: '#954063', pointRadius: shown.length > 60 ? 0 : 3, tension: .3, fill: true }];
    if (goal) sets.push({ label: 'Cel', data: shown.map(() => goal), borderColor: '#b77a92', borderDash: [6, 5], borderWidth: 1.5, pointRadius: 0, fill: false });
    chart('ch-weight', {
      type: 'line',
      data: { labels: shown.map((e) => fmtDate(e.date).slice(0, wRange && wRange <= 90 ? 5 : 10)), datasets: sets },
      options: { plugins: { legend: { display: !!goal, position: 'bottom' }, emptyText: { text: list.length ? 'Brak pomiarów w tym okresie' : 'Dodaj pierwszy pomiar' },
        tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}: ${kg(c.raw)}` } } },
        scales: { y: { display: shown.length > 0, grace: '5%', grid: { color: '#f5e0e8' }, ticks: { callback: (v) => v + ' kg' } }, x: { display: shown.length > 0, grid: { display: false }, ticks: { maxTicksLimit: 8 } } } }
    });
  }

  // ═════════════════════ WISHLISTA ═════════════════════
  const PRIO = ['Wysoki', 'Średni', 'Niski'];
  function renderWishlista() {
    const W = D().wishlist;
    const items = W.items.slice().sort((a, b) => (a.bought - b.bought) || (PRIO.indexOf(a.prio) - PRIO.indexOf(b.prio)));
    const toBuy = W.items.filter((i) => !i.bought).reduce((a, i) => a + num(i.price), 0);
    const bought = W.items.filter((i) => i.bought).reduce((a, i) => a + num(i.price), 0);
    const prioBg = { 'Wysoki': '#b77a92', 'Średni': '#d3a1b4', 'Niski': '#f5e0e8' };
    const rows = items.map((i) => `<tr class="${i.bought ? 'done' : ''}"><td class="chk"><input type="checkbox" data-wbought="${i.id}" ${i.bought ? 'checked' : ''}></td>
      <td><b>${esc(i.name)}</b></td><td><span class="pill">${esc(i.cat)}</span></td>
      <td><span class="pill" style="background:${prioBg[i.prio] || '#f5e0e8'};color:${i.prio === 'Wysoki' ? '#fff' : 'inherit'}">${esc(i.prio)}</span></td>
      <td class="num">${i.price ? money(num(i.price)) : '—'}</td>
      <td>${i.link ? `<a href="${esc(/^https?:\/\//i.test(i.link) ? i.link : 'https://' + i.link)}" target="_blank" rel="noopener">otwórz ↗</a>` : ''}</td>
      <td><button class="x" style="opacity:.7" data-act="del-wish" data-id="${i.id}">×</button></td></tr>`).join('');
    $('#view-wishlista').innerHTML = `
      <div class="script-title">Wishlista</div><div class="month-sub">Rzeczy, o których marzę</div>
      <div class="kpis section-gap" style="grid-template-columns:repeat(3,minmax(0,1fr))">
        <div class="kpi"><div class="lbl">Do kupienia</div><div class="val">${money(toBuy)}</div></div>
        <div class="kpi"><div class="lbl">Kupione</div><div class="val">${money(bought)}</div></div>
        <div class="kpi"><div class="lbl">Pozycji na liście</div><div class="val">${W.items.filter((i) => !i.bought).length}</div></div>
      </div>
      <div class="card section-gap"><div class="card-title">Dodaj marzenie</div><div class="card-body"><div class="form-row">
        <input class="inp" id="w-name" placeholder="Co chcesz kupić?">
        <select class="inp" id="w-cat">${W.cats.map((c) => `<option>${esc(c)}</option>`).join('')}</select>
        <select class="inp" id="w-prio">${PRIO.map((p) => `<option ${p === 'Średni' ? 'selected' : ''}>${p}</option>`).join('')}</select>
        <input class="inp" id="w-price" inputmode="decimal" placeholder="Cena">
        <input class="inp" id="w-link" placeholder="Link (opcjonalnie)">
        <button class="btn" data-act="add-wish">+ Dodaj</button></div></div></div>
      <div class="card section-gap"><div class="card-title">Moja lista</div>
        ${items.length ? `<div style="overflow-x:auto"><table class="t"><thead><tr><th>✓</th><th>Rzecz</th><th>Kategoria</th><th>Priorytet</th><th class="num">Cena</th><th>Link</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`
          : '<div class="empty">Lista jest pusta — dodaj pierwszą rzecz ✨</div>'}</div>`;
  }

  // ═════════════════════ Nawigacja i zdarzenia ═════════════════════
  const renders = { budzet: renderBudget, finanse: renderFinanse, nawyki: renderNawyki, jadlospis: renderJadlospis, trening: renderTrening, waga: renderWaga, wishlista: renderWishlista };
  let current = 'budzet';
  function show(tab) {
    if (!renders[tab]) tab = 'budzet';
    current = tab;
    $$('button[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    $('#more-btn').classList.toggle('active', ['finanse', 'jadlospis', 'waga', 'wishlista'].includes(tab));
    toggleMore(false);
    $$('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + tab));
    if (location.hash !== '#' + tab) history.replaceState(null, '', '#' + tab);
    renders[tab]();
    if (tab === 'jadlospis' && window.innerWidth < 560) { const t = $('.day-card.is-today'); if (t) setTimeout(() => t.scrollIntoView({ block: 'start' }), 50); }
  }
  const rerender = () => renders[current]();

  document.addEventListener('click', (e) => {
    const tabBtn = e.target.closest('button[data-tab]'); if (tabBtn) { if (tabBtn.dataset.tab !== current) window.scrollTo(0, 0); show(tabBtn.dataset.tab); return; }
    if (e.target.id === 'more') { toggleMore(false); return; }
    const el = e.target.closest('[data-act]'); if (!el) return;
    const a = el.dataset.act; const id = el.dataset.id;
    const B = D().budget;
    switch (a) {
      case 'bm': shift(bv, +el.dataset.d); rerender(); break;
      case 'bm-today': bv.y = now.getFullYear(); bv.m = now.getMonth(); rerender(); break;
      case 'hm': shift(hv, +el.dataset.d); rerender(); break;
      case 'gm': shift(gv, +el.dataset.d); rerender(); break;
      case 'add-cat': {
        const g = G(el.dataset.g); const inp = $(`[data-newcat="${g.id}"]`); const v = inp.value.trim();
        if (!v) { inp.focus(); return; }
        if (g.cats.includes(v)) { toast('Taka kategoria już jest'); return; }
        g.cats.push(v); save(); rerender(); toast(`Dodano „${v}”`); break;
      }
      case 'del-cat': {
        const g = G(el.dataset.g); const c = el.dataset.c;
        if (!confirm(`Usunąć kategorię „${c}”? Zapisane wpisy w Finansach zostaną.`)) return;
        g.cats = g.cats.filter((x) => x !== c); save(); rerender(); break;
      }
      case 'add-tx': {
        const amount = num($('#tx-amount').value); if (!amount) { toast('Wpisz kwotę'); $('#tx-amount').focus(); return; }
        const t = { id: S.uid(), date: $('#tx-date').value || todayISO(), desc: $('#tx-desc').value.trim(), group: $('#tx-group').value, cat: $('#tx-cat').value, amount };
        B.tx.push(t); sessionStorage.setItem('lastGroup', t.group);
        const [y, m] = t.date.split('-'); bv.y = +y; bv.m = +m - 1;
        save(); rerender(); toast('Dodano wpis'); setTimeout(() => { const d = $('#tx-desc'); if (d) d.focus(); }, 0); break;
      }
      case 'del-tx': B.tx = B.tx.filter((t) => t.id !== id); save(); rerender(); break;
      case 'add-habit': {
        const name = $('#h-name').value.trim(); if (!name) { $('#h-name').focus(); return; }
        D().habits.list.push({ id: S.uid(), name, cat: $('#h-cat').value, target: Math.min(7, Math.max(1, num($('#h-target').value) || 7)) });
        save(); rerender(); break;
      }
      case 'del-habit': { const h = D().habits.list.find((x) => x.id === id); if (!h || !confirm(`Usunąć nawyk „${h.name}”?`)) return;
        D().habits.list = D().habits.list.filter((x) => x.id !== id); save(); rerender(); break; }
      case 'start-wo': openWorkout(id); break;
      case 'save-wo': saveWorkout(id); break;
      case 'add-set': { const box = el.closest('.log-ex').querySelector('[data-sets]'); box.insertAdjacentHTML('beforeend', setRow(box.children.length, null, el.dataset.target)); break; }
      case 'rm-set': { const box = el.closest('[data-sets]'); el.closest('.set-row').remove(); $$('.lbl', box).forEach((l, i) => { l.textContent = 'Seria ' + (i + 1); }); break; }
      case 'edit-tpl': openTemplate(id); break;
      case 'new-tpl': openTemplate(''); break;
      case 'add-exrow': $('#tp-ex').insertAdjacentHTML('beforeend', exRow(null)); break;
      case 'rm-exrow': el.closest('[data-exrow]').remove(); break;
      case 'save-tpl': saveTemplate(id); break;
      case 'del-tpl': { if (!confirm('Usunąć ten szablon? Zapisane treningi zostaną w historii.')) return;
        D().gym.templates = D().gym.templates.filter((t) => t.id !== id); save(); closeModal(); renderTrening(); break; }
      case 'del-log': if (confirm('Usunąć ten trening z historii?')) { D().gym.logs = D().gym.logs.filter((l) => l.id !== id); save(); rerender(); } break;
      case 'close-modal': closeModal(); break;
      case 'add-wish': {
        const name = $('#w-name').value.trim(); if (!name) { $('#w-name').focus(); return; }
        D().wishlist.items.push({ id: S.uid(), name, cat: $('#w-cat').value, prio: $('#w-prio').value, price: num($('#w-price').value), link: $('#w-link').value.trim(), bought: false });
        save(); rerender(); break;
      }
      case 'del-wish': D().wishlist.items = D().wishlist.items.filter((i) => i.id !== id); save(); rerender(); break;
      case 'add-weight': {
        const v = num($('#wg-kg').value); if (v <= 0 || v > 400) { toast('Wpisz wagę w kg'); $('#wg-kg').focus(); return; }
        const date = $('#wg-date').value || todayISO(); const W = D().weight;
        W.entries = W.entries.filter((e) => e.date !== date);
        W.entries.push({ id: S.uid(), date, kg: Math.round(v * 10) / 10, note: $('#wg-note').value.trim() });
        save(); rerender(); toast('Zapisano pomiar'); break;
      }
      case 'del-weight': if (confirm('Usunąć ten pomiar?')) { D().weight.entries = D().weight.entries.filter((e) => e.id !== id); save(); rerender(); } break;
      case 'wrange': wRange = +el.dataset.v; rerender(); break;
      case 'mw': mealWeek = addDays(mealWeek, +el.dataset.d); rerender(); break;
      case 'mw-today': mealWeek = weekStart(now); rerender(); break;
      case 'meal-copy': {
        const cur = weekPlan(mealWeek, false);
        if (Object.values(cur).some((v) => v && String(v).trim()) && !confirm('Zastąpić posiłki w tym tygodniu posiłkami z poprzedniego?')) return;
        D().meals.weeks[mealWeek] = Object.assign({}, weekPlan(addDays(mealWeek, -7), false));
        save(); rerender(); toast('Skopiowano jadłospis'); break;
      }
      case 'meal-clear': if (confirm('Wyczyścić wszystkie posiłki w tym tygodniu?')) { delete D().meals.weeks[mealWeek]; save(); rerender(); } break;
      case 'more': toggleMore(); break;
      case 'quick-add': toggleMore(false); show('finanse'); window.scrollTo(0, 0); setTimeout(() => { const a = $('#tx-amount'); if (a) a.focus(); }, 60); break;
      case 'profile': toggleMore(false); openProfile(); break;
      case 'avatar-pick': $('#avatar-input').click(); break;
      case 'avatar-remove': D().profile.avatar = ''; save(); renderMe(); openProfile(); break;
      case 'avatar-google': if (S.cloud.user && S.cloud.user.photo) { D().profile.avatar = S.cloud.user.photo; save(); renderMe(); openProfile(); } break;
      case 'profile-save': { const n = $('#pf-name'); D().profile.name = n ? n.value.trim().slice(0, 40) : ''; save(); renderMe(); closeModal(); toast('Zapisano profil'); break; }
      case 'login': S.signIn(); break;
      case 'logout': S.signOut(); break;
    }
  });

  document.addEventListener('change', (e) => {
    const t = e.target; const ds = t.dataset; const key = mkey(bv.y, bv.m);
    if (t.id === 'tx-group') { $('#tx-cat').innerHTML = catOptions(t.value); return; }
    if (ds.plan !== undefined) { monthData(key).plans[ds.plan] = num(t.value); save(); rerender(); return; }
    if (ds.start !== undefined) { monthData(key).start = num(t.value); save(); rerender(); return; }
    if (ds.paid !== undefined) { monthData(key).paid[ds.paid] = t.checked; save(); rerender(); return; }
    if (ds.due !== undefined) { D().budget.due[ds.due] = t.value.trim(); save(); return; }
    if (ds.hd !== undefined) {
      const [hid, d] = ds.hd.split('|'); const hk = mkey(hv.y, hv.m); const C = D().habits.checks;
      C[hk] = C[hk] || {}; const set = new Set(C[hk][hid] || []); t.checked ? set.add(+d) : set.delete(+d);
      C[hk][hid] = [...set].sort((a, b) => a - b); save(); rerender(); return;
    }
    if (ds.hname !== undefined) { const h = D().habits.list.find((x) => x.id === ds.hname); if (h && t.value.trim()) { h.name = t.value.trim(); save(); } return; }
    if (ds.hcat !== undefined) { const h = D().habits.list.find((x) => x.id === ds.hcat); if (h) { h.cat = t.value; save(); } return; }
    if (ds.htarget !== undefined) { const h = D().habits.list.find((x) => x.id === ds.htarget); if (h) { h.target = Math.min(7, Math.max(1, num(t.value) || 1)); save(); rerender(); } return; }
    if (ds.gymex !== undefined) { gymExercise = t.value; gymExerciseManual = true; renderTrening(); return; }
    if (ds.meal !== undefined) {
      const p = weekPlan(mealWeek, true); const v = t.value.trim();
      if (v) p[ds.meal] = v; else delete p[ds.meal];
      if (!Object.keys(p).length) delete D().meals.weeks[mealWeek];
      save(); return;
    }
    if (ds.wgoal !== undefined) { D().weight.goal = Math.max(0, num(t.value)); save(); rerender(); return; }
    if (ds.wbought !== undefined) { const i = D().wishlist.items.find((x) => x.id === ds.wbought); if (i) { i.bought = t.checked; save(); rerender(); } return; }
  });
  // Enter w polach dodawania
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
    const t = e.target;
    if (t.dataset.newcat) { $(`[data-act="add-cat"][data-g="${t.dataset.newcat}"]`).click(); return; }
    const map = { 'tx-amount': 'add-tx', 'tx-desc': 'add-tx', 'h-name': 'add-habit', 'h-target': 'add-habit', 'w-name': 'add-wish', 'w-price': 'add-wish', 'w-link': 'add-wish', 'wg-kg': 'add-weight', 'wg-note': 'add-weight' };
    if (map[t.id]) { $(`[data-act="${map[t.id]}"]`).click(); return; }
    if (t.classList.contains('cell')) t.blur();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeModal(); toggleMore(false); } });

  // ═════════════════════ Profil, awatar i synchronizacja ═════════════════════
  function displayName() { const p = D().profile; return p.name || (S.cloud.user && S.cloud.user.name) || 'Mój profil'; }
  function avatarHTML(cls) {
    const a = D().profile.avatar;
    if (a) return `<img class="avatar ${cls || ''}" src="${esc(a)}" alt="">`;
    return `<span class="avatar ${cls || ''} initial" aria-hidden="true">${esc((displayName()[0] || '♡').toUpperCase())}</span>`;
  }
  function syncLine() {
    const c = S.cloud;
    if (!c.enabled) return '<span class="dot"></span>Zapis w tej przeglądarce';
    if (c.status === 'connecting') return '<span class="dot"></span>Łączenie…';
    if (!c.user) return '<span class="dot"></span>Niezalogowana';
    if (c.status === 'error') return '<span class="dot err"></span>Błąd synchronizacji';
    return `<span class="dot ok"></span>${c.status === 'saving' ? 'Zapisywanie…' : 'Zsynchronizowano'}`;
  }
  function renderMe() {
    const c = S.cloud;
    $('#me').innerHTML = `<button class="me-card" data-act="profile" aria-label="Profil">${avatarHTML()}
        <span class="me-txt"><b>${esc(displayName())}</b><small>${syncLine()}</small></span></button>
      ${c.enabled && !c.user && c.status !== 'connecting' ? '<button class="btn primary small full" data-act="login">Zaloguj przez Google</button>' : ''}`;
    $('#mtop-avatar').innerHTML = avatarHTML('sm');
    $('#foot-note').innerHTML = c.error ? `<span style="color:var(--red)">${esc(c.error)}</span>`
      : (!c.enabled ? 'Dane zapisują się tylko w tej przeglądarce. Włącz synchronizację Firebase, żeby mieć je na wszystkich urządzeniach.' : '');
  }
  function openProfile() {
    const c = S.cloud; const p = D().profile;
    modal(`<div class="card-title">Profil</div><div class="card-body profile">
      <div class="pf-top">${avatarHTML('lg')}
        <div class="pf-actions">
          <button class="btn primary" data-act="avatar-pick">${p.avatar ? 'Zmień zdjęcie' : 'Dodaj zdjęcie'}</button>
          ${p.avatar ? '<button class="btn ghost" data-act="avatar-remove">Usuń zdjęcie</button>' : ''}
          ${c.user && c.user.photo && p.avatar !== c.user.photo ? '<button class="btn ghost" data-act="avatar-google">Użyj zdjęcia z Google</button>' : ''}
          <span class="muted">Zdjęcie zostaje w Twoich danych (przeglądarka / Twoja baza Firebase) — nie trafia na GitHuba.</span>
        </div></div>
      <label class="field">Imię<input class="inp" id="pf-name" maxlength="40" value="${esc(p.name || '')}" placeholder="${esc((c.user && c.user.name) || 'np. Kasia')}"></label>
      <div class="pf-sync"><div><b>Synchronizacja</b><div class="muted">${syncLine()}${c.user ? ' · ' + esc(c.user.email) : ''}</div></div>
        ${!c.enabled ? '<span class="muted">Wyłączona — uzupełnij js/firebase-config.js</span>'
          : c.user ? '<button class="btn ghost" data-act="logout">Wyloguj</button>' : '<button class="btn primary" data-act="login">Zaloguj przez Google</button>'}</div>
      <div class="row-between"><span></span><div style="display:flex;gap:8px"><button class="btn ghost" data-act="close-modal">Zamknij</button><button class="btn primary" data-act="profile-save">Zapisz</button></div></div>
    </div>`);
  }
  // Zdjęcie: przycinamy do kwadratu 256×256 i zapisujemy jako JPEG (ok. 15–30 kB).
  $('#avatar-input').addEventListener('change', (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    const url = URL.createObjectURL(f); const img = new Image();
    img.onload = () => {
      const s = Math.min(img.naturalWidth, img.naturalHeight); const c = document.createElement('canvas'); c.width = c.height = 256;
      c.getContext('2d').drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 3, s, s, 0, 0, 256, 256);
      URL.revokeObjectURL(url);
      const nameInp = $('#pf-name'); if (nameInp) D().profile.name = nameInp.value.trim().slice(0, 40);
      D().profile.avatar = c.toDataURL('image/jpeg', 0.85); save(); renderMe(); openProfile(); toast('Zapisano zdjęcie');
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast('Nie udało się wczytać zdjęcia — spróbuj JPG lub PNG'); };
    img.src = url;
  });
  function toggleMore(force) {
    const m = $('#more'); const open = force === undefined ? !m.classList.contains('open') : force;
    m.classList.toggle('open', open); m.setAttribute('aria-hidden', open ? 'false' : 'true');
  }

  S.onChange(() => {
    renderMe();
    if (S.dataChanged) { S.dataChanged = false; const m = $('#modal'); if (!m || !m.classList.contains('open')) rerender(); }
  });

  window.addEventListener('hashchange', () => show(location.hash.slice(1)));
  window.addEventListener('resize', () => { if (current === 'waga') { const g = $('#w-grid'); if (g) g.style.gridTemplateColumns = window.innerWidth < 900 ? '1fr' : 'minmax(0,2fr) minmax(280px,1fr)'; } if (current === 'trening') { const g = $('#gym-grid'); if (g) g.style.gridTemplateColumns = window.innerWidth < 900 ? '1fr' : 'minmax(0,2fr) minmax(280px,1fr)'; } });
  renderMe();
  show(location.hash.slice(1) || 'budzet');
})();