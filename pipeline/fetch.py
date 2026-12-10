"""Step 1: resolve the fund universe and download raw data.

  - Groww scheme API   -> full monthly portfolio (every holding, weight, sector),
                          expense ratio, AUM, benchmark, fund manager, category
  - mfapi.in (AMFI)    -> full daily NAV history per AMFI scheme code
  - AMFI               -> average market-cap list used for large / mid / small

Raw responses are cached in raw/ so the build step is reproducible offline.
Usage:  python pipeline/fetch.py
"""
import json, os, re, sys, time
import requests

sys.path.insert(0, os.path.dirname(__file__))
from universe import UNIVERSE

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "raw")
S = requests.Session()
S.headers["User-Agent"] = "Mozilla/5.0 (look-through research script)"

SEARCH = "https://groww.in/v1/api/search/v1/entity?app=false&entity_type=scheme&page=0&q={q}&size=10"
SCHEME = "https://groww.in/v1/api/data/mf/web/v4/scheme/search/{sid}"
NAV = "https://api.mfapi.in/mf/{code}"


def get_json(url, tries=3):
    for i in range(tries):
        try:
            r = S.get(url, timeout=30)
            if r.status_code == 200:
                return r.json()
        except Exception as e:  # network hiccup
            print("  retry", i, e)
        time.sleep(1.5 * (i + 1))
    raise RuntimeError(f"failed: {url}")


AMFI_LIST = "https://portal.amfiindia.com/spages/AverageMarketCapitalization30Jun2026.xlsx"


def main():
    os.makedirs(os.path.join(RAW, "holdings"), exist_ok=True); os.makedirs(os.path.join(RAW, "nav"), exist_ok=True)
    amfi = os.path.join(RAW, os.path.basename(AMFI_LIST))
    if not os.path.exists(amfi):                      # AMFI's half-yearly large / mid / small-cap list
        open(amfi, "wb").write(S.get(AMFI_LIST, timeout=60).content)
    out = []
    for name, cat, cands in UNIVERSE:
        data = sid = None
        for c in cands:
            path = os.path.join(RAW, "holdings", c + ".json")
            if os.path.exists(path):
                data = json.load(open(path)); sid = c; break
            try:
                d = get_json(SCHEME.format(sid=c), tries=2)
            except RuntimeError:
                continue
            if d.get("holdings"):
                json.dump(d, open(path, "w")); data = d; sid = c; break
        if not data:
            print("NO DATA:", name); continue
        code = str(data.get("scheme_code"))
        npath = os.path.join(RAW, "nav", code + ".json")
        if not os.path.exists(npath):
            json.dump(get_json(NAV.format(code=code)), open(npath, "w"))
            time.sleep(0.3)
        nav = json.load(open(npath))
        print(f"{cat:16s} {name[:44]:44s} {code:7s} h={len(data['holdings']):4d} pdate={data['holdings'][0]['portfolio_date'][:10]} navs={len(nav.get('data',[]))} | {data.get('scheme_name','')[:50]}")
        out.append({"name": name, "category": cat, "search_id": sid, "scheme_code": code})
        time.sleep(0.3)
    json.dump(out, open(os.path.join(RAW, "resolved.json"), "w"), indent=1)
    print(len(out), "funds resolved")


if __name__ == "__main__":
    main()
