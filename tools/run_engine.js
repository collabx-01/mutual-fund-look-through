// Runs the browser engine in Node and prints the headline numbers (used by pipeline/verify.py).
const fs = require('fs'), path = require('path');
const site = path.join(__dirname, '..', 'site');
const LT = require(path.join(site, 'engine.js')), presets = require(path.join(site, 'presets.js'));
const eng = LT.create(JSON.parse(fs.readFileSync(path.join(site, 'data.json'))), JSON.parse(fs.readFileSync(path.join(site, 'nav.json'))));
const key = process.argv[2] || 'family';
const r = eng.analyze(presets.find(p => p.key === key).positions, { rf: 0.055, window: 3 });
const out = {
  V: r.V, I: r.I, BV: r.BV, xirr: r.xirr, bXirr: r.bXirr, er: r.er, act: r.act, asOf: r.asOf,
  conc: r.conc, lineItems: r.lineItems, nonEq: r.nonEq,
  top: r.stocks.slice(0, 15).map(s => [s.n, +s.w.toFixed(4), s.nf, +s.bw.toFixed(4)]),
  sectors: r.sectors.map(s => [s.k, +s.w.toFixed(3), +s.bw.toFixed(3)]), caps: r.caps.map(s => [s.k, +s.w.toFixed(3), +s.bw.toFixed(3)]),
  buckets: r.buckets.map(b => [b.k, +b.w.toFixed(3)]),
  pairs: r.pairs.slice(0, 5).map(p => [r.pos[p.a].f.name, r.pos[p.b].f.name, +p.o.toFixed(3), p.n]), avgOverlap: r.avgOverlap,
  pos: r.pos.map(p => ({ name: p.f.name, invested: p.invested, value: p.value, w: p.w, xirr: p.xirr, bXirr: p.bXirr, r1: p.r1, r3: p.r3, r5: p.r5, n: p.n, risk: p.risk, adds: p.adds })),
  risk: { from: r.risk.from, port: r.risk.port, bench: r.risk.bench }, bench: r.bench, windows: r.windows,
};
console.log(JSON.stringify(out, null, 1));
