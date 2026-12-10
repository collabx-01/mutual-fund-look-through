/* Look-through analyzer: interface. All numbers come from engine.js (window.LT). */
{
'use strict';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clone = o => JSON.parse(JSON.stringify(o));

/* ---------- formatting ---------- */
const nf0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const int = x => nf0.format(Math.round(x));
function inr(x) {
  if (x == null || !isFinite(x)) return '–';
  const a = Math.abs(x), s = x < 0 ? '−' : '';
  if (a >= 1e7) return s + '₹' + (a / 1e7).toFixed(a >= 1e9 ? 1 : 2) + ' Cr';
  if (a >= 1e5) return s + '₹' + (a / 1e5).toFixed(a >= 1e6 ? 1 : 2) + ' L';
  return s + '₹' + nf0.format(a);
}
const pc = (x, d = 1) => x == null || !isFinite(x) ? '–' : x.toFixed(d).replace('-', '−') + '%';          // x already in percent
const pr = (x, d = 1) => x == null || !isFinite(x) ? '–' : (x * 100).toFixed(d).replace('-', '−') + '%';  // x is a ratio
const sg = (x, d = 1, u = '') => { if (x == null || !isFinite(x)) return '–'; const v = Math.abs(x).toFixed(d); return (+v === 0 ? '' : x > 0 ? '+' : '−') + v + u; };
const sgc = x => x > 0.0005 ? 'pos' : x < -0.0005 ? 'neg' : '';
const f2 = x => x == null || !isFinite(x) ? '–' : x.toFixed(2).replace('-', '−');
const dmy = s => new Date(s + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const mon = t => new Date(t).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const sn = f => f.name.replace(/ Fund$/, '');
const AMC = [['ICICI Prudential', 'ICICI Pru'], ['Parag Parikh', 'PPFAS'], ['Nippon India', 'Nippon'], ['Mirae Asset', 'Mirae'], ['Motilal Oswal', 'Motilal'], ['Canara Robeco', 'Canara Rob']];
const ab = f => AMC.reduce((n, [a, b]) => n.replace(a, b), sn(f));   // short fund name for tight spaces
const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
const MAXF = 10;

/* ---------- tooltip (hover and keyboard focus) ---------- */
const tipEl = $('#tip'), tips = new Map(); let tipN = 0;
const tip = html => { const id = 't' + (++tipN); tips.set(id, html); return ` data-tip="${id}" tabindex="0"`; };
const trow = (a, b) => `<div class="tr"><span>${a}</span><span>${b}</span></div>`;
function showTip(html, x, y) {
  tipEl.innerHTML = html; tipEl.style.display = 'block';
  const r = tipEl.getBoundingClientRect(); let L = x + 14, T = y + 14;
  if (L + r.width > innerWidth - 8) L = x - r.width - 14; if (L < 8) L = 8;
  if (T + r.height > innerHeight - 8) T = y - r.height - 14; if (T < 8) T = 8;
  tipEl.style.left = L + 'px'; tipEl.style.top = T + 'px';
}
const hideTip = () => { tipEl.style.display = 'none'; };
document.addEventListener('pointermove', e => {
  if (e.target.closest && e.target.closest('.fig')) return;            // charts drive the tooltip themselves
  const el = e.target.closest && e.target.closest('[data-tip]');
  if (el && tips.has(el.dataset.tip)) showTip(tips.get(el.dataset.tip), e.clientX, e.clientY); else hideTip();
});
document.addEventListener('focusin', e => {
  const el = e.target.closest && e.target.closest('[data-tip]');
  if (el && tips.has(el.dataset.tip)) { const r = el.getBoundingClientRect(); showTip(tips.get(el.dataset.tip), r.left + Math.min(r.width / 2, 160), r.bottom - 8); }
});
document.addEventListener('focusout', hideTip);
addEventListener('scroll', hideTip, { passive: true });

/* ---------- state ---------- */
const KEY = 'lookthrough.v1', PRESETS = self.LT_PRESETS;
let eng, R, state;
const ui = { q: '', cap: 'all', sort: 'w', all: false, open: new Set(), secmode: 'sec', mx: 'o', pair: null };
const bshort = () => state.bench === eng.data.meta.nifty50 ? 'Nifty 50 index fund' : 'Nifty 500 index fund';
function load() {
  state = { positions: clone(PRESETS[0].positions), bench: eng.data.meta.benchmark, rf: 5.5, window: 3, preset: PRESETS[0].key };
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && Array.isArray(s.positions)) {
      const seen = new Set();
      const ok = s.positions.filter(p => p && eng.byId[p.id] && !seen.has(p.id) && seen.add(p.id) && p.amount > 0 && /^\d{4}-\d\d-\d\d$/.test(p.date))
        .map(p => ({ id: p.id, mode: p.mode === 'sip' ? 'sip' : 'lump', amount: +p.amount, date: p.date, on: p.on !== false })).slice(0, MAXF);
      if (ok.length) { state.positions = ok; state.preset = s.preset || ''; }
      if (eng.byId[s.bench]) state.bench = s.bench;
      if (s.rf >= 0 && s.rf <= 12) state.rf = +s.rf;
      if ([1, 3, 5].includes(s.window)) state.window = s.window;
    }
  } catch (e) { /* storage unavailable: start from the preset */ }
}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* not kept */ } };

/* ---------- boot ---------- */
async function getJSON(url, onBytes) {
  const res = await fetch(url); if (!res.ok) throw new Error(url + ' ' + res.status);
  if (!res.body || !res.body.getReader) return res.json();
  const rd = res.body.getReader(), chunks = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; chunks.push(value); n += value.length; onBytes(n); }
  const buf = new Uint8Array(n); let o = 0; for (const c of chunks) { buf.set(c, o); o += c.length; }
  return JSON.parse(new TextDecoder().decode(buf));
}
async function boot() {
  const got = [0, 0], lede = $('#lede');
  const prog = () => { lede.textContent = `Loading fund disclosures and NAV history… ${int((got[0] + got[1]) / 1024)} KB`; };
  const [data, nav] = await Promise.all([getJSON('data.json', n => { got[0] = n; prog(); }), getJSON('nav.json', n => { got[1] = n; prog(); })]);
  eng = self.LT.create(data, nav);
  $('#nfunds').textContent = eng.funds.length;
  load(); initControls(); renderBuilder(); renderMethod(); recalc(); initAI();
}

