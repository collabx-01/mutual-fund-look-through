"""Check the three ways the page can be opened: plain web page, inside Claude without the analyst, inside Claude with it."""
import sys, json, subprocess, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
srv = subprocess.Popen([sys.executable, "-m", "http.server", "8767", "--directory", os.path.join(ROOT, "site")], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8)
STUBS = {
 "plain web page": "",
 "in Claude, analyst unavailable": "window.claude={use:async()=>null};",
 "in Claude, analyst on": "window.claude={use:async n=>{if(n==='sample'){const f=async(i,o)=>{o&&o.onText&&o.onText({text:'## Heading\\n- ok',delta:''});return{text:'## Heading\\n- ok',truncated:false}};f.limits=async()=>({tools:{maxCount:8}});return f} if(n==='downloads')return{save:async r=>{window.__saved=r.filename+':'+r.data.length;return{status:'saved'}}};return null}};",
}
errs = []
try:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        for name, stub in STUBS.items():
            pg = b.new_page(viewport={"width": 1280, "height": 900}, accept_downloads=True)
            pg.on("console", lambda m: errs.append(name + " " + m.type + ": " + m.text) if m.type == "error" else None)
            pg.on("pageerror", lambda e: errs.append(name + " pageerror: " + str(e)))
            if stub: pg.add_init_script(stub)
            pg.goto("http://localhost:8767/index.html")
            pg.wait_for_function("document.querySelectorAll('#topbars .br').length > 0", timeout=20000); pg.wait_for_timeout(600)
            print("==", name)
            print("   csv button:", pg.inner_text("#csv"), "| analyst button disabled:", pg.is_disabled("#ai-go"), "| note shown:", pg.is_visible("#ai-off"))
            if pg.is_visible("#ai-off"): print("   note:", pg.inner_text("#ai-off"))
            if not stub:
                with pg.expect_download(timeout=5000) as d: pg.click("#csv")
                path = d.value.path(); txt = open(path).read()
                print("   downloaded:", d.value.suggested_filename, len(txt.splitlines()), "lines |", txt.splitlines()[0][:70], "|", txt.splitlines()[1][:80])
            elif "downloads" in stub:
                pg.click("#csv"); pg.wait_for_timeout(200); print("   saved through Claude:", pg.evaluate("window.__saved"))
                pg.click("#ai-go"); pg.wait_for_timeout(300); print("   diagnosis:", pg.inner_text("#ai-out").replace("\n", " | "), "||", pg.inner_text("#ai-note"))
            print("   method:", pg.inner_text("#method-body").split("How it is built")[1].strip()[:120])
            pg.close()
        b.close()
finally:
    srv.terminate()
print("ERRORS:", json.dumps(errs, indent=1) if errs else "none")
