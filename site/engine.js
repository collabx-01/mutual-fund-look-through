/* Look-through engine: every number on the page is computed here.
   Pure functions, no DOM. Runs in the browser (window.LT) and in Node (require). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.LT = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DAY = 864e5;
  const toT = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  const sum = a => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s; };
  const mean = a => sum(a) / a.length;
  const std = a => { const m = mean(a); let s = 0; for (const x of a) s += (x - m) * (x - m); return Math.sqrt(s / (a.length - 1)); };
  const cov = (a, b) => { const ma = mean(a), mb = mean(b); let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - ma) * (b[i] - mb); return s / (a.length - 1); };

  /* XIRR: the annual rate r that solves  sum( cf_i / (1+r)^(days_i/365) ) = 0.  Bisection: slow but cannot diverge. */
  function xirr(cfs) {
    if (cfs.length < 2) return null;
    const t0 = Math.min(...cfs.map(c => c.t)), t1 = Math.max(...cfs.map(c => c.t));
    if (t1 - t0 < DAY) return null;
    const f = r => { let s = 0; for (const c of cfs) s += c.amt / Math.pow(1 + r, (c.t - t0) / DAY / 365); return s; };
    let lo = -0.9999, hi = 50, flo = f(lo), fhi = f(hi);
    if (!isFinite(flo) || !isFinite(fhi) || flo * fhi > 0) return null;
    for (let k = 0; k < 200; k++) {
      const mid = (lo + hi) / 2, fm = f(mid);
      if (flo * fm <= 0) { hi = mid; fhi = fm; } else { lo = mid; flo = fm; }
      if (hi - lo < 1e-9) break;
    }
    return (lo + hi) / 2;
  }

  function create(data, nav) {
    const dates = nav.dates, T = dates.map(toT), N = T.length, LAST = N - 1;
    const funds = data.funds, byId = {};
    for (const f of funds) {
      byId[f.id] = f;
      f.nav = nav.nav[f.code];
      f.first = f.nav.findIndex(v => v != null);
      f.stocks = new Map(); f.buckets = new Map();
      for (const [k, w] of f.hold) (k[0] === '~' ? f.buckets : f.stocks).set(k[0] === '~' ? k.slice(1) : k, w);
    }
    const idxOnOrAfter = t => { let lo = 0, hi = N; while (lo < hi) { const m = (lo + hi) >> 1; if (T[m] < t) lo = m + 1; else hi = m; } return lo; };
    const idxOnOrBefore = t => idxOnOrAfter(t + 1) - 1;
    const yearsBack = y => { const d = new Date(T[LAST]); return Date.UTC(d.getUTCFullYear() - y, d.getUTCMonth(), d.getUTCDate()); };

    /* ---- cash flows of one position ---- */
    function flowsFor(p) {
      const f = byId[p.id], out = []; let clamped = false;
      if (p.mode === 'sip') {
        const y = +p.date.slice(0, 4), m = +p.date.slice(5, 7) - 1, d = +p.date.slice(8, 10);
        for (let k = 0; k < 1200; k++) {
          const mm = m + k, yy = y + Math.floor(mm / 12), mo = mm % 12;
          const dim = new Date(Date.UTC(yy, mo + 1, 0)).getUTCDate();
          const t = Date.UTC(yy, mo, Math.min(d, dim));
          if (t > T[LAST]) break;
          const i = idxOnOrAfter(t);
          if (i > LAST) break;
          if (i < f.first) { clamped = true; continue; }      // instalments before the fund existed are skipped
          out.push({ i, amt: p.amount });
        }
      } else {
        let i = Math.min(idxOnOrAfter(toT(p.date)), LAST);
        if (i < f.first) { i = f.first; clamped = true; }       // bought at launch instead
        out.push({ i, amt: p.amount });
      }
      return { flows: out, clamped };
    }

    /* ---- trailing return of a NAV-like series ---- */
    function trailing(arr, years) {
      const j = idxOnOrBefore(yearsBack(years));
      if (j < 0 || arr[j] == null) return null;
      const r = arr[LAST] / arr[j];
      return years > 1 ? Math.pow(r, 1 / years) - 1 : r - 1;
    }

    /* ---- risk statistics of a series against a benchmark series, from index i0 ---- */
    function weeklyIdx(i0) { const ix = []; for (let i = LAST; i >= i0; i -= 5) ix.push(i); return ix.reverse(); }
    const rets = (arr, ix) => { const r = []; for (let k = 1; k < ix.length; k++) r.push(arr[ix[k]] / arr[ix[k - 1]] - 1); return r; };
    function drawdown(arr, i0) {
      let peak = arr[i0], pi = i0, worst = 0, wp = i0, wt = i0; const path = [];
      for (let i = i0; i <= LAST; i++) {
        if (arr[i] > peak) { peak = arr[i]; pi = i; }
        const dd = arr[i] / peak - 1; path.push(dd);
        if (dd < worst) { worst = dd; wp = pi; wt = i; }
      }
      return { max: worst, peak: dates[wp], trough: dates[wt], path };
    }
    function riskOf(arr, barr, i0, rf) {
      const ix = weeklyIdx(i0), r = rets(arr, ix), b = rets(barr, ix);
      const yrs = (T[LAST] - T[i0]) / DAY / 365.25;
      const ppy = r.length / yrs, rfw = rf / ppy, ann = Math.sqrt(ppy);     // periods per year, measured from the data (about 49-50)
      const vol = std(r) * ann, meanA = mean(r) * ppy;
      const down = Math.sqrt(mean(r.map(x => Math.min(x - rfw, 0) ** 2))) * ann;
      const vb = std(b) ** 2, beta = cov(r, b) / vb;
      const act = r.map((x, i) => x - b[i]), te = std(act) * ann;
      const up = [], dn = [], bu = [], bd = [];
      b.forEach((x, i) => { if (x > 0) { up.push(r[i]); bu.push(x); } else if (x < 0) { dn.push(r[i]); bd.push(x); } });
      const dd = drawdown(arr, i0);
      return {
        cagr: Math.pow(arr[LAST] / arr[i0], 1 / yrs) - 1, vol, sharpe: (meanA - rf) / vol, sortino: down > 0 ? (meanA - rf) / down : null,
        beta, corr: cov(r, b) / (std(r) * Math.sqrt(vb)), alpha: (mean(r) - rfw - beta * (mean(b) - rfw)) * ppy,
        te, ir: te > 1e-9 ? mean(act) * ppy / te : null,
        upCap: bu.length ? mean(up) / mean(bu) : null, downCap: bd.length ? mean(dn) / mean(bd) : null,
        maxDD: dd.max, ddPeak: dd.peak, ddTrough: dd.trough, weeks: r.length,
      };
    }

    /* ---- look-through of a set of fund weights (weights sum to 1) ---- */
    function lookthrough(weights) {
      const st = new Map(), bk = new Map();
      for (const [id, w] of weights) {
        const f = byId[id];
        for (const [k, h] of f.stocks) {
          let e = st.get(k); if (!e) st.set(k, e = { key: k, w: 0, by: [] });
          e.w += w * h; e.by.push({ id, fw: h, c: w * h });
        }
        for (const [k, h] of f.buckets) bk.set(k, (bk.get(k) || 0) + w * h);
      }
      return { st, bk };
    }
    function concentration(st) {
      const ws = [...st.values()].map(e => e.w).filter(w => w > 1e-6).sort((a, b) => b - a);
      const eq = sum(ws);
      return {
        eq, unique: ws.length, top1: ws[0] || 0, top5: sum(ws.slice(0, 5)), top10: sum(ws.slice(0, 10)), top25: sum(ws.slice(0, 25)),
        effN: eq > 0 ? 1 / sum(ws.map(w => (w / eq) ** 2)) : 0,
        tailN: ws.filter(w => w < 0.1).length, tailW: sum(ws.filter(w => w < 0.1)),
        n80: (() => { let c = 0, i = 0; while (i < ws.length && c < 0.8 * eq) c += ws[i++]; return i; })(),
      };
    }
    const overlap = (a, b) => { let o = 0, n = 0; for (const [k, h] of byId[a].stocks) { const g = byId[b].stocks.get(k); if (g > 0 && h > 0) { o += Math.min(h, g); n++; } } return { o, n }; };
    function common(a, b) {
      const out = [];
      for (const [k, h] of byId[a].stocks) { const g = byId[b].stocks.get(k); if (g > 0 && h > 0) out.push({ key: k, n: data.stocks[k].n, a: h, b: g, m: Math.min(h, g) }); }
      return out.sort((x, y) => y.m - x.m);
    }
    function activeShare(st, eq, benchId) {
      const bs = byId[benchId].stocks; let beq = 0; for (const h of bs.values()) if (h > 0) beq += h;
      let d = 0; const seen = new Set();
      for (const [k, e] of st) { seen.add(k); d += Math.abs(Math.max(e.w, 0) / eq - Math.max(bs.get(k) || 0, 0) / beq); }
      for (const [k, h] of bs) if (!seen.has(k)) d += Math.max(h, 0) / beq;
      return d / 2;
    }

    /* ---- the full analysis ---- */
    function analyze(positions, opts) {
      const o = Object.assign({ bench: data.meta.benchmark, rf: 0.055, window: 3 }, opts || {});
      const B = byId[o.bench], bnav = B.nav;
      const pos = [];
      for (const p of positions) {
        if (!p.on || !byId[p.id] || !(p.amount > 0) || !p.date) continue;
        const f = byId[p.id], { flows, clamped } = flowsFor(p);
        if (!flows.length) continue;
        let units = 0, bUnits = 0, invested = 0;
        for (const fl of flows) { units += fl.amt / f.nav[fl.i]; bUnits += fl.amt / bnav[Math.max(fl.i, B.first)]; invested += fl.amt; }
        const value = units * f.nav[LAST];
        const cfs = flows.map(fl => ({ t: T[fl.i], amt: -fl.amt }));
        pos.push({
          id: p.id, f, mode: p.mode, flows, clamped, units, invested, value, bValue: bUnits * bnav[LAST],
          xirr: xirr(cfs.concat({ t: T[LAST], amt: value })), bXirr: xirr(cfs.concat({ t: T[LAST], amt: bUnits * bnav[LAST] })),
          firstDate: dates[flows[0].i], n: flows.length,
          r1: trailing(f.nav, 1), r3: trailing(f.nav, 3), r5: trailing(f.nav, 5),
        });
      }
      if (!pos.length) return { empty: true };
      const V = sum(pos.map(p => p.value)), I = sum(pos.map(p => p.invested)), BV = sum(pos.map(p => p.bValue));
      pos.forEach(p => { p.w = p.value / V; });
      const weights = new Map(pos.map(p => [p.id, p.w]));

      /* value over time, with the same cash flows sent to the benchmark */
      const ev = new Map(); let i0 = LAST;
      pos.forEach((p, k) => p.flows.forEach(fl => { if (!ev.has(fl.i)) ev.set(fl.i, []); ev.get(fl.i).push([k, fl.amt]); if (fl.i < i0) i0 = fl.i; }));
      const u = pos.map(() => 0); let bu = 0, inv = 0;
      const ser = { i0, t: [], v: [], b: [], inv: [] };
      for (let i = i0; i <= LAST; i++) {
        const e = ev.get(i);
        if (e) for (const [k, amt] of e) { u[k] += amt / pos[k].f.nav[i]; bu += amt / bnav[Math.max(i, B.first)]; inv += amt; }
        let v = 0; for (let k = 0; k < pos.length; k++) if (u[k]) v += u[k] * pos[k].f.nav[i];
        ser.t.push(i); ser.v.push(v); ser.b.push(bu * bnav[i]); ser.inv.push(inv);
      }
      const allCf = []; for (const [i, e] of ev) allCf.push({ t: T[i], amt: -sum(e.map(x => x[1])) });
      const px = xirr(allCf.concat({ t: T[LAST], amt: V })), bx = xirr(allCf.concat({ t: T[LAST], amt: BV }));

      /* look-through */
      const lt = lookthrough(weights), conc = concentration(lt.st);
      const bst = B.stocks;
      const stocks = [...lt.st.values()].map(e => {
        const s = data.stocks[e.key], bw = bst.get(e.key) || 0;
        return { key: e.key, n: s.n, sym: s.sym, sec: s.sec, ind: s.ind || s.sec, cap: s.cap, rank: s.rank, w: e.w, val: e.w / 100 * V, nf: e.by.filter(x => x.fw > 0).length, by: e.by.sort((a, b) => b.c - a.c), bw, aw: e.w - bw };
      }).sort((a, b) => b.w - a.w);
      const missing = [];   // benchmark stocks the portfolio does not hold at all
      for (const [k, h] of bst) if (!lt.st.has(k) && h > 0) missing.push({ key: k, n: data.stocks[k].n, sec: data.stocks[k].sec, cap: data.stocks[k].cap, bw: h });
      missing.sort((a, b) => b.bw - a.bw);

      const group = (field, list, wf) => { const m = new Map(); for (const s of list) m.set(s[field], (m.get(s[field]) || 0) + wf(s)); return m; };
      const bList = [...bst].map(([k, h]) => Object.assign({ w: h }, data.stocks[k], { ind: data.stocks[k].ind || data.stocks[k].sec }));
      const mk = field => {
        const a = group(field, stocks, s => s.w), b = group(field, bList, s => s.w), keys = new Set([...a.keys(), ...b.keys()]);
        return [...keys].map(k => ({ k, w: a.get(k) || 0, bw: b.get(k) || 0 })).sort((x, y) => y.w - x.w);
      };
      const sectors = mk('sec'), industries = mk('ind'), caps = mk('cap');
      const buckets = [...lt.bk].map(([k, w]) => ({ k, label: data.meta.buckets[k] || k, w, bw: B.buckets.get(k) || 0 })).sort((a, b) => b.w - a.w);
      const nonEq = sum(buckets.map(b => b.w));

      /* overlap */
      const ids = pos.map(p => p.id), M = ids.map(() => ids.map(() => null)), pairs = [];
      for (let a = 0; a < ids.length; a++) for (let b = a + 1; b < ids.length; b++) {
        const ov = overlap(ids[a], ids[b]); M[a][b] = M[b][a] = ov.o; pairs.push({ a, b, o: ov.o, n: ov.n });
      }
      pairs.sort((x, y) => y.o - x.o);
      let wo = 0, ww = 0; for (const p of pairs) { const w = pos[p.a].w * pos[p.b].w; wo += w * p.o; ww += w; }
      const avgOverlap = pairs.length ? mean(pairs.map(p => p.o)) : 0, wAvgOverlap = ww ? wo / ww : 0;

      /* costs */
      const er = sum(pos.map(p => p.w * p.f.er)), cost = V * er / 100;
      const act = activeShare(lt.st, conc.eq, o.bench);

      /* risk: today's mix held constant (rebalanced daily) over the window */
      const common0 = Math.max(B.first, ...pos.map(p => p.f.first));
      const want = Math.max(0, idxOnOrBefore(yearsBack(o.window)));
      const r0 = Math.max(want, common0), short = r0 > want;
      const synth = new Array(N).fill(null); synth[r0] = 100;
      for (let i = r0 + 1; i <= LAST; i++) { let r = 0; for (const p of pos) r += p.w * (p.f.nav[i] / p.f.nav[i - 1] - 1); synth[i] = synth[i - 1] * (1 + r); }
      const risk = { from: dates[r0], short, years: (T[LAST] - T[r0]) / DAY / 365.25, port: riskOf(synth, bnav, r0, o.rf), bench: riskOf(bnav, bnav, r0, o.rf) };
      pos.forEach(p => { p.risk = riskOf(p.f.nav, bnav, r0, o.rf); });
      risk.ddPath = drawdown(synth, r0).path; risk.bddPath = drawdown(bnav, r0).path; risk.i0 = r0;
      const ix = weeklyIdx(r0), wr = pos.map(p => rets(p.f.nav, ix));
      const C = ids.map((_, a) => ids.map((_, b) => a === b ? null : cov(wr[a], wr[b]) / (std(wr[a]) * std(wr[b]))));
      const windows = [1, 3, 5].map(y => ({ y, ok: Math.max(0, idxOnOrBefore(yearsBack(y))) >= common0 && idxOnOrBefore(yearsBack(y)) >= 0 }));

      /* what each fund adds: overlap with the other funds, unique holdings, effect of removing it */
      pos.forEach(p => {
        const rest = new Map(); let rw = 0; for (const q of pos) if (q !== p) { rest.set(q.id, q.w); rw += q.w; }
        if (!rest.size) { p.adds = null; return; }
        for (const [k, w] of rest) rest.set(k, w / rw);
        const rl = lookthrough(rest), rc = concentration(rl.st);
        let owned = 0, uniq = 0, uniqN = 0;
        for (const [k, h] of p.f.stocks) { if (h <= 0) continue; const e = rl.st.get(k); if (e && e.w > 0) owned += Math.min(h, e.w); else { uniq += h; uniqN++; } }
        const erRest = sum(pos.filter(q => q !== p).map(q => rest.get(q.id) * q.f.er));
        p.adds = { owned, uniq, uniqN, dEffN: rc.effN - conc.effN, dTop10: rc.top10 - conc.top10, dUnique: rc.unique - conc.unique, dEr: erRest - er, dAct: activeShare(rl.st, rc.eq, o.bench) - act };
      });

      return {
        opts: o, pos, V, I, BV, gain: V - I, absRet: V / I - 1, xirr: px, bXirr: bx, ser,
        stocks, missing, conc, sectors, industries, caps, buckets, nonEq, lineItems: sum(pos.map(p => [...p.f.stocks.values()].filter(h => h > 0).length)),
        M, C, pairs, avgOverlap, wAvgOverlap, er, cost, bEr: B.er, bCost: V * B.er / 100, act,
        risk, windows, bench: { id: B.id, name: B.name, r1: trailing(bnav, 1), r3: trailing(bnav, 3), r5: trailing(bnav, 5) },
        asOf: dates[LAST],
      };
    }

    return { data, dates, T, LAST, funds, byId, analyze, common, overlap, lookthrough, concentration, trailing, xirr, flowsFor };
  }
  return { create, xirr };
});