/* ---------- controls ---------- */
function fundOptions(cur, used) {
  const cats = [...new Set(eng.funds.map(f => f.cat))];
  return cats.map(c => `<optgroup label="${esc(c)}">` + eng.funds.filter(f => f.cat === c).map(f =>
    `<option value="${esc(f.id)}"${f.id === cur ? ' selected' : ''}${used.has(f.id) && f.id !== cur ? ' disabled' : ''}>${esc(f.name)}</option>`).join('') + '</optgroup>').join('');
}
function initControls() {
  const m = eng.data.meta;
  $('#preset').innerHTML = `<option value="">Your own selection</option>` + PRESETS.map(p => `<option value="${p.key}">${esc(p.name)}</option>`).join('');
  $('#preset').value = state.preset || '';
  $('#preset').onchange = e => { const p = PRESETS.find(x => x.key === e.target.value); if (!p) return; state.positions = clone(p.positions); state.preset = p.key; ui.pair = null; ui.open.clear(); renderBuilder(); recalc(); };
  $('#bench').innerHTML = `<option value="${esc(m.benchmark)}">Nifty 500 (Motilal Oswal index fund)</option><option value="${esc(m.nifty50)}">Nifty 50 (UTI index fund)</option>`;
  $('#bench').value = state.bench;
  $('#bench').onchange = e => { state.bench = e.target.value; recalc(); };
  $('#rf').value = state.rf;
  $('#rf').oninput = e => { const v = parseFloat(e.target.value); if (v >= 0 && v <= 12) { state.rf = v; later(); } };
  $('#win').innerHTML = [1, 3, 5].map(y => `<button data-v="${y}">${y} year${y > 1 ? 's' : ''}</button>`).join('');
  $('#win').onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled) return; state.window = +b.dataset.v; recalc(); };
  $('#capf').innerHTML = [['all', 'All'], ['Large', 'Large'], ['Mid', 'Mid'], ['Small', 'Small'], ['other', 'Other']].map(([v, l]) => `<button data-v="${v}" aria-pressed="${v === 'all'}">${l}</button>`).join('');
  $('#capf').onclick = e => { const b = e.target.closest('button'); if (!b) return; ui.cap = b.dataset.v; $$('#capf button').forEach(x => x.setAttribute('aria-pressed', x === b)); ui.all = false; renderStocks(); };
  $('#q').oninput = e => { ui.q = e.target.value.trim().toLowerCase(); ui.all = false; renderStocks(); };
  $('#sort').onchange = e => { ui.sort = e.target.value; renderStocks(); };
  $('#more').onclick = () => { ui.all = !ui.all; renderStocks(); };
  $('#secmode').onclick = e => { const b = e.target.closest('button'); if (!b) return; ui.secmode = b.dataset.v; $$('#secmode button').forEach(x => x.setAttribute('aria-pressed', x === b)); renderSectors(); };
  $('#mxmode').onclick = e => { const b = e.target.closest('button'); if (!b) return; ui.mx = b.dataset.v; $$('#mxmode button').forEach(x => x.setAttribute('aria-pressed', x === b)); renderHeat(); };
  $('#add').onchange = e => {
    const id = e.target.value; if (!id || state.positions.length >= MAXF) return;
    state.positions.push({ id, mode: 'lump', amount: 2500000, date: '2023-01-02', on: true }); state.preset = ''; $('#preset').value = '';
    renderBuilder(); recalc();
  };
  $('#stk').onclick = e => { const tr = e.target.closest('tr.main'); if (!tr) return; const k = tr.dataset.k; ui.open.has(k) ? ui.open.delete(k) : ui.open.add(k); renderStocks(); };
  $('#heat').onclick = e => { const b = e.target.closest('button'); if (!b) return; ui.pair = [b.dataset.a, b.dataset.b]; renderHeat(); renderPair(); };
  $('#pairs').onclick = e => { const b = e.target.closest('button[data-a]'); if (!b) return; ui.pair = [b.dataset.a, b.dataset.b]; renderHeat(); renderPair(); };
  const tb = $('#builder tbody');
  tb.addEventListener('change', onBuilder); tb.addEventListener('input', e => { if (e.target.matches('.amt')) onBuilder(e); });
  tb.addEventListener('click', e => { const b = e.target.closest('.rm'); if (!b) return; state.positions.splice(+b.closest('tr').dataset.i, 1); custom(); renderBuilder(); recalc(); });
}
let timer; const later = () => { clearTimeout(timer); timer = setTimeout(recalc, 180); };
const custom = () => { state.preset = ''; $('#preset').value = ''; ui.pair = null; };
function onBuilder(e) {
  const tr = e.target.closest('tr'); if (!tr) return; const p = state.positions[+tr.dataset.i], t = e.target;
  if (t.matches('.on')) { p.on = t.checked; tr.classList.toggle('off', !p.on); ui.pair = null; recalc(); }
  else if (t.matches('.fund')) { p.id = t.value; custom(); renderBuilder(); recalc(); }
  else if (t.matches('.mode')) { p.mode = t.value; custom(); recalc(); }
  else if (t.matches('.amt')) { const v = parseFloat(t.value); if (v > 0) { p.amount = v; state.preset = ''; $('#preset').value = ''; later(); } }
  else if (t.matches('.date')) { if (/^\d{4}-\d\d-\d\d$/.test(t.value) && t.value >= eng.dates[0] && t.value <= eng.dates[eng.LAST]) { p.date = t.value; state.preset = ''; $('#preset').value = ''; recalc(); } }
}
function renderBuilder() {
  const used = new Set(state.positions.map(p => p.id));
  $('#builder tbody').innerHTML = state.positions.map((p, i) => {
    const f = eng.byId[p.id];
    return `<tr data-i="${i}" class="${p.on ? '' : 'off'}">
<td><input type="checkbox" class="on" ${p.on ? 'checked' : ''} aria-label="Include ${esc(f.name)}"></td>
<td><select class="fund" aria-label="Fund">${fundOptions(p.id, used)}</select><small class="fmeta"></small></td>
<td><select class="mode" aria-label="How it was invested"><option value="lump"${p.mode === 'lump' ? ' selected' : ''}>One-time</option><option value="sip"${p.mode === 'sip' ? ' selected' : ''}>Monthly SIP</option></select></td>
<td><input class="amt" type="number" min="1000" step="1000" inputmode="numeric" value="${p.amount}" aria-label="Amount in rupees"></td>
<td><input class="date" type="date" min="${eng.dates[0]}" max="${eng.dates[eng.LAST]}" value="${p.date}" aria-label="Start date"></td>
<td class="num c-inv" data-l="Put in"></td><td class="num c-val" data-l="Worth now"></td><td class="num c-w" data-l="Share"></td>
<td><button class="rm" aria-label="Remove ${esc(f.name)}" title="Remove">×</button></td></tr>`;
  }).join('');
  const full = state.positions.length >= MAXF;
  $('#add').innerHTML = `<option value="">${full ? 'Ten funds selected' : 'Choose a fund to add…'}</option>` + fundOptions('', used);
  $('#add').disabled = full; $('#add').value = '';
  $('#add-l').textContent = full ? 'Remove a fund to add another' : `Add a fund (${state.positions.length} of ${MAXF})`;
}
function updateBuilder() {
  const by = {}; if (R && !R.empty) R.pos.forEach(p => { by[p.id] = p; });
  $$('#builder tbody tr').forEach(tr => {
    const p = state.positions[+tr.dataset.i], f = eng.byId[p.id], r = by[p.id];
    $('.fmeta', tr).textContent = `${f.cat} · costs ${f.er.toFixed(2)}% a year · holdings at ${dmy(f.pdate)}` + (r && r.clamped ? ` · bought from launch, ${dmy(r.firstDate)}` : '');
    $('.c-inv', tr).textContent = r ? inr(r.invested) + (r.mode === 'sip' ? ` (${r.n} months)` : '') : '–';
    $('.c-val', tr).textContent = r ? inr(r.value) : '–';
    $('.c-w', tr).textContent = r ? pr(r.w) : '–';
  });
}

/* ---------- recalculation ---------- */
function recalc() {
  clearTimeout(timer);
  R = eng.analyze(state.positions, { bench: state.bench, rf: state.rf / 100, window: state.window });
  save(); tips.clear(); updateBuilder();
  const b = bshort(), B = eng.byId[state.bench];
  ['#key-b1', '#key-b2', '#key-b3', '#key-b4', '#key-b5', '#capb-l'].forEach(s => { $(s).textContent = s === '#key-b1' ? `Weight in the ${b}` : b[0].toUpperCase() + b.slice(1); });
  const held = [...new Set(state.positions.filter(p => p.on).map(p => eng.byId[p.id].pdate))].sort().map(dmy).join(' and ');
  $('#asof').textContent = `NAVs to ${dmy(eng.dates[eng.LAST])} · fund portfolios as disclosed for ${held || '–'}`;
  $('#foot').textContent = `Fund portfolios as published by each AMC for ${held || 'the latest month'}. NAVs from AMFI to ${dmy(eng.dates[eng.LAST])}. Benchmark: ${B.name} (direct plan). A study tool built for a hiring brief, not investment advice.`;
  if (R.empty) return renderEmpty();
  renderHero(); renderConc(); renderStocks(); renderSectors(); renderCaps(); renderHeat(); renderPair(); renderReturns(); renderRisk(); renderRoles(); aiStale();
}
function renderEmpty() {
  $('#finding').textContent = 'Add a fund to begin'; $('#lede').textContent = 'Tick at least one fund in the portfolio table below, with an amount and a start date.';
  ['#kpis', '#topbars', '#conc', '#stk tbody', '#secbars', '#capbar', '#capbarb', '#captbl tbody', '#heat', '#pair', '#retstats', '#rettbl', '#risktbl', '#roletbl', '#ideas'].forEach(s => { $(s).innerHTML = ''; });
  $$('.fig svg').forEach(s => { s.innerHTML = ''; });
}
const kpi = (l, v, s) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="s">${s}</div></div>`;
const stockTip = s => `<b>${esc(s.n)}</b><div class="th">${esc(s.sec)} · ${esc(s.cap)} cap · ${pc(s.w, 2)} of portfolio · ${inr(s.val)}</div>` +
  s.by.filter(x => x.fw > 0).slice(0, 10).map(x => trow(esc(sn(eng.byId[x.id])) + ` <span class="th">(${pc(x.fw, 1)} of fund)</span>`, pc(x.c, 2))).join('') +
  trow(`<span class="th">${esc(bshort())}</span>`, pc(s.bw, 2));

function renderHero() {
  const n = R.pos.length, c = R.conc, top = R.stocks[0], tp = R.pairs[0];
  $('#finding').textContent = n > 1
    ? `${WORDS[n] || n} funds, ${int(R.lineItems)} holdings on paper. Underneath, ${int(c.unique)} stocks, and ten of them carry ${c.top10.toFixed(0)}% of the money.`
    : `One fund, ${int(c.unique)} stocks, and ten of them carry ${c.top10.toFixed(0)}% of the money.`;
  $('#lede').textContent = `The largest position is ${top.n} at ${pc(top.w)} of the portfolio (${inr(top.val)}), reached through ${top.nf} of the ${n} fund${n > 1 ? 's' : ''}.` +
    (tp ? ` Any two funds hold ${R.avgOverlap.toFixed(0)}% of their portfolios in common on average; the closest pair, ${sn(R.pos[tp.a].f)} and ${sn(R.pos[tp.b].f)}, shares ${tp.o.toFixed(0)}%.` : '');
  const ex = R.xirr != null && R.bXirr != null ? (R.xirr - R.bXirr) * 100 : null;
  $('#kpis').innerHTML =
    kpi('Worth today', inr(R.V), `${inr(R.I)} put in`) +
    kpi('Return a year (XIRR)', pr(R.xirr), `${pr(R.bXirr)} for the same cash in the ${esc(bshort())}`) +
    kpi('Stocks really owned', int(c.unique), `from ${int(R.lineItems)} line items`) +
    kpi('Top 10 stocks', pc(c.top10), `largest: ${esc(top.n)}, ${pc(top.w)}`) +
    kpi('Average overlap', tp ? pc(R.avgOverlap, 0) : '–', tp ? `closest pair ${pc(tp.o, 0)}` : 'needs two funds') +
    kpi('Fund costs a year', inr(R.cost), `${pc(R.er, 2)} blended expense ratio`);
  const list = R.stocks.slice(0, 12), mx = Math.max(...list.map(s => Math.max(s.w, s.bw))) * 1.04;
  $('#topbars').innerHTML = list.map(s => `<div class="br"${tip(stockTip(s))}><span class="n"><span>${esc(s.n)}</span><small>${s.nf} fund${s.nf > 1 ? 's' : ''}</small></span>
