"""Step 3: clean, classify and package everything the analyzer needs.

Inputs  (raw/):  holdings/*.json, nav/*.json, stocks.json, AMFI market-cap xlsx
Output  (site/): data.json  - funds, look-through holdings, stock master
                 nav.json   - aligned daily NAV matrix since 2020

Classification rules
  * Domestic equity  -> keyed by ISIN (falls back to Groww stock id)
  * Market cap       -> AMFI list for the six months to 30 Jun 2026
                        (effective 1 Aug 2026): ranks 1-100 Large, 101-250 Mid,
                        251+ Small. Not in list -> "Unclassified" (e.g. recent IPOs)
  * Foreign equity   -> "Foreign"
  * Stock futures    -> netted into the underlying stock when it can be matched
  * Everything else  -> grouped into debt / cash / REIT-InvIT / MF units buckets
"""
import collections, datetime as dt, glob, json, os, re, sys
import openpyxl

sys.path.insert(0, os.path.dirname(__file__))
from universe import UNIVERSE, BENCHMARK_ID, NIFTY50_ID

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "raw")
SITE = os.path.join(ROOT, "site")
os.makedirs(SITE, exist_ok=True)
NAV_START = dt.date(2020, 1, 1)


def norm(s):
    s = (s or "").lower().replace("&", " and ")
    s = re.sub(r"\bfutures?\b", " ", s)
    s = re.sub(r"[^a-z0-9 ]", " ", s)
    s = re.sub(r"\b(ltd|limited|the|co|company|corp|corporation|inc|plc)\b", " ", s)
    return re.sub(r"\s+", " ", s).strip()


# ---------- AMFI market-cap list ----------
amfi = {}
amfi_by_symbol = {}
ws = openpyxl.load_workbook(os.path.join(RAW, "AverageMarketCapitalization30Jun2026.xlsx"), read_only=True).worksheets[0]
rank = 0
for i, r in enumerate(ws.iter_rows(values_only=True)):
    if i < 2 or not r[2]:
        continue
    rank += 1  # file is sorted by average market cap, descending
    mc = [x for x in (r[4], r[6], r[8]) if isinstance(x, (int, float))]
    amfi[r[2].strip()] = {"rank": rank, "cap": r[10].replace(" Cap", ""), "mcap": round(sum(mc) / len(mc)) if mc else None, "name": r[1]}
    for sym in (r[5], r[3]):  # NSE symbol, then BSE symbol: fallback when an ISIN changed after a split
        if isinstance(sym, str) and sym.strip() not in ("", "-"):
            amfi_by_symbol.setdefault(sym.strip().upper(), amfi[r[2].strip()])
print("AMFI rows", len(amfi))

stocks_meta = json.load(open(os.path.join(RAW, "stocks.json")))
resolved = json.load(open(os.path.join(RAW, "resolved.json")))

BUCKETS = {  # non-equity buckets
    "gsec": "Govt securities & T-bills", "corp": "Corporate bonds & NCDs", "mm": "CDs & commercial paper",
    "cash": "Cash, repo & net current assets", "reit": "REITs & InvITs", "mf": "Mutual fund units",
    "deriv": "Equity derivatives (net)",
}


def bucket(h):
    ins, nat = h["instrument_name"] or "", h["nature_name"] or ""
    if nat == "REALEST" or "Trust" in ins:
        return "reit"
    if nat == "MF":
        return "mf"
    if nat == "CASH" or ins in ("Repo", "Reverse Repo", "CBLO", "Margin Money", "Cash Margin"):
        return "cash"
    if ins in ("Treasury Bills", "GOI Securities", "State Development Loan"):
        return "gsec"
    if ins in ("Certificate of Deposit", "Commercial Paper"):
        return "mm"
    if nat == "DEBT":
        return "corp"
    if ins in ("Futures", "Index Derivatives", "Interest Rate Swap"):
        return "deriv"
    return "cash"


stocks = {}          # key -> record
name_index = {}      # normalized name -> key (for futures netting)
sector_votes = collections.defaultdict(collections.Counter)
funds = []
nav_raw = {}

