"""Independent check of the browser engine.

Recomputes the headline numbers for the default portfolio straight from the raw
downloads, with pandas / scipy and none of the engine's code, then compares them
with what site/engine.js produces (run through Node).

Usage:  python pipeline/verify.py
"""
import datetime as dt, json, os, subprocess, sys
import numpy as np, pandas as pd
from scipy.optimize import brentq

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "raw")
node = lambda code: json.loads(subprocess.check_output(["node", "-e", code], cwd=ROOT))
presets = node("console.log(JSON.stringify(require('./site/presets.js')))")
engine = json.loads(subprocess.check_output(["node", "tools/run_engine.js", "family"], cwd=ROOT))
positions = next(p for p in presets if p["key"] == "family")["positions"]
ASOF = pd.Timestamp(engine["asOf"])
BENCH = "motilal-oswal-nifty-500-index-fund-direct-growth"


def raw(sid):
    return json.load(open(os.path.join(RAW, "holdings", sid + ".json")))


def navs(sid):
    code = str(raw(sid)["scheme_code"])
    d = json.load(open(os.path.join(RAW, "nav", code + ".json")))["data"]
    s = pd.Series({pd.to_datetime(x["date"], format="%d-%m-%Y"): float(x["nav"]) for x in d}).sort_index()
    return s[s.index <= ASOF]


def flows(p):
    if p["mode"] == "lump":
        return [(pd.Timestamp(p["date"]), p["amount"])]
    out, d = [], pd.Timestamp(p["date"])
    k = 0
    while True:
        t = d + pd.DateOffset(months=k)
        if t > ASOF:
            break
        out.append((t, p["amount"])); k += 1
    return out


def xirr(cfs):
    t0 = min(t for t, _ in cfs)
    f = lambda r: sum(a / (1 + r) ** ((t - t0).days / 365) for t, a in cfs)
    return brentq(f, -0.99, 10)


bn = navs(BENCH)
rows, all_cf, bench_units = [], [], 0.0
for p in positions:
    s = navs(p["id"]); units = 0.0; cfs = []
    for t, a in flows(p):
        d = s.index[s.index.searchsorted(t)]            # first NAV date on or after the instruction date
        units += a / s[d]; bench_units += a / bn[bn.index[bn.index.searchsorted(t)]]
        cfs.append((d, -a))
    val = units * s.iloc[-1]
    rows.append(dict(id=p["id"], invested=-sum(a for _, a in cfs), value=val, xirr=xirr(cfs + [(ASOF, val)])))
    all_cf += cfs
df = pd.DataFrame(rows); V = df.value.sum(); df["w"] = df.value / V
px = xirr(all_cf + [(ASOF, V)]); bx = xirr(all_cf + [(ASOF, bench_units * bn.iloc[-1])])

# look-through of plain equity rows, keyed by Groww's stock id
lt = {}
for _, r in df.iterrows():
    for h in raw(r.id)["holdings"]:
        if h["nature_name"] == "EQUITY" and h["instrument_name"] == "Equity" and h.get("stock_search_id"):
            lt[h["stock_search_id"]] = lt.get(h["stock_search_id"], 0) + r.w * h["corpus_per"]
top = sorted(lt.items(), key=lambda kv: -kv[1])[:10]


def eq(sid):
    out = {}
    for h in raw(sid)["holdings"]:
        if h["nature_name"] == "EQUITY" and h["instrument_name"] == "Equity" and h.get("stock_search_id"):
            out[h["stock_search_id"]] = out.get(h["stock_search_id"], 0) + h["corpus_per"]
    return out


a, b = eq("icici-prudential-large-cap-fund-direct-growth"), eq("uti-nifty-fund-direct-growth")
ov = sum(min(a[k], b[k]) for k in a if k in b)

# 3-year risk numbers for one fund, sampled every 5th trading day like the engine
cal = pd.DatetimeIndex(json.load(open(os.path.join(ROOT, "site", "nav.json")))["dates"])
start = cal[cal.searchsorted(ASOF - pd.DateOffset(years=3), side="right") - 1]
win = cal[cal >= start]
f = navs("hdfc-mid-cap-fund-direct-growth").reindex(cal).ffill()[win]; m = bn.reindex(cal).ffill()[win]
ix = list(range(len(win) - 1, -1, -5))[::-1]
rf_, rm_ = f.iloc[ix].pct_change().dropna().values, m.iloc[ix].pct_change().dropna().values
yrs = (win[-1] - win[0]).days / 365.25; ppy = len(rf_) / yrs
vol = rf_.std(ddof=1) * np.sqrt(ppy); beta = np.cov(rf_, rm_, ddof=1)[0, 1] / rm_.var(ddof=1)
mdd = (f / f.cummax() - 1).min(); cagr = (f.iloc[-1] / f.iloc[0]) ** (1 / yrs) - 1

ep = {p["name"]: p for p in engine["pos"]}
checks = [
    ("portfolio value", V, engine["V"], 1e-6), ("amount invested", df.invested.sum(), engine["I"], 1e-9),
    ("portfolio XIRR", px, engine["xirr"], 2e-4), ("benchmark XIRR", bx, engine["bXirr"], 2e-4),
    ("top stock weight (%s)" % top[0][0], top[0][1], engine["top"][0][1], 2e-3),
    ("5th stock weight (%s)" % top[4][0], top[4][1], engine["top"][4][1], 2e-3),
    ("overlap ICICI Large Cap x UTI Nifty 50", ov, engine["pairs"][0][2], 2e-3),
    ("HDFC Mid Cap 3y volatility", vol, ep["HDFC Mid Cap Fund"]["risk"]["vol"], 1e-6),
    ("HDFC Mid Cap 3y beta", beta, ep["HDFC Mid Cap Fund"]["risk"]["beta"], 1e-6),
    ("HDFC Mid Cap 3y max drawdown", mdd, ep["HDFC Mid Cap Fund"]["risk"]["maxDD"], 1e-6),
    ("HDFC Mid Cap 3y CAGR", cagr, ep["HDFC Mid Cap Fund"]["risk"]["cagr"], 1e-6),
]
ok = True
for name, mine, theirs, tol in checks:
    good = abs(mine - theirs) <= tol * max(1, abs(theirs)); ok &= good
    print(f"{'PASS' if good else 'FAIL'}  {name:42s} python={mine:,.6f}  engine={theirs:,.6f}")
print("top 10 (python):", [(k, round(v, 3)) for k, v in top])
print("top 10 (engine):", [(t[0], round(t[1], 3)) for t in engine["top"][:10]])
sys.exit(0 if ok else 1)
