"""Drive the page like a user and fail on any console error."""
import sys, json, subprocess, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
srv = subprocess.Popen([sys.executable, "-m", "http.server", "8766", "--directory", os.path.join(ROOT, "site")], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8)
errs = []
try:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        pg = b.new_page(viewport={"width": 1280, "height": 900})
        pg.on("console", lambda m: errs.append(m.type + ": " + m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errs.append("pageerror: " + str(e)))
        pg.goto("http://localhost:8766/index.html")
        pg.wait_for_function("document.querySelectorAll('#topbars .br').length > 0", timeout=20000)
        h1 = lambda: pg.inner_text("#finding")
        kp = lambda: " | ".join(pg.inner_text("#kpis").split("\n"))
        print("default:", h1()); print("  ", kp())
        for key in ["lookalikes", "core", "smid"]:
            pg.select_option("#preset", key); pg.wait_for_timeout(250)
            print(key + ":", h1()); print("  ", kp())
            print("   top pair:", pg.inner_text("#pairs button:first-child"), "| idea1:", pg.inner_text("#ideas li:first-child")[:150])
        pg.select_option("#preset", "family"); pg.wait_for_timeout(200)
        pg.select_option("#bench", index=1); pg.wait_for_timeout(200); print("nifty50 bench:", kp())
        pg.select_option("#bench", index=0)
        for y in ["1", "5", "3"]:
            pg.click(f"#win button[data-v='{y}']"); pg.wait_for_timeout(150); print(f"window {y}:", pg.inner_text("#risktbl tbody tr:first-child").replace("\n", " ").replace("\t", " | "), "||", pg.inner_text("#risk-note")[:70])
        pg.fill("#q", "bank"); pg.wait_for_timeout(100); print("search bank:", pg.inner_text("#stk-note"))
        pg.fill("#q", ""); pg.click("#capf button[data-v='Small']"); pg.wait_for_timeout(100); print("small:", pg.inner_text("#stk-note"), "| first:", pg.inner_text("#stk tbody tr:first-child").replace("\n", " ")[:80])
        pg.click("#capf button[data-v='all']"); pg.select_option("#sort", "uw"); pg.wait_for_timeout(100); print("underweight first:", pg.inner_text("#stk tbody tr:first-child").replace("\n", " ")[:90])
        pg.select_option("#sort", "w"); pg.click("#stk tbody tr.main:first-child"); pg.wait_for_timeout(100); print("detail:", pg.inner_text("#stk tr.det").replace("\n", " ")[:260])
        pg.click("#more"); pg.wait_for_timeout(200); print("rows after show all:", pg.locator("#stk tbody tr.main").count()); pg.click("#more")
        pg.click("#secmode button[data-v='ind']"); pg.wait_for_timeout(100); print("industries:", pg.inner_text("#secbars").replace("\n", " ")[:160])
        pg.click("#mxmode button[data-v='c']"); pg.wait_for_timeout(100); print("corr row1:", pg.inner_text("#heat tr:nth-child(2)").replace("\n", " "))
        pg.click("#mxmode button[data-v='o']"); pg.click("#heat tr:nth-child(8) td:nth-child(10) button"); pg.wait_for_timeout(100); print("pair:", pg.inner_text("#pair h3"), "|", pg.inner_text("#pair p")[:90])
        # untick a fund, then remove one, then add one
        pg.click("#builder tbody tr:nth-child(4) .on"); pg.wait_for_timeout(200); print("without Nifty 50:", h1())
        pg.click("#builder tbody tr:nth-child(1) .rm"); pg.wait_for_timeout(200); print("after remove:", pg.locator("#builder tbody tr").count(), "rows;", pg.inner_text("#add-l"))
        pg.select_option("#add", "quant-small-cap-fund-direct-plan-growth"); pg.wait_for_timeout(200); print("after add:", pg.locator("#builder tbody tr").count(), "rows;", h1())
        pg.select_option("#builder tbody tr:last-child .mode", "sip"); pg.fill("#builder tbody tr:last-child .amt", "25000"); pg.wait_for_timeout(400)
        print("last row:", pg.inner_text("#builder tbody tr:last-child").replace("\n", " ")[-70:])
        pg.fill("#builder tbody tr:last-child .date", "2026-12-20"); pg.wait_for_timeout(200)
        pg.fill("#builder tbody tr:last-child .date", "2020-01-01"); pg.wait_for_timeout(200); print("early date:", pg.inner_text("#builder tbody tr:last-child .fmeta"))
        # everything off
        for i in range(pg.locator("#builder tbody tr").count()):
            cb = pg.locator("#builder tbody tr .on").nth(i)
            if cb.is_checked(): cb.click()
        pg.wait_for_timeout(200); print("empty:", h1(), "|", pg.inner_text("#lede")[:60])
        pg.locator("#builder tbody tr .on").nth(1).click(); pg.wait_for_timeout(200); print("one fund:", h1(), "| heat:", pg.inner_text("#heat")[:50], "| ideas:", pg.locator("#ideas li").count())
        pg.reload(); pg.wait_for_function("document.querySelector('#finding').textContent.length > 10", timeout=20000); pg.wait_for_timeout(300); print("after reload (state kept):", h1())
        b.close()
finally:
    srv.terminate()
print("ERRORS:", json.dumps(errs, indent=1) if errs else "none")
sys.exit(1 if errs else 0)