for r in resolved:
    d = json.load(open(os.path.join(RAW, "holdings", r["search_id"] + ".json")))
    rows = collections.defaultdict(float)
    futures = []
    pdate = None
    for h in d["holdings"]:
        w = h["corpus_per"] or 0.0
        pdate = pdate or h["portfolio_date"]
        is_eq = h["nature_name"] == "EQUITY" and h["instrument_name"] in ("Equity", "Foreign - Equity", "Rights")
        if is_eq:
            sid = h.get("stock_search_id")
            meta = stocks_meta.get(sid) if sid else None
            foreign = h["instrument_name"] == "Foreign - Equity" or "Forgn" in h["company_name"]
            key = (meta or {}).get("isin") or sid or norm(h["company_name"])
            if key not in stocks:
                a = amfi.get(key) or amfi_by_symbol.get(((meta or {}).get("nseScriptCode") or "").upper())
                nm = (meta or {}).get("shortName") or h["company_name"]
                if foreign:
                    nm = re.sub(r"\s*\(?(USA|US)\)?\s*", " ", re.sub(r"Forgn\. Eq.*", "", h["company_name"])).strip(" .")
                stocks[key] = {
                    "n": nm, "isin": (meta or {}).get("isin"), "sym": (meta or {}).get("nseScriptCode"),
                    "ind": (meta or {}).get("industryName"),
                    "cap": "Foreign" if foreign else (a["cap"] if a else "Unclassified"),
                    "rank": a["rank"] if a else None, "mcap": a["mcap"] if a else None,
                }
                name_index[norm(h["company_name"])] = key
                name_index[norm(nm)] = key
            sector_votes[key][h["sector_name"] or "Unspecified"] += 1
            rows[("s", key)] += w
        elif h["instrument_name"] == "Futures":
            futures.append((h["company_name"], w))
        else:
            rows[("b", bucket(h))] += w
    for nm, w in futures:  # net single-stock futures into the stock where possible
        key = name_index.get(norm(nm))
        rows[("s", key) if key else ("b", "deriv")] += w
    hold = [[k[1] if k[0] == "s" else "~" + k[1], round(v, 4)] for k, v in rows.items() if abs(v) > 1e-6]
    hold.sort(key=lambda x: -x[1])
    ret = (d.get("return_stats") or [{}])[0]
    funds.append({
        "id": r["search_id"], "code": r["scheme_code"], "name": r["name"], "cat": r["category"],
        "amc": d.get("fund_house"), "er": float(d.get("expense_ratio") or 0), "aum": d.get("aum"),
        "bench": d.get("benchmark_name"), "mgr": d.get("fund_manager"), "launch": d.get("launch_date"),
        "pdate": pdate[:10] if pdate else None, "exit": d.get("exit_load"),
        "lock": (d.get("lock_in") or {}).get("years"), "hold": hold,
        "groww": {k: ret.get(k) for k in ("return1y", "return3y", "return5y", "sharpe_ratio", "beta", "standard_deviation")},
    })
    nav_raw[r["scheme_code"]] = {dt.datetime.strptime(x["date"], "%d-%m-%Y").date(): float(x["nav"])
                                 for x in json.load(open(os.path.join(RAW, "nav", r["scheme_code"] + ".json")))["data"]}

# portfolio dates are stamped 18:30 UTC of the previous day -> month-end in IST
for f in funds:
    if f["pdate"]:
        f["pdate"] = (dt.date.fromisoformat(f["pdate"]) + dt.timedelta(days=1)).isoformat()

for key, votes in sector_votes.items():
    stocks[key]["sec"] = votes.most_common(1)[0][0]

# ---------- aligned NAV matrix ----------
dates = sorted({d for s in nav_raw.values() for d in s if d >= NAV_START and d.weekday() < 5})
# keep days on which at least 80% of funds published a NAV (drops stray holiday prints)
dates = [d for d in dates if sum(d in s for s in nav_raw.values()) >= 0.8 * len(nav_raw)]
codes = [f["code"] for f in funds]
matrix = {}
for c in codes:
    s, last, col = nav_raw[c], None, []
    for d in dates:
        if d in s:
            last = s[d]
        col.append(last)  # forward-fill holidays specific to one AMC; None before launch
    matrix[c] = col
nav_out = {"dates": [d.isoformat() for d in dates], "nav": matrix,
           "launch": {c: min(nav_raw[c]).isoformat() for c in codes}}

stock_list = sorted(stocks.items(), key=lambda kv: kv[0])
data = {
    "meta": {
        "built": dt.date.today().isoformat(),
        "nav_last": dates[-1].isoformat(),
        "amfi_list": "Average market cap, six months to 30 Jun 2026 (effective 1 Aug 2026)",
        "benchmark": BENCHMARK_ID, "nifty50": NIFTY50_ID,
        "buckets": BUCKETS,
    },
    "stocks": {k: v for k, v in stock_list},
    "funds": funds,
}
json.dump(data, open(os.path.join(SITE, "data.json"), "w"), separators=(",", ":"))
json.dump(nav_out, open(os.path.join(SITE, "nav.json"), "w"), separators=(",", ":"))

caps = collections.Counter(v["cap"] for v in stocks.values())
print("funds", len(funds), "stocks", len(stocks), caps)
print("unclassified:", [v["n"] for v in stocks.values() if v["cap"] == "Unclassified"][:40])
print("nav days", len(dates), dates[0], dates[-1])
for f in funds:
    tot = sum(w for _, w in f["hold"])
    if abs(tot - 100) > 1.5:
        print("  weight check", f["name"], round(tot, 2))
print("sizes", os.path.getsize(os.path.join(SITE, "data.json")), os.path.getsize(os.path.join(SITE, "nav.json")))