<span class="t"><i style="width:${(s.w / mx * 100).toFixed(2)}%"></i>${s.bw > 0 ? `<b style="left:calc(${(s.bw / mx * 100).toFixed(2)}% - 1px)"></b>` : ''}</span><span class="num">${pc(s.w, 2)}</span></div>`).join('');
}

function renderConc() {
  const c = R.conc;
  $('#conc').innerHTML =
    kpi('Stocks you own', int(c.unique), `${int(R.lineItems)} line items across funds`) +
    kpi('Top 10 stocks', pc(c.top10), `top 5: ${pc(c.top5)} · top 25: ${pc(c.top25)}`) +
    kpi('Effective stocks', c.effN.toFixed(0), 'equal-weight stocks that would be as concentrated') +
    kpi('Behind 80% of equity', int(c.n80) + ' stocks', `the other ${int(c.unique - c.n80)} share the rest`) +
    kpi('Under 0.1% each', int(c.tailN) + ' stocks', `together ${pc(c.tailW)} of the portfolio`) +
    kpi('Active share', pr(R.act, 0), `against the ${esc(bshort())}; 0% is the index`);
}

/* ---------- stock table ---------- */
function shownStocks() {
  let rows = R.stocks.filter(s => s.w > 1e-6);
  rows.forEach((s, i) => { s.rk = i + 1; });
  if (ui.cap !== 'all') rows = rows.filter(s => ui.cap === 'other' ? (s.cap === 'Foreign' || s.cap === 'Unclassified') : s.cap === ui.cap);
  if (ui.q) rows = rows.filter(s => (s.n + ' ' + (s.sym || '') + ' ' + s.sec + ' ' + s.ind).toLowerCase().includes(ui.q));
  if (ui.sort === 'aw') rows = rows.slice().sort((a, b) => b.aw - a.aw);
  else if (ui.sort === 'uw') rows = rows.slice().sort((a, b) => a.aw - b.aw);
  else if (ui.sort === 'nf') rows = rows.slice().sort((a, b) => b.nf - a.nf || b.w - a.w);
  return rows;
}
function renderStocks() {
  if (!R || R.empty) return;
  const rows = shownStocks(), show = ui.all ? rows : rows.slice(0, 15), mx = R.stocks[0].w, n = R.pos.length;
  $('#stk tbody').innerHTML = show.map(s => {
    const open = ui.open.has(s.key);
    return `<tr class="main" data-k="${esc(s.key)}"><td class="num">${s.rk}</td>
<td><button class="exp" aria-expanded="${open}">${esc(s.n)}</button><small>${esc(s.sec)}${s.ind && s.ind !== s.sec ? ' · ' + esc(s.ind) : ''}</small></td>
<td><span class="chip">${esc(s.cap)}</span></td><td class="num">${s.nf} of ${n}</td>
<td class="num"><span class="tw"><i style="width:${Math.max(0, s.w / mx * 100).toFixed(1)}%"></i></span>${pc(s.w, 2)}</td>
<td class="num">${inr(s.val)}</td><td class="num">${pc(s.bw, 2)}</td><td class="num ${sgc(s.aw)}">${sg(s.aw, 2)}</td></tr>` + (open ? `<tr class="det"><td colspan="8"><div class="det-grid">
<span class="h">Fund</span><span class="h num">Weight in the fund</span><span class="h num">Fund's share of portfolio</span><span class="h num">Adds to portfolio</span>` +
      s.by.map(x => `<span>${esc(eng.byId[x.id].name)}</span><span class="num">${pc(x.fw, 2)}</span><span class="num">${pr(x.c / x.fw)}</span><span class="num">${pc(x.c, 2)}</span>`).join('') + `</div></td></tr>` : '');
  }).join('') || `<tr><td colspan="8" class="cap">No stock matches that search.</td></tr>`;
  $('#stk-note').textContent = `Showing ${int(show.length)} of ${int(rows.length)} stocks. Select a row to see which funds it comes through.`;
  $('#more').hidden = rows.length <= 15; $('#more').textContent = ui.all ? 'Show the top 15' : `Show all ${int(rows.length)}`;
  const miss = R.missing.slice(0, 6);
  $('#missing').textContent = miss.length ? `Largest ${bshort()} names not held through any fund: ` + miss.map(m => `${m.n} (${pc(m.bw, 2)})`).join(', ') + '.' : '';
}
function csvText() {
  const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const head = ['Stock', 'ISIN', 'NSE symbol', 'Sector', 'Industry', 'Size', 'Funds holding', 'Weight %', 'Value INR', 'Benchmark %', 'Difference pp'];
  return [head.map(q).join(',')].concat(R.stocks.filter(s => s.w > 1e-6).map(s =>
    [q(s.n), q(eng.data.stocks[s.key].isin), q(s.sym), q(s.sec), q(s.ind), q(s.cap), s.nf, s.w.toFixed(4), Math.round(s.val), s.bw.toFixed(4), s.aw.toFixed(4)].join(','))).join('\n');
}

/* ---------- sectors and size ---------- */
function renderSectors() {
  if (!R || R.empty) return;
  const ind = ui.secmode === 'ind', list = (ind ? R.industries.slice(0, 15) : R.sectors).filter(s => s.w > 0.005 || s.bw > 0.005);
  $('#sec-title').textContent = ind ? 'Fifteen largest industries' : 'Sector weights';
  const mx = Math.max(...list.map(s => Math.max(s.w, s.bw))) * 1.04;
  $('#secbars').innerHTML = list.map(s => `<div class="br wide"${tip(`<b>${esc(s.k)}</b>` + trow('Your portfolio', pc(s.w, 2)) + trow(esc(bshort()), pc(s.bw, 2)) + trow('Difference', sg(s.w - s.bw, 2, ' pp')))}>
<span class="n"><span>${esc(s.k)}</span></span><span class="t"><i style="width:${(s.w / mx * 100).toFixed(2)}%"></i><b style="left:calc(${(s.bw / mx * 100).toFixed(2)}% - 1px)"></b></span>
<span class="num">${pc(s.w)}</span><span class="num ${sgc(s.w - s.bw)}">${sg(s.w - s.bw, 1)}</span></div>`).join('');
  const all = R.stocks.map(s => ({ n: s.n, aw: s.aw })).concat(R.missing.map(m => ({ n: m.n + ' (not held)', aw: -m.bw }))).sort((a, b) => b.aw - a.aw);
  const col = (t, l) => `<div><h4>${t}</h4>` + l.map(x => `<div><span>${esc(x.n)}</span><span class="num ${sgc(x.aw)}">${sg(x.aw, 2)}</span></div>`).join('') + '</div>';
  $('#tilts').innerHTML = col('Most above the benchmark, pp', all.slice(0, 5)) + col('Most below the benchmark, pp', all.slice(-5).reverse());
}
function renderCaps() {
  const cap = k => R.caps.find(c => c.k === k) || { w: 0, bw: 0 }, bk = k => R.buckets.find(b => b.k === k) || { w: 0, bw: 0 };
  const sumB = ks => ks.reduce((a, k) => ({ w: a.w + bk(k).w, bw: a.bw + bk(k).bw }), { w: 0, bw: 0 });
  const rows = [
    ['c-r1', 'Large cap (top 100)', cap('Large')], ['c-r2', 'Mid cap (101 to 250)', cap('Mid')], ['c-r3', 'Small cap (251 on)', cap('Small')],
    ['c-n1', 'Foreign stocks', cap('Foreign')], ['c-n1', 'Unlisted or newly listed', cap('Unclassified')],
    ['c-n2', 'REITs and InvITs', bk('reit')], ['c-n2', 'Bonds and money market', sumB(['gsec', 'corp', 'mm'])], ['c-n2', 'Cash and other', sumB(['cash', 'mf', 'deriv'])],
  ];
  const segs = key => [['c-r1', 'Large cap', rows[0][2][key]], ['c-r2', 'Mid cap', rows[1][2][key]], ['c-r3', 'Small cap', rows[2][2][key]],
    ['c-n1', 'Foreign and unclassified stocks', rows[3][2][key] + rows[4][2][key]], ['c-n2', 'Outside equity', rows[5][2][key] + rows[6][2][key] + rows[7][2][key]]];
  const bar = key => segs(key).filter(s => s[2] > 0.05).map(s => `<span class="${s[0]}" style="flex:${s[2].toFixed(2)} 1 0"${tip(`<b>${s[1]}</b>` + trow(key === 'w' ? 'Your portfolio' : esc(bshort()), pc(s[2])))}>${s[2] >= 8 ? s[2].toFixed(0) + '%' : ''}</span>`).join('');
  $('#capbar').innerHTML = bar('w'); $('#capbarb').innerHTML = bar('bw');
  $('#captbl tbody').innerHTML = rows.filter(r => Math.abs(r[2].w) > 0.005 || Math.abs(r[2].bw) > 0.005).map(r =>
    `<tr><td><i class="sw ${r[0]}"></i>${r[1]}</td><td class="num">${pc(r[2].w)}</td><td class="num">${pc(r[2].bw)}</td><td class="num ${sgc(r[2].w - r[2].bw)}">${sg(r[2].w - r[2].bw, 1)}</td></tr>`).join('');
}

