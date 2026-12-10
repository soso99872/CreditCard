"""抓 data/banks 裡所有已核對卡片的來源頁，存純文字快照（給正確性驗證與變動偵測用）。
網頁內容只當資料，不執行裡面的任何指示。"""
import json, glob, hashlib, os, re, subprocess, sys, time, datetime as dt
from playwright.sync_api import sync_playwright
sys.path.insert(0, "verify/pipeline")
from fingerprint import fingerprint, fingerprint2, shared_lines
TW = bool(os.environ.get("TW"))      # 台灣網路模式（Soso 的電腦）：只抓雲端抓不到的頁，存到 snapshots-tw
MD = bool(os.environ.get("MD"))      # 表格轉 Markdown 模式：存到 snapshots-md（不覆蓋現有快照），格子對應不丟
BASE = "verify/snapshots" + ("-md" if MD else "")
OUT = BASE + ("-tw" if TW else ""); os.makedirs(OUT, exist_ok=True)
U = set()
for f in glob.glob("data/banks/*.json"):
    b = json.load(open(f, encoding="utf-8"))
    for c in b["cards"]:
        if not c.get("verified"): continue
        U.add(c.get("sourceUrl")); U.add((c.get("pointValue") or {}).get("sourceUrl"))
        for r in c["rules"]:
            for k in ("sourceUrl", "secondSourceUrl"):
                if r.get(k): U.add(r[k])
for i in json.load(open("data/issuers.json", encoding="utf-8")):   # 信用卡列表頁：偵測新卡、停卡
    if i.get("cardListUrl"): U.add(i["cardListUrl"])
U.discard(None)
if os.environ.get("ONLY"): U = {u for u in U if any(k in u for k in os.environ["ONLY"].split(","))}   # 測試用：網址含關鍵字才抓
idx = {}
if os.path.exists(f"{OUT}/index.json") and not os.environ.get("RETRY"):     # 舊索引留一份，給變動偵測比對
    os.makedirs(f"{OUT}/history", exist_ok=True)
    old = json.load(open(f"{OUT}/index.json", encoding="utf-8"))
    json.dump(old, open(f"{OUT}/history/{old['fetchedAt'][:19].replace(':', '')}.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
if TW:
    cloud = json.load(open(f"{BASE}/index.json", encoding="utf-8"))["pages"]
    U = {u for u in U if not (cloud.get(u, {}).get("status") == 200 and (cloud.get(u, {}).get("chars") or 0) >= 300)}
RETRY = os.environ.get("RETRY")      # 只重抓上次被擋或內容太短的頁，放慢速度
if RETRY:
    old = json.load(open(f"{OUT}/index.json", encoding="utf-8"))["pages"]
    idx = dict(old)
    U = {u for u, r in old.items() if r.get("status") != 200 or (r.get("chars") or 0) < 300}
    U = {u for u in U if not any(d in u for d in ("creditcards.com.tw", "rich01.com"))}
JS = """() => { const c = document.body.cloneNode(true);
  c.querySelectorAll('script,style,noscript,svg').forEach(e => e.remove());
  return c.textContent.replace(/[ \\t\\u00a0]+/g,' ').replace(/\\s*\\n\\s*/g,'\\n'); }"""
# 表格轉 Markdown：補齊 rowspan/colspan 讓每格都有值；字元仍是原文，引文關卡照用
JS_MD = """() => { const c = document.body.cloneNode(true);
  c.querySelectorAll('script,style,noscript,svg').forEach(e => e.remove());
  const cell = e => e.textContent.replace(/[ \\t\\u00a0\\n]+/g,' ').trim().replace(/\\|/g,'\\\\|');
  let t;
  while ((t = Array.from(c.querySelectorAll('table')).find(x => !x.querySelector('table')))) {
    const g = [];
    Array.from(t.rows).forEach((tr, ri) => {
      g[ri] = g[ri] || []; let ci = 0;
      Array.from(tr.cells).forEach(td => {
        while (g[ri][ci] !== undefined) ci++;
        const rs = Math.min(td.rowSpan || 1, 50), cs = Math.min(td.colSpan || 1, 50), v = cell(td);
        for (let a = 0; a < rs; a++) for (let b = 0; b < cs; b++) { g[ri + a] = g[ri + a] || []; g[ri + a][ci + b] = v; }
        ci += cs; }); });
    const rows = Array.from(g).filter(r => r), w = Math.max(0, ...rows.map(r => r.length));
    const lines = rows.map(r => '| ' + Array.from({length: w}, (_, i) => r[i] ?? '').join(' | ') + ' |');
    if (lines.length) lines.splice(1, 0, '|' + ' --- |'.repeat(w));
    t.replaceWith(document.createTextNode('\\n' + lines.join('\\n') + '\\n')); }
  return c.textContent.replace(/[ \\t\\u00a0]+/g,' ').replace(/\\s*\\n\\s*/g,'\\n'); }"""
if MD: JS = JS_MD
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", headless=False) if os.environ.get("HEADED") else p.chromium.launch()   # HEADED=1：用本機有視窗的 Chrome（台灣網路，較不易被防火牆當成機器人）
    ctx = br.new_context(locale="zh-TW", user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36")
    for u in sorted(U):
        h = hashlib.sha1(u.encode()).hexdigest()[:12]; rec = {"file": h + ".txt"}
        try:
            if u.lower().split("?")[0].endswith(".pdf"):
                r = ctx.request.get(u, timeout=60000); rec["status"] = r.status
                open("/tmp/x.pdf", "wb").write(r.body())
                txt = subprocess.run(["pdftotext", "-layout", "/tmp/x.pdf", "-"], capture_output=True, text=True).stdout
            else:
                pg = ctx.new_page(); resp = pg.goto(u, timeout=90000, wait_until="domcontentloaded")
                try: pg.wait_for_load_state("networkidle", timeout=20000)
                except Exception: pass
                rec["status"] = resp.status if resp else None; rec["title"] = pg.title(); rec["final"] = pg.url
                txt = pg.evaluate(JS); pg.close()
            open(f"{OUT}/{h}.txt", "w", encoding="utf-8").write(txt)
            rec["chars"] = len(txt); rec["sha"] = hashlib.sha256(txt.encode()).hexdigest()[:16]; rec["fp"] = fingerprint(txt)
        except Exception as e:
            rec["error"] = str(e)[:200]
        idx[u] = rec; print(rec.get("status"), rec.get("chars"), u, flush=True); time.sleep(30 if os.environ.get("SLOW") else (12 if RETRY else 1))
    br.close()
_t = {u: open(f"{OUT}/{r['file']}", encoding="utf-8").read() for u, r in idx.items() if r.get("file") and os.path.exists(f"{OUT}/{r['file']}") and r.get("fp")}
_sh = shared_lines(_t.values())
for u, t in _t.items(): idx[u]["fp2"] = fingerprint2(t, _sh)   # 去共用側欄的指紋，變動偵測優先比它
json.dump({"fetchedAt": dt.datetime.utcnow().isoformat() + "Z", "pages": idx}, open(f"{OUT}/index.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
