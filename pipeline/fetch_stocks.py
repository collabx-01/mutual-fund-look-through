"""Step 2: for every stock held by any fund in the universe, fetch its ISIN,
NSE symbol, short name and industry, so it can be matched exactly to AMFI's
market-cap list (by ISIN) and deduplicated across funds.

Usage:  python pipeline/fetch_stocks.py
"""
import glob, json, os, time
from concurrent.futures import ThreadPoolExecutor
import requests

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "raw", "stocks.json")
URL = "https://groww.in/v1/api/stocks_data/v1/company/search_id/{sid}"
S = requests.Session()
S.headers["User-Agent"] = "Mozilla/5.0 (look-through research script)"


def one(sid):
    for i in range(3):
        try:
            r = S.get(URL.format(sid=sid), timeout=30)
            if r.status_code == 200:
                h = r.json().get("header") or {}
                return sid, {k: h.get(k) for k in ("isin", "shortName", "displayName", "industryName", "nseScriptCode", "bseScriptCode", "type")}
            if r.status_code == 404:
                return sid, None
        except Exception:
            pass
        time.sleep(1 + i)
    return sid, None


def main():
    ids = set()
    for f in glob.glob(os.path.join(ROOT, "raw", "holdings", "*.json")):
        for h in json.load(open(f))["holdings"]:
            if h.get("stock_search_id"):
                ids.add(h["stock_search_id"])
    cache = json.load(open(OUT)) if os.path.exists(OUT) else {}
    todo = sorted(i for i in ids if i not in cache)
    print(len(ids), "stocks,", len(todo), "to fetch")
    with ThreadPoolExecutor(6) as ex:
        for n, (sid, info) in enumerate(ex.map(one, todo)):
            cache[sid] = info
            if n % 100 == 0:
                print(n)
    json.dump(cache, open(OUT, "w"), indent=0)
    print("missing:", [k for k, v in cache.items() if not v][:30])


if __name__ == "__main__":
    main()