/* ---------- overlap ---------- */
function pairIdx() {
  const ids = R.pos.map(p => p.id);
  if (ui.pair) { const a = ids.indexOf(ui.pair[0]), b = ids.indexOf(ui.pair[1]); if (a >= 0 && b >= 0 && a !== b) return [a, b]; }
  return R.pairs.length ? [R.pairs[0].a, R.pairs[0].b] : null;
}
function renderHeat() {
  if (!R || R.empty) return;
  const n = R.pos.length, corr = ui.mx === 'c', M = corr ? R.C : R.M, sel = pairIdx();
  if (n < 2) { $('#heat').innerHTML = '<tr><td class="cap">Add a second fund to compare holdings.</td></tr>'; $('#heat-note').textContent = ''; return; }
  let h = '<tr><th></th>' + R.pos.map((p, i) => `<th class="ch" title="${esc(p.f.name)}" scope="col">${i + 1}</th>`).join('') + '</tr>';
  R.pos.forEach((p, a) => {
    h += `<tr><th class="rh" scope="row" title="${esc(p.f.name)}"><span class="idx">${a + 1}</span><span class="nm">${esc(ab(p.f))}</span></th>`;
    R.pos.forEach((q, b) => {
      if (a === b) { h += '<td class="dg">·</td>'; return; }
      const v = M[a][b], heat = Math.max(0, Math.min(100, corr ? (v - 0.5) / 0.5 * 100 : v / 80 * 100));
      const on = sel && ((sel[0] === a && sel[1] === b) || (sel[0] === b && sel[1] === a));
      h += `<td><button style="--h:${heat.toFixed(0)}" class="${heat > 52 ? 'hi' : ''}" data-a="${esc(p.id)}" data-b="${esc(q.id)}" aria-pressed="${!!on}" aria-label="${esc(sn(p.f))} and ${esc(sn(q.f))}: ${corr ? 'correlation ' + v.toFixed(2) : v.toFixed(0) + '% overlap'}">${corr ? v.toFixed(2) : v.toFixed(0)}</button></td>`;
    });
    h += '</tr>';
  });
  $('#heat').innerHTML = h;
  $('#heat-key').innerHTML = R.pos.map((p, i) => `<li>${esc(ab(p.f))}</li>`).join('');
  $('#sc-lo').textContent = corr ? '0.50 or less' : '0%'; $('#sc-hi').textContent = corr ? '1.00' : '80% or more';
  $('#pairs').innerHTML = R.pairs.slice(0, 5).map(p => `<button data-a="${esc(R.pos[p.a].id)}" data-b="${esc(R.pos[p.b].id)}">${esc(ab(R.pos[p.a].f))} × ${esc(ab(R.pos[p.b].f))} · ${pc(p.o, 0)}</button>`).join('');
  $('#heat-note').textContent = corr ? `Correlation of weekly returns since ${dmy(R.risk.from)}.` : `Average of all pairs ${pc(R.avgOverlap, 0)}; weighted by fund size ${pc(R.wAvgOverlap, 0)}. Each figure is the % the two funds hold in common.`;
}
function renderPair() {
  if (!R || R.empty) return;
  const sel = pairIdx(), el = $('#pair');
  if (!sel) { el.innerHTML = '<p class="cap">Overlap needs at least two funds.</p>'; return; }
  const [a, b] = sel, A = R.pos[a].f, B = R.pos[b].f, list = eng.common(A.id, B.id), o = R.M[a][b];
  el.innerHTML = `<h3>${esc(sn(A))} and ${esc(sn(B))}</h3>
<p class="cap" style="margin:4px 0 10px">${pc(o, 0)} of each portfolio is the same, through ${list.length} shared stocks. Their weekly returns have a correlation of ${f2(R.C[a][b])}.</p>
<div class="scroll"><table class="t-wrap"><thead><tr><th>Shared stock</th><th class="num">${esc(ab(A))}</th><th class="num">${esc(ab(B))}</th><th class="num">In common</th></tr></thead><tbody>` +
    list.slice(0, 10).map(s => `<tr><td>${esc(s.n)}</td><td class="num">${pc(s.a, 2)}</td><td class="num">${pc(s.b, 2)}</td><td class="num">${pc(s.m, 2)}</td></tr>`).join('') +
    (list.length > 10 ? `<tr class="ctx"><td>${list.length - 10} more shared stocks</td><td></td><td></td><td class="num">${pc(list.slice(10).reduce((x, s) => x + s.m, 0), 2)}</td></tr>` : '') +
    `</tbody></table></div>`;
}

/* ---------- returns ---------- */
function renderReturns() {
  const b = bshort(), ex = R.xirr != null && R.bXirr != null ? (R.xirr - R.bXirr) * 100 : null;
  $('#retstats').innerHTML =
    kpi('Money put in', inr(R.I), `first investment ${dmy(eng.dates[R.ser.i0])}`) +
    kpi('Worth now', inr(R.V), `gain ${inr(R.gain)} (${sg(R.absRet * 100, 0, '%')})`) +
    kpi('Your return a year (XIRR)', pr(R.xirr), 'on the actual cash flows and dates') +
    kpi(`Same cash in the ${esc(b)}`, pr(R.bXirr), `worth ${inr(R.BV)}; you are ${ex == null ? '–' : sg(ex, 1, ' pp a year')} ${ex >= 0 ? 'ahead' : 'behind'}`);
  const cell = (x, bx) => `<td class="num">${pr(x)}</td>`;
  $('#rettbl').innerHTML = `<thead><tr><th>Fund</th><th>Since</th><th class="num">Put in</th><th class="num">Worth now</th><th class="num">XIRR</th><th class="num">Same cash in benchmark</th><th class="num">1 year</th><th class="num">3 years a year</th><th class="num">5 years a year</th></tr></thead><tbody>` +
    R.pos.map(p => `<tr><td>${esc(p.f.name)}<small>${esc(p.f.cat)}</small></td><td>${p.mode === 'sip' ? 'Monthly from ' : ''}${dmy(p.firstDate)}</td><td class="num">${inr(p.invested)}</td><td class="num">${inr(p.value)}</td>
<td class="num"><b>${pr(p.xirr)}</b></td><td class="num">${pr(p.bXirr)}</td>${cell(p.r1)}${cell(p.r3)}${cell(p.r5)}</tr>`).join('') +
    `<tr class="tot"><td>Portfolio</td><td>${dmy(eng.dates[R.ser.i0])}</td><td class="num">${inr(R.I)}</td><td class="num">${inr(R.V)}</td><td class="num">${pr(R.xirr)}</td><td class="num">${pr(R.bXirr)}</td><td class="num">–</td><td class="num">–</td><td class="num">–</td></tr>
<tr class="ctx"><td>${esc(R.bench.name)}<small>Benchmark, point-to-point returns</small></td><td></td><td></td><td></td><td></td><td></td>${cell(R.bench.r1)}${cell(R.bench.r3)}${cell(R.bench.r5)}</tr></tbody>`;
  lineChart($('#fig-growth'), {
    x: R.ser.t.map(i => eng.T[i]), fy: v => v === 0 ? '0' : inr(v).replace(/\.0+(?= )/, ''), ft: inr, zero: true, endW: 168,
    series: [{ name: 'Money put in', cls: 'inv', y: R.ser.inv, step: true, area: true, end: false }, { name: b[0].toUpperCase() + b.slice(1), cls: 'bench', y: R.ser.b }, { name: 'Your portfolio', cls: 'port', y: R.ser.v }],
  });
}

/* ---------- risk ---------- */
function renderRisk() {
  const k = R.risk, b = bshort();
  $$('#win button').forEach(x => { const w = R.windows.find(v => v.y === +x.dataset.v); x.disabled = !w.ok; x.setAttribute('aria-pressed', +x.dataset.v === state.window); });
  const row = (name, r, cls, sub) => `<tr class="${cls}"><td>${esc(name)}${sub ? `<small>${esc(sub)}</small>` : ''}</td><td class="num">${pr(r.cagr)}</td><td class="num">${pr(r.vol)}</td><td class="num">${pr(r.maxDD)}</td>
<td class="num">${f2(r.sharpe)}</td><td class="num">${f2(r.sortino)}</td><td class="num">${f2(r.beta)}</td><td class="num ${cls === 'ctx' ? '' : sgc(r.alpha)}">${cls === 'ctx' ? '–' : sg(r.alpha * 100, 1)}</td>
<td class="num">${cls === 'ctx' ? '–' : pr(r.te)}</td><td class="num">${r.upCap == null ? '–' : (r.upCap * 100).toFixed(0)}</td><td class="num">${r.downCap == null ? '–' : (r.downCap * 100).toFixed(0)}</td></tr>`;
  $('#risktbl').innerHTML = `<thead><tr><th>Fund</th><th class="num">Return a year</th><th class="num">Volatility</th><th class="num">Worst fall</th><th class="num">Sharpe</th><th class="num">Sortino</th><th class="num">Beta</th><th class="num">Alpha, pp</th><th class="num">Tracking error</th><th class="num">Up capture</th><th class="num">Down capture</th></tr></thead><tbody>` +
    row('Portfolio, today\'s mix', k.port, 'tot') + row(R.bench.name, k.bench, 'ctx', 'Benchmark') + R.pos.map(p => row(p.f.name, p.risk, '', pr(p.w, 0) + ' of portfolio')).join('') + '</tbody>';
  $('#risk-note').textContent = `${k.short ? 'Window shortened: ' : ''}${dmy(k.from)} to ${dmy(eng.dates[eng.LAST])} (${k.years.toFixed(1)} years, ${k.port.weeks} weekly returns). Worst fall for the portfolio ran from ${dmy(k.port.ddPeak)} to ${dmy(k.port.ddTrough)}. Capture is the fund's average return in the benchmark's rising or falling weeks, as a percentage of the benchmark's.`;
  const pts = R.pos.map(p => ({ x: p.risk.vol, y: p.risk.cagr, name: ab(p.f), kind: 'fund', sub: pr(p.w, 0) + ' of portfolio' }));
  const hiY = pts.reduce((a, p) => p.y > a.y ? p : a, pts[0]), hiX = pts.reduce((a, p) => p.x > a.x ? p : a, pts[0]);
  hiY.label = true; hiX.label = true;
  pts.push({ x: k.bench.vol, y: k.bench.cagr, name: b[0].toUpperCase() + b.slice(1), kind: 'bench', label: true }, { x: k.port.vol, y: k.port.cagr, name: 'Your portfolio', kind: 'port', label: true });
  scatter($('#fig-scatter'), pts);
  lineChart($('#fig-dd'), {
    x: eng.T.slice(k.i0), fy: v => (v * 100).toFixed(0).replace('-', '−') + '%', ft: v => pr(v), zero: true, endW: 10, noEnd: true,
    series: [{ name: b[0].toUpperCase() + b.slice(1), cls: 'bench', y: k.bddPath }, { name: 'Your portfolio', cls: 'port', y: k.ddPath, area: true }],
  });
}

