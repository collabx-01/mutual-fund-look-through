"""Open the local page in headless Chrome, report console errors, and take screenshots."""
import sys, json, subprocess, time, os
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
port = 8765
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--directory", os.path.join(ROOT, "site")], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8)
width = int(sys.argv[1]) if len(sys.argv) > 1 else 1280
theme = sys.argv[2] if len(sys.argv) > 2 else "light"
stub = len(sys.argv) > 3 and sys.argv[3] == "stub"
try:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        pg = b.new_page(viewport={"width": width, "height": 900}, color_scheme=theme)
        errs = []
        pg.on("console", lambda m: errs.append(m.type + ": " + m.text) if m.type in ("error", "warning") else None)
        pg.on("pageerror", lambda e: errs.append("pageerror: " + str(e)))
        if stub:
            pg.add_init_script("""window.claude={use:async n=>{ if(n==='sample'){const f=async(input,o)=>{const t='## What is actually owned\\n- **Stub** answer for layout.\\n- Second bullet with 6.4%.\\n## Where the funds repeat each other\\n- Bullet.';
              let extra='';
              if(o&&o.tools){ for(const tool of o.tools){ try{ const arg={find_stock:{query:'hdfc bank'},pair_overlap:{fund_a:'icici large cap',fund_b:'uti nifty 50'},remove_fund:{fund:'nifty 50'},sector_detail:{sector:'banks'}}[tool.name]; extra+='\\n- '+tool.name+': '+JSON.stringify(await tool.execute(arg,{})).slice(0,260);}catch(e){extra+='\\n- '+tool.name+' ERROR '+e.message;} } }
              o&&o.onText&&o.onText({text:t+extra,delta:t+extra});return{text:t+extra,truncated:false,modelTierApplied:'default'}}; f.limits=async()=>({maxPromptBytes:262144,tools:{maxCount:8}}); return f;} return null;}};""")
        pg.goto(f"http://localhost:{port}/index.html")
        pg.wait_for_function("document.querySelectorAll('#topbars .br').length > 0", timeout=20000)
        pg.wait_for_timeout(1200)
        if stub:
            pg.click("#ai-go"); pg.wait_for_timeout(400)
            pg.click("#qs button"); pg.wait_for_timeout(800)
        h = pg.evaluate("document.documentElement.scrollHeight")
        ow = pg.evaluate("document.documentElement.scrollWidth")
        print("height", h, "scrollWidth", ow, "viewport", width)
        pg.screenshot(path=os.path.join(ROOT, "shots", f"full_{width}_{theme}.png"), full_page=True)
        print("errors:", json.dumps(errs, indent=1) if errs else "none")
        if stub:
            print("chat:", pg.inner_text("#chat")[:1800])
        b.close()
finally:
    srv.terminate()
