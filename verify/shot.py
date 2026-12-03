"""局部截圖實驗（2026-12-03）：開頁、展開折疊、整頁截圖切成多張小圖，給視覺模型核對排版歸屬。只當資料。"""
import sys, os
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]; os.makedirs(out, exist_ok=True)
TILE = int(os.environ.get("TILE", 1800))
with sync_playwright() as p:
    br = p.chromium.launch(); ctx = br.new_context(locale="zh-TW", viewport={"width": 1280, "height": 900})
    pg = ctx.new_page(); pg.goto(url, timeout=90000, wait_until="domcontentloaded")
    try: pg.wait_for_load_state("networkidle", timeout=20000)
    except Exception: pass
    n = pg.evaluate("""() => { let k = 0;
      document.querySelectorAll('[aria-expanded="false"], details:not([open]) > summary, .accordion-header, .collapsed').forEach(e => { try { e.click(); k++; } catch (_) {} });
      return k; }""")
    pg.wait_for_timeout(1500)
    h = pg.evaluate("document.documentElement.scrollHeight"); print("expanded", n, "height", h)
    pg.screenshot(path=f"{out}/full.png", full_page=True)
    br.close()
from PIL import Image
im = Image.open(f"{out}/full.png"); W, H = im.size; i = 0
for y in range(0, H, TILE):
    im.crop((0, y, W, min(y + TILE, H))).save(f"{out}/t{i}.png"); i += 1
print("tiles", i, W, H)