/* ---------- what each fund adds ---------- */
function ideas() {
  const out = [], c = R.conc, n = R.pos.length, b = bshort(), k = R.risk;
  const withAdds = R.pos.filter(p => p.adds);
  if (withAdds.length) {
    const red = withAdds.reduce((a, p) => p.adds.owned > a.adds.owned ? p : a), dis = withAdds.reduce((a, p) => p.adds.uniq > a.adds.uniq ? p : a);
    out.push(`<b>${esc(red.f.name)} repeats the most.</b> ${pc(red.adds.owned, 0)} of it is already held through the other ${n - 1} fund${n > 2 ? 's' : ''}, and only ${pc(red.adds.uniq, 0)} sits in stocks nobody else owns. Without it the effective number of stocks moves from ${c.effN.toFixed(0)} to ${(c.effN + red.adds.dEffN).toFixed(0)} and the blended cost ${red.adds.dEr > 0 ? 'rises' : 'falls'} by ${Math.abs(red.adds.dEr * 100).toFixed(0)} basis points.`);
    if (dis !== red) out.push(`<b>${esc(dis.f.name)} is the most distinct.</b> ${pc(dis.adds.uniq, 0)} of it (${dis.adds.uniqN} stocks) is held by no other fund here, so it does the most to spread the portfolio for its ${pr(dis.w, 0)} share.`);
  }
  const tp = R.pairs[0];
  if (tp && tp.o >= 40) out.push(`<b>${esc(sn(R.pos[tp.a].f))} and ${esc(sn(R.pos[tp.b].f))} are close to one fund.</b> They share ${pc(tp.o, 0)} of their portfolios through ${tp.n} common stocks${R.pairs.filter(p => p.o >= 40).length > 1 ? `; ${R.pairs.filter(p => p.o >= 40).length} pairs in all overlap by 40% or more` : ''}.`);
  out.push(`<b>Active share against the ${esc(b)} is ${pr(R.act, 0)}.</b> The other ${pr(1 - R.act, 0)} of the equity book is the index. The funds cost ${pc(R.er, 2)} a year (${inr(R.cost)}); the index fund costs ${pc(R.bEr, 2)} (${inr(R.bCost)}). The difference of ${inr(R.cost - R.bCost)} a year is the price of the part that differs.`);
  out.push(`<b>${int(c.tailN)} of the ${int(c.unique)} stocks are under 0.1% each.</b> Together they are ${pc(c.tailW)} of the money. ${int(c.n80)} stocks make up 80% of the equity; the long tail adds line items more than it adds diversification.`);
  out.push(`<b>Over ${k.years.toFixed(1)} years, today's mix returned ${pr(k.port.cagr)} a year with ${pr(k.port.vol)} volatility,</b> against ${pr(k.bench.cagr)} and ${pr(k.bench.vol)} for the ${esc(b)}. Its worst fall was ${pr(k.port.maxDD)} against ${pr(k.bench.maxDD)}, with a beta of ${f2(k.port.beta)}.`);
  return out;
}
function renderRoles() {
  const c = R.conc;
  $('#roletbl').innerHTML = `<thead><tr><th>Fund</th><th class="num">Share of portfolio</th><th class="num">Already owned via the others</th><th class="num">In stocks no other fund holds</th><th class="num">Cost a year</th><th class="num">Effective stocks without it</th><th class="num">Top 10 share without it</th><th class="num">Blended cost without it</th></tr></thead><tbody>` +
    R.pos.map(p => { const a = p.adds; return `<tr><td>${esc(p.f.name)}<small>${esc(p.f.cat)}</small></td><td class="num">${pr(p.w)}</td>` + (a ?
      `<td class="num"><span class="tw" style="width:48px;display:inline-block;height:8px;background:var(--champ);border-radius:2px;margin-right:8px;vertical-align:middle;overflow:hidden"><i style="display:block;height:100%;width:${Math.min(100, a.owned).toFixed(0)}%;background:var(--gold)"></i></span>${pc(a.owned, 0)}</td>
<td class="num">${pc(a.uniq, 0)} <small style="display:inline">(${a.uniqN})</small></td><td class="num">${pc(p.f.er, 2)}</td>
<td class="num">${(c.effN + a.dEffN).toFixed(0)} <small style="display:inline">${sg(a.dEffN, 0)}</small></td>
<td class="num">${pc(c.top10 + a.dTop10)} <small style="display:inline">${sg(a.dTop10, 1)}</small></td><td class="num">${sg(a.dEr * 100, 0, ' bp')}</td>` :
      `<td class="num">–</td><td class="num">–</td><td class="num">${pc(p.f.er, 2)}</td><td class="num">–</td><td class="num">–</td><td class="num">–</td>`) + '</tr>'; }).join('') + '</tbody>';
  $('#ideas').innerHTML = ideas().map(t => `<li>${t}</li>`).join('');
}

