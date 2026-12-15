import sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8899/index.html"
OUT_HOME = sys.argv[2] if len(sys.argv) > 2 else "/workspace/downloads/damoajob_yt_home.png"
OUT_TAB = sys.argv[3] if len(sys.argv) > 3 else "/workspace/downloads/damoajob_yt_tab.png"

with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": 390, "height": 844},
                        device_scale_factor=2, is_mobile=True, has_touch=True,
                        user_agent="Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36")
    pg = ctx.new_page()
    msgs = []
    pg.on("console", lambda m: msgs.append(m.type + ": " + m.text))
    pg.on("pageerror", lambda e: msgs.append("pageerror: " + str(e)))
    pg.goto(BASE + "?v=20261215c", wait_until="networkidle")
    pg.wait_for_timeout(900)
    # 홈
    pg.evaluate("location.hash = '#home'")
    pg.wait_for_timeout(500)
    pg.screenshot(path=OUT_HOME)
    # 유튜브 탭
    pg.evaluate("document.querySelector('[data-go=\"youtube\"]').click()")
    pg.wait_for_timeout(900)
    pg.screenshot(path=OUT_TAB)
    # 상태 점검
    info = pg.evaluate("""() => {
      const tab = document.querySelector('#view-youtube');
      const cards = tab ? tab.querySelectorAll('.yt-card').length : -1;
      const sum = document.getElementById('ytSummary');
      const meta = document.querySelector('[data-yt-meta]');
      const stamp = document.getElementById('ytStamp');
      const home = document.querySelector('.sh-big-youtube');
      return {
        cards,
        sumExists: !!sum,
        metaExists: !!meta,
        stampText: stamp ? stamp.textContent : null,
        homeText: home ? home.innerText.replace(/\\n/g, ' | ') : null,
        dataReady: document.getElementById('ytChannels').getAttribute('data-ready'),
        swVersion: null
      };
    }""")
    print(info)
    print("CONSOLE:", msgs)
    b.close()