/* ---------- charts ---------- */
function niceTicks(lo, hi, n) {
  const span = hi - lo || 1, raw = span / n, mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag;
  const step = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag, out = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return out;
}
function timeTicks(x0, x1, maxN) {
  const out = [], d0 = new Date(x0), yrs = (x1 - x0) / 31557600000;
  const stepM = yrs > maxN * 2 ? 24 : yrs > 2.2 ? 12 : yrs > 1.1 ? 6 : 3;
  for (let y = d0.getUTCFullYear(), m = 0; ; m += stepM) {
    const t = Date.UTC(y, m, 1); if (t > x1) break;
    if (t >= x0) { const d = new Date(t); out.push([t, stepM >= 12 ? String(d.getUTCFullYear()) : d.toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' }) + (d.getUTCMonth() === 0 || !out.length ? ' ' + String(d.getUTCFullYear()).slice(2) : '')]); }
  }
  return out;
}
const observers = new WeakMap();
function mount(host, draw) {
  host._draw = draw;
  if (!observers.has(host)) { const ro = new ResizeObserver(() => host._draw && host._draw()); ro.observe(host); observers.set(host, ro); }
  draw();
}
function lineChart(host, cfg) {
  const svg = $('svg', host);
  mount(host, () => {
    const W = host.clientWidth, H = host.clientHeight; if (!W || !H) return;
    const small = W < 520, ml = 2, mr = small || cfg.noEnd ? 12 : cfg.endW, mt = 16, mb = 26, x0 = cfg.x[0], x1 = cfg.x[cfg.x.length - 1];
    let lo = Infinity, hi = -Infinity;
    for (const s of cfg.series) for (const v of s.y) { if (v < lo) lo = v; if (v > hi) hi = v; }
    if (cfg.zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
    const ticks = niceTicks(lo, hi, small ? 3 : 4); lo = Math.min(lo, ticks[0]); hi = Math.max(hi, ticks[ticks.length - 1]);
    const X = t => ml + (t - x0) / (x1 - x0 || 1) * (W - ml - mr), Y = v => mt + (hi - v) / (hi - lo || 1) * (H - mt - mb);
    let g = '';
    for (const t of ticks) g += `<line class="grid" x1="${ml}" x2="${W - mr}" y1="${Y(t).toFixed(1)}" y2="${Y(t).toFixed(1)}"/><text x="${ml}" y="${(Y(t) - 5).toFixed(1)}">${esc(cfg.fy(t))}</text>`;
    for (const [t, l] of timeTicks(x0, x1, small ? 4 : 8)) { const px = X(t); if (px > 14 && px < W - mr - 14) g += `<text x="${px.toFixed(1)}" y="${H - 6}" text-anchor="middle">${esc(l)}</text>`; }
    const ends = [];
    for (const s of cfg.series) {
      let d = '';
      for (let i = 0; i < s.y.length; i++) { const px = X(cfg.x[i]).toFixed(1), py = Y(s.y[i]).toFixed(1); d += i ? (s.step ? `H${px}V${py}` : `L${px} ${py}`) : `M${px} ${py}`; }
      if (s.area) g += `<path class="a-${s.cls}" d="${d}V${Y(cfg.zero ? 0 : lo).toFixed(1)}H${X(x0).toFixed(1)}Z"/>`;
      g += `<path class="ln s-${s.cls}" d="${d}"/>`;
      if (s.end !== false && !small && !cfg.noEnd) ends.push({ s, y: Y(s.y[s.y.length - 1]) });
    }
    ends.sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 34) ends[i].y = ends[i - 1].y + 34;
    for (const e of ends) {
      const ly = Math.min(Math.max(e.y, mt + 6), H - mb - 18), py = Y(e.s.y[e.s.y.length - 1]);
      g += `<circle class="d-${e.s.cls} ring" cx="${(W - mr).toFixed(1)}" cy="${py.toFixed(1)}" r="5"/>` + (Math.abs(ly - py) > 6 ? `<line class="grid" x1="${W - mr + 6}" x2="${W - mr + 10}" y1="${py.toFixed(1)}" y2="${ly.toFixed(1)}"/>` : '') +
        `<text class="lab" x="${W - mr + 12}" y="${(ly + 1).toFixed(1)}">${esc(e.s.name)}</text><text x="${W - mr + 12}" y="${(ly + 17).toFixed(1)}">${esc(cfg.ft(e.s.y[e.s.y.length - 1]))}</text>`;
    }
    svg.innerHTML = g + '<g class="hov"></g>';
    host._geo = { X, Y, W, H, ml, mr, mt, mb };
  });
  host._cfg = cfg;
  if (host._bound) return; host._bound = true;
  const move = e => {
    const c = host._cfg, q = host._geo; if (!c || !q) return;
    const r = host.getBoundingClientRect(), px = e.clientX - r.left, t = c.x[0] + (px - q.ml) / (q.W - q.ml - q.mr) * (c.x[c.x.length - 1] - c.x[0]);
    let lo = 0, hi = c.x.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (c.x[m] < t) lo = m + 1; else hi = m; }
    const i = lo > 0 && Math.abs(c.x[lo - 1] - t) < Math.abs(c.x[lo] - t) ? lo - 1 : lo, cx = q.X(c.x[i]);
    $('.hov', host).innerHTML = `<line class="cross" x1="${cx}" x2="${cx}" y1="${q.mt}" y2="${q.H - q.mb}"/>` + c.series.map(s => `<circle class="d-${s.cls === 'inv' ? 'bench' : s.cls} ring" cx="${cx}" cy="${q.Y(s.y[i])}" r="${s.cls === 'inv' ? 3 : 4.5}"/>`).join('');
    showTip(`<b>${dmy(new Date(c.x[i]).toISOString().slice(0, 10))}</b>` + c.series.slice().reverse().map(s => trow(esc(s.name), esc(c.ft(s.y[i])))).join(''), e.clientX, e.clientY);
  };
  host.addEventListener('pointermove', move); host.addEventListener('pointerdown', move);
  host.addEventListener('pointerleave', () => { const h = $('.hov', host); if (h) h.innerHTML = ''; hideTip(); });
}
function scatter(host, pts) {
  const svg = $('svg', host);
  mount(host, () => {
    const W = host.clientWidth, H = host.clientHeight; if (!W || !H) return;
    const ml = 44, mr = 14, mt = 14, mb = 40;
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y), px = (Math.max(...xs) - Math.min(...xs) || 0.02) * 0.12, py = (Math.max(...ys) - Math.min(...ys) || 0.02) * 0.15;
    const xt = niceTicks(Math.min(...xs) - px, Math.max(...xs) + px, W < 520 ? 3 : 5), yt = niceTicks(Math.min(...ys) - py, Math.max(...ys) + py, 4);
    const xstep = xt[1] - xt[0], ystep = yt[1] - yt[0];
    const x0 = Math.min(xt[0], Math.min(...xs) - px), x1 = Math.max(xt[xt.length - 1], Math.max(...xs) + px), y0 = Math.min(yt[0], Math.min(...ys) - py), y1 = Math.max(yt[yt.length - 1], Math.max(...ys) + py);
    const X = v => ml + (v - x0) / (x1 - x0) * (W - ml - mr), Y = v => mt + (y1 - v) / (y1 - y0) * (H - mt - mb);
    const dp = s => s < 0.01 ? 1 : 0;
    let g = '';
    for (const t of yt) g += `<line class="grid" x1="${ml}" x2="${W - mr}" y1="${Y(t).toFixed(1)}" y2="${Y(t).toFixed(1)}"/><text x="${ml - 8}" y="${(Y(t) + 4).toFixed(1)}" text-anchor="end">${(t * 100).toFixed(dp(ystep))}%</text>`;
    for (const t of xt) g += `<text x="${X(t).toFixed(1)}" y="${H - mb + 18}" text-anchor="middle">${(t * 100).toFixed(dp(xstep))}%</text>`;
    g += `<text x="${W - mr}" y="${H - 4}" text-anchor="end">Volatility a year →</text><text x="2" y="${mt - 2}">↑ Return a year</text>`;
    const boxes = [], order = pts.slice().sort((a, b) => (a.kind === 'fund' ? 0 : 1) - (b.kind === 'fund' ? 0 : 1));
    for (const p of order) {
      const cx = X(p.x), cy = Y(p.y), r = p.kind === 'fund' ? 5 : 7;
      g += `<circle class="d-${p.kind === 'fund' ? 'port' : p.kind === 'port' ? 'ink' : 'bench'} ring" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r}"/>`;
    }
    const dots = order.map(p => ({ p, x0: X(p.x) - 9, x1: X(p.x) + 9, y0: Y(p.y) - 9, y1: Y(p.y) + 9 }));
    const hits = (b, self) => dots.some(d => d.p !== self && b.x0 < d.x1 && b.x1 > d.x0 && b.y0 < d.y1 && b.y1 > d.y0) || boxes.some(o => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0);
    for (const p of order.filter(p => p.label && (W >= 520 || p.kind !== 'fund')).reverse()) {       // portfolio and benchmark first, then the labelled funds
      const cx = X(p.x), cy = Y(p.y), w = p.name.length * 6.9 + 6, hh = 16;
      const cands = [{ x0: cx + 11, y0: cy - 8 }, { x0: cx - 11 - w, y0: cy - 8 }, { x0: cx - w / 2, y0: cy - 27 }, { x0: cx - w / 2, y0: cy + 11 }, { x0: cx + 9, y0: cy - 24 }, { x0: cx + 9, y0: cy + 8 }]
        .map(c => ({ x0: c.x0, y0: c.y0, x1: c.x0 + w, y1: c.y0 + hh })).filter(c => c.x0 >= ml && c.x1 <= W - 2 && c.y0 >= 0 && c.y1 <= H - mb + 4);
      const box = cands.find(c => !hits(c, p)) || cands[0]; if (!box) continue;
      boxes.push(box);
      g += `<text class="lab" x="${box.x0.toFixed(1)}" y="${(box.y0 + 12).toFixed(1)}">${esc(p.name)}</text>`;
    }
    for (const p of order) g += `<circle cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="14" fill="transparent"${tip(`<b>${esc(p.name)}</b>` + (p.sub ? `<div class="th">${esc(p.sub)}</div>` : '') + trow('Return a year', pr(p.y)) + trow('Volatility', pr(p.x)))}/>`;
    svg.innerHTML = g;
  });
  if (host._bound) return; host._bound = true;
  host.addEventListener('pointermove', e => { const el = e.target.closest('[data-tip]'); if (el && tips.has(el.dataset.tip)) showTip(tips.get(el.dataset.tip), e.clientX, e.clientY); else hideTip(); });
  host.addEventListener('pointerleave', hideTip);
}

/* ---------- method ---------- */
function renderMethod() {
  const m = eng.data.meta, nS = Object.keys(eng.data.stocks).length;
  $('#method-body').innerHTML = `
<div><h3>Where the data comes from</h3><ul>
<li><b>Holdings.</b> Each fund's complete monthly portfolio as published by its AMC, read from the fund's page on Groww: every line with its weight and sector. ${eng.funds.length} funds, ${int(nS)} different stocks.</li>
<li><b>NAVs.</b> AMFI's daily NAVs through <a href="https://www.mfapi.in/">mfapi.in</a>, ${dmy(eng.dates[0])} to ${dmy(m.nav_last)}.</li>
<li><b>Company size.</b> <a href="https://portal.amfiindia.com/spages/AverageMarketCapitalization30Jun2026.xlsx">AMFI's list</a> of average market capitalisation for the six months to 30 June 2026, which funds follow from 1 August 2026. Matched to holdings by ISIN.</li></ul></div>
<div><h3>Look-through</h3><p>A stock's weight is the sum, over funds, of the fund's share of today's portfolio value multiplied by the stock's weight inside that fund. Fund shares use current value, not the amount invested. Single-stock futures are netted into the stock they refer to; index futures, bonds, cash, REITs and units of other funds stay in their own buckets.</p></div>
<div><h3>Overlap and concentration</h3><p>Overlap of two funds is the smaller of the two weights in every stock they share, added up. The effective number of stocks is 1 ÷ the sum of squared equity weights. Active share is half the sum of absolute weight differences against the benchmark's own look-through, both rescaled to 100% equity.</p></div>
<div><h3>Returns</h3><p>XIRR is the annual rate that sets the present value of every purchase and today's value to zero, using actual day counts. A purchase takes the NAV of its date or the next business day; a SIP buys on the same day each month. The benchmark is a real index fund in its direct plan, so it carries costs and tracking error an index does not; the comparison is against what could actually have been bought.</p></div>
<div><h3>Risk</h3><p>Returns are taken every fifth trading day and annualised by the number of such periods a year in the data. Sharpe is mean annual return less the risk-free rate, over volatility; Sortino uses downside deviation. Beta and Jensen's alpha are against the benchmark; tracking error is the annualised deviation of return differences. The portfolio line holds today's fund weights constant through the window. The risk-free rate starts at 5.5%, about where 91-day treasury bills were auctioned in the first half of 2026; it can be changed above the risk table.</p></div>
<div><h3>Where AI is used</h3><ul>
<li><b>Building it.</b> The data pipeline and this page were written with Claude. A separate Python script recomputes the headline figures from the raw downloads, without the page's code, and has to match before anything is published.</li>
<li><b>Inside it.</b> The analyst is handed the computed figures and writes them up. In the chat it answers by calling this page's functions (stock look-up, pair overlap, remove a fund), so the numbers it quotes come from code, not from memory.</li></ul></div>
<div><h3>Limits worth knowing</h3><ul>
<li>Portfolios are month-end snapshots and AMCs publish on different days, so some funds show October and some November 2026. Funds trade in between.</li>
<li>Look-through uses today's holdings; past returns were earned on past portfolios.</li>
<li>Balanced-advantage and arbitrage funds are left out: their hedges are not disclosed at full value in this feed, so their net equity cannot be looked through honestly.</li>
<li>Unlisted shares and stocks listed after June 2026 have no AMFI class and show as unlisted or newly listed.</li>
<li>Sector and industry names follow the data provider's classification; telecom, for example, sits under Technology.</li>
<li>Exit loads, stamp duty and tax are ignored. Direct plans only.</li></ul></div>
<div><h3>How it is built</h3><p>A four-step Python pipeline rebuilds the data: download each fund's portfolio and NAV history, look up every stock's ISIN, classify and package the files, then run the independent check. The analytics are a single JavaScript file with no dependencies and run in the browser. What you enter stays in this browser; it is sent to Claude only if you use the AI analyst.</p></div>`;
}

/* ---------- AI analyst ---------- */
let sample = null, toolsOK = false, aiCtl = null, turns = [], downloads = null, aiWritten = false;
const r1 = x => x == null || !isFinite(x) ? null : Math.round(x * 10) / 10, r2 = x => x == null || !isFinite(x) ? null : Math.round(x * 100) / 100;
function facts() {
  const k = R.risk, rk = r => ({ return_pct_a_year: r1(r.cagr * 100), volatility_pct: r1(r.vol * 100), worst_fall_pct: r1(r.maxDD * 100), sharpe: r2(r.sharpe), sortino: r2(r.sortino), beta: r2(r.beta), alpha_pp: r1(r.alpha * 100), tracking_error_pct: r1(r.te * 100) });
  return {
    as_of: R.asOf, benchmark: R.bench.name, currency: 'INR',
    totals: { invested: Math.round(R.I), value_now: Math.round(R.V), xirr_pct: r1(R.xirr * 100), same_cash_in_benchmark_xirr_pct: r1(R.bXirr * 100), same_cash_in_benchmark_value: Math.round(R.BV),
      blended_expense_ratio_pct: r2(R.er), fund_costs_per_year: Math.round(R.cost), index_fund_expense_ratio_pct: r2(R.bEr), active_share_vs_benchmark_pct: r1(R.act * 100) },
    concentration: { unique_stocks: R.conc.unique, line_items_across_funds: R.lineItems, top10_pct: r1(R.conc.top10), top25_pct: r1(R.conc.top25), effective_number_of_stocks: Math.round(R.conc.effN), stocks_behind_80pct_of_equity: R.conc.n80, stocks_under_0_1pct: R.conc.tailN, their_total_pct: r1(R.conc.tailW) },
    funds: R.pos.map(p => ({ fund: p.f.name, category: p.f.cat, share_of_portfolio_pct: r1(p.w * 100), invested: Math.round(p.invested), value_now: Math.round(p.value), how: p.mode === 'sip' ? 'monthly SIP' : 'one-time', since: p.firstDate,
      xirr_pct: r1(p.xirr * 100), same_cash_in_benchmark_xirr_pct: r1(p.bXirr * 100), expense_ratio_pct: r2(p.f.er), holdings_date: p.f.pdate,
      already_owned_via_other_funds_pct: p.adds ? r1(p.adds.owned) : null, in_stocks_no_other_fund_holds_pct: p.adds ? r1(p.adds.uniq) : null, risk: rk(p.risk) })),
    top_holdings: R.stocks.slice(0, 15).map(s => ({ stock: s.n, sector: s.sec, size: s.cap, weight_pct: r2(s.w), funds_holding: s.nf, benchmark_weight_pct: r2(s.bw) })),
    sectors: R.sectors.map(s => ({ sector: s.k, weight_pct: r1(s.w), benchmark_pct: r1(s.bw) })),
    size_split: R.caps.map(s => ({ bucket: s.k, weight_pct: r1(s.w), benchmark_pct: r1(s.bw) })).concat({ bucket: 'Outside equity (bonds, cash, REITs)', weight_pct: r1(R.nonEq), benchmark_pct: null }),
    overlap: { average_pair_pct: r1(R.avgOverlap), closest_pairs: R.pairs.slice(0, 5).map(p => ({ a: R.pos[p.a].f.name, b: R.pos[p.b].f.name, overlap_pct: r1(p.o), shared_stocks: p.n })) },
    risk_window: { from: k.from, years: r1(k.years), risk_free_rate_pct: state.rf, portfolio_todays_mix: rk(k.port), benchmark: rk(k.bench) },
  };
}
const RULES = 'You are the analyst inside a mutual fund look-through tool used by a family office in India. Every figure in FACTS was computed by the tool from fund disclosures and NAV history. Use only those figures and what the tools return; never invent or estimate a number, and say so plainly when the data cannot answer. Describe what the portfolio holds and how the funds relate; do not tell the reader to buy or sell a particular security. Amounts are in Indian rupees: write them in lakh (L) and crore (Cr). Plain text only: short paragraphs, "- " bullets, "## " headings, **bold** for at most a few key figures.';
function diagPrompt() {
  return RULES + '\n\nWrite a diagnosis of this portfolio for the investment committee, about 230 words, with exactly these five headings, each as a line starting with "## ": What is actually owned / Where the funds repeat each other / What it costs / Return and risk against the benchmark / What to look at next. Under each heading give two or three bullets. Lead each bullet with the point, then the number that supports it.\n\nFACTS:\n' + JSON.stringify(facts());
}
function inline(el, s) {
  s.split(/(\*\*[^*]+\*\*)/).forEach(part => { if (/^\*\*[^*]+\*\*$/.test(part)) { const b = document.createElement('b'); b.textContent = part.slice(2, -2); el.append(b); } else if (part) el.append(part); });
  return el;
}
function md(host, text) {             // model text is never markup: build nodes, set text
  host.textContent = ''; let ul = null;
  for (const raw of String(text).split('\n')) {
    const line = raw.trim(); let m;
    if (!line) { ul = null; continue; }
    if ((m = line.match(/^#{1,4}\s+(.*)/))) { ul = null; host.append(inline(document.createElement('h4'), m[1])); }
    else if ((m = line.match(/^[-*•]\s+(.*)/))) { if (!ul) host.append(ul = document.createElement('ul')); ul.append(inline(document.createElement('li'), m[1])); }
    else { ul = null; host.append(inline(document.createElement('p'), line)); }
  }
}
const aiCopy = code => ({ rate_limited: 'Claude\'s usage limit was reached. Try again in a while.', session_expired: 'Sign in to Claude again to use the analyst.', refused: 'Claude declined that request. Try asking it another way.',
  prompt_too_large: 'That was too much to send at once.', empty_completion: 'Claude returned nothing. Try a simpler question.' }[code] || 'Claude could not be reached just now. Try again.');
const GONE = ['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'];
function aiOff(alone) {
  sample = null; $('#ai-off').hidden = false; $('#ai-go').disabled = true; $('#ask-go').disabled = true; $('#ask-in').disabled = true; $('#qs').hidden = true; $('#ai-note').textContent = '';
  if (alone) $('#ai-off').textContent = 'The AI analyst is not available on this copy of the page: it runs inside Claude, on the viewer\'s own Claude account. Every figure and finding elsewhere on the page works without it.';
}
function aiStale() { if (aiWritten) $('#ai-note').textContent = 'The portfolio has changed since this was written. Run it again for a fresh read.'; }
function findFund(q) {
  const t = String(q || '').toLowerCase().split(/[^a-z0-9&]+/).filter(w => w && !['fund', 'the', 'direct', 'growth', 'plan'].includes(w));
  let best = null, bs = 0;
  for (const p of R.pos) { const n = p.f.name.toLowerCase(), s = t.filter(w => n.includes(w)).length; if (s > bs) { bs = s; best = p; } }
  if (!best) throw new Error('No fund in the portfolio matches "' + q + '". Funds: ' + R.pos.map(p => p.f.name).join('; '));
  return best;
}
const TOOLS = [
  { name: 'find_stock', description: 'Look-through exposure to one company by name or NSE symbol. Returns up to 5 matches with weight in the portfolio (%), rupee value, benchmark weight and the funds it comes through.',
    inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'Company name or NSE symbol, e.g. "Reliance" or "HDFCBANK"' } }, required: ['query'] },
    execute: ({ query }) => {
      const q = String(query || '').toLowerCase().trim(); if (!q) throw new Error('Empty query');
      const hit = R.stocks.filter(s => s.n.toLowerCase().includes(q) || (s.sym || '').toLowerCase() === q).slice(0, 5);
      if (!hit.length) { const m = R.missing.find(s => s.n.toLowerCase().includes(q)); return m ? { held: false, stock: m.n, benchmark_weight_pct: r2(m.bw), note: 'In the benchmark but not held through any fund in this portfolio.' } : { held: false, note: 'No holding matches that name in any of the selected funds.' }; }
      return hit.map(s => ({ stock: s.n, sector: s.sec, size: s.cap, weight_pct: r2(s.w), value_inr: Math.round(s.val), benchmark_weight_pct: r2(s.bw), rank_in_portfolio: R.stocks.indexOf(s) + 1,
        via: s.by.filter(x => x.fw > 0).map(x => ({ fund: eng.byId[x.id].name, weight_in_fund_pct: r2(x.fw), adds_to_portfolio_pct: r2(x.c) })) }));
    } },
  { name: 'pair_overlap', description: 'Holdings overlap between two funds in the portfolio. Returns overlap (% of each portfolio in common), number of shared stocks, return correlation and the ten largest shared stocks.',
    inputSchema: { type: 'object', properties: { fund_a: { type: 'string' }, fund_b: { type: 'string' } }, required: ['fund_a', 'fund_b'] },
    execute: ({ fund_a, fund_b }) => {
      const a = findFund(fund_a), b = findFund(fund_b); if (a === b) throw new Error('Those resolve to the same fund: ' + a.f.name);
      const list = eng.common(a.f.id, b.f.id), ia = R.pos.indexOf(a), ib = R.pos.indexOf(b);
      return { fund_a: a.f.name, fund_b: b.f.name, overlap_pct: r1(R.M[ia][ib]), shared_stocks: list.length, weekly_return_correlation: r2(R.C[ia][ib]),
        largest_shared: list.slice(0, 10).map(s => ({ stock: s.n, in_a_pct: r2(s.a), in_b_pct: r2(s.b) })) };
    } },
  { name: 'remove_fund', description: 'What the portfolio would look like without one fund, its money spread pro rata over the rest. Returns before and after for unique stocks, top-10 share, effective number of stocks, blended cost, average overlap, active share, volatility and worst fall.',
    inputSchema: { type: 'object', properties: { fund: { type: 'string' } }, required: ['fund'] },
    execute: ({ fund }) => {
      const p = findFund(fund);
      const alt = eng.analyze(state.positions.filter(x => x.on && x.id !== p.f.id), { bench: state.bench, rf: state.rf / 100, window: state.window });
      if (alt.empty) throw new Error('That is the only fund in the portfolio.');
      const snap = x => ({ unique_stocks: x.conc.unique, top10_pct: r1(x.conc.top10), effective_number_of_stocks: Math.round(x.conc.effN), blended_expense_ratio_pct: r2(x.er), average_pair_overlap_pct: r1(x.avgOverlap), active_share_pct: r1(x.act * 100), volatility_pct: r1(x.risk.port.vol * 100), worst_fall_pct: r1(x.risk.port.maxDD * 100) });
      return { removed: p.f.name, its_share_pct: r1(p.w * 100), already_owned_via_others_pct: p.adds ? r1(p.adds.owned) : null, before: snap(R), after: snap(alt), note: 'After = remaining funds at their current relative sizes.' };
    } },
  { name: 'sector_detail', description: 'Largest look-through holdings in one sector or industry (for example Financial, Technology, Banks, Pharmaceuticals), with the sector total against the benchmark.',
    inputSchema: { type: 'object', properties: { sector: { type: 'string' } }, required: ['sector'] },
    execute: ({ sector }) => {
      const q = String(sector || '').toLowerCase().trim(), list = R.stocks.filter(s => s.sec.toLowerCase().includes(q) || (s.ind || '').toLowerCase().includes(q));
      if (!list.length) throw new Error('No sector or industry matches. Sectors: ' + R.sectors.map(s => s.k).join(', '));
      return { matched_stocks: list.length, total_weight_pct: r1(list.reduce((a, s) => a + s.w, 0)), benchmark_weight_pct: r1(list.reduce((a, s) => a + s.bw, 0)), largest: list.slice(0, 10).map(s => ({ stock: s.n, industry: s.ind, weight_pct: r2(s.w), funds_holding: s.nf, benchmark_weight_pct: r2(s.bw) })) };
    } },
];
async function runAI(input, opts, out, busy) {
  aiCtl = new AbortController(); busy(true);
  try {
    const res = await sample(input, Object.assign({ signal: aiCtl.signal, onText: ({ text }) => md(out, text) }, opts));
    md(out, res.text); return res;
  } catch (e) {
    if (GONE.includes(e && e.code)) { aiOff(); out.textContent = ''; return null; }
    if (e && e.code === 'refused') out.textContent = ''; else if (e && e.text) md(out, e.text);
    if (!(e && e.code === 'cancelled')) { const p = document.createElement('p'); p.className = 'cap'; p.textContent = aiCopy(e && e.code); out.append(p); }
    return null;
  } finally { busy(false); aiCtl = null; }
}
async function ask(q) {
  if (!sample || !R || R.empty || aiCtl) return;
  const chat = $('#chat'), u = document.createElement('div'), a = document.createElement('div');
  u.className = 'msg u'; u.textContent = q; a.className = 'msg a'; a.textContent = 'Thinking…'; chat.append(u, a); chat.scrollTop = chat.scrollHeight;
  turns.push({ role: 'user', content: q });
  const input = [{ role: 'user', content: RULES + ' Answer in at most 120 words. Use a tool when the answer needs a specific stock, a pair of funds, a sector, or a what-if.\n\nFACTS:\n' + JSON.stringify(facts()) }].concat(turns.slice(-8));
  const res = await runAI(input, toolsOK ? { cache: false, tools: TOOLS } : { cache: false }, a, on => { $('#ask-go').disabled = on; $('#ai-go').disabled = on; $('#ask-go').textContent = on ? 'Working…' : 'Ask'; });
  if (res) turns.push({ role: 'assistant', content: res.text }); else turns.pop();
  chat.scrollTop = chat.scrollHeight;
}
async function initAI() {
  const alone = !self.claude || typeof self.claude.use !== 'function';     // opened as a plain web page, outside Claude
  $('#csv').textContent = alone ? 'Download CSV' : 'Copy as CSV';
  $('#csv').onclick = async () => {
    const b = $('#csv'), text = csvText(), done = t => { const o = b.textContent; b.textContent = t; setTimeout(() => { b.textContent = o; }, 1800); };
    if (alone) {
      try {
        const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
        a.href = url; a.download = 'look-through-holdings.csv'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); return;
      } catch (e) { /* fall back to copying */ }
    }
    if (downloads) { try { await downloads.save({ filename: 'look-through-holdings.csv', data: text }); return; } catch (e) { if (e && (e.code === 'declined' || e.code === 'rate_limited')) return; } }
    try { await navigator.clipboard.writeText(text); done('Copied'); } catch (e) { done('Copying is blocked here'); }
  };
  $('#qs').innerHTML = ['How much HDFC Bank do I really own, and through which funds?', 'Which fund could I drop with the least change?', 'Where am I most different from the benchmark?', 'What happens if I remove the Nifty 50 index fund?']
    .map(q => `<button type="button">${esc(q)}</button>`).join('');
  $('#qs').onclick = e => { const b = e.target.closest('button'); if (b) ask(b.textContent); };
  $('#ask').onsubmit = e => { e.preventDefault(); const v = $('#ask-in').value.trim(); if (v) { $('#ask-in').value = ''; ask(v); } };
  $('#ai-stop').onclick = () => { if (aiCtl) aiCtl.abort(); };
  $('#ai-go').onclick = async () => {
    if (!sample || !R || R.empty || aiCtl) return;
    const out = $('#ai-out'); out.textContent = 'Thinking…'; $('#ai-note').textContent = '';
    const res = await runAI(diagPrompt(), { cache: false }, out, on => { $('#ai-go').disabled = on; $('#ask-go').disabled = on; $('#ai-stop').hidden = !on; $('#ai-go').textContent = on ? 'Writing…' : 'Write it again'; });
    if (res) { aiWritten = true; $('#ai-note').textContent = 'Written by Claude from the figures on this page' + (res.truncated ? '; the answer was cut short.' : '.'); }
  };
  $('#ai-go').disabled = true; $('#ask-go').disabled = true; $('#ai-note').textContent = 'Connecting to Claude…';
  if (alone) return aiOff(true);
  self.claude.use('downloads').then(d => { downloads = d; if (d) $('#csv').textContent = 'Download CSV'; }).catch(() => {});
  try { sample = await self.claude.use('sample'); } catch (e) { sample = null; }
  if (!sample) return aiOff();
  try { toolsOK = !!(await sample.limits()).tools; } catch (e) { toolsOK = false; }
  $('#ai-go').disabled = false; $('#ask-go').disabled = false; $('#ai-note').textContent = '';
}

boot().catch(e => { $('#lede').textContent = 'The data files could not be loaded. Reload the page to try again.'; console.error(e); });
}
