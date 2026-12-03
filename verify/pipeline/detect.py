"""變動偵測：跟上一次快照比，列出內容變了的頁、抓不到的頁、快到期的規則。只輸出清單，不改資料。
用法：python verify/pipeline/detect.py [到期提醒天數，預設 30]"""
import json, glob, os, sys, datetime as dt
sys.path.insert(0, "verify/pipeline")
from snapindex import load
ok0 = lambda r: r and r.get("status") == 200
S = "verify/snapshots"; DAYS = int(sys.argv[1]) if len(sys.argv) > 1 else 30
cur = {"fetchedAt": json.load(open(f"{S}/index.json", encoding="utf-8"))["fetchedAt"], "pages": load()}
hist = sorted(glob.glob(f"{S}/history/*.json"))
prev = json.load(open(hist[-1], encoding="utf-8"))["pages"] if hist else {}
for h in sorted(glob.glob("verify/snapshots-tw/history/*.json"))[-1:]:   # 台灣那份的上一次
    for u, r in json.load(open(h, encoding="utf-8"))["pages"].items():
        if not (prev.get(u, {}).get("status") == 200): prev[u] = r
if os.path.exists(f"{S}/processed.json"):   # 比「最後成功處理」的版本，不是「上次抓取」：抽取失敗或沒做，變動明天還會再報
    proc = json.load(open(f"{S}/processed.json", encoding="utf-8"))["pages"]
    for u, r in proc.items():
        if ok0(r): prev[u] = r
today = dt.date.fromisoformat(cur["fetchedAt"][:10])
ok = lambda r: r and r.get("status") == 200 and (r.get("chars") or 0) >= 300
uses = {}                                           # 網址 → 用到它的卡與規則
for f in glob.glob("data/banks/*.json"):
    b = json.load(open(f, encoding="utf-8"))
    for i in json.load(open("data/issuers.json", encoding="utf-8")):
        if i["id"] == b["bankId"] and i.get("cardListUrl"): uses.setdefault(i["cardListUrl"], []).append(f"{b['bankId']}:卡片列表")
    for c in b["cards"]:
        if not c.get("verified"): continue
        for r in c["rules"]:
            uses.setdefault(r.get("sourceUrl"), []).append(r["id"])
changed, blocked, expiring, minor, shrunk = [], [], [], [], []
for u, r in cur["pages"].items():
    p = prev.get(u)
    if ok(r) and p and ok(p) and (p.get("chars") or 0) >= 1000 and r["chars"] < p["chars"] * 0.7:   # 字數驟降：改版後內容可能被藏起來，關卡只查抽到的、不查漏的
        shrunk.append({"url": u, "was": p["chars"], "now": r["chars"], "uses": len(uses.get(u, []))})
    if not ok(r): blocked.append({"url": u, "status": r.get("status"), "chars": r.get("chars"), "rules": len(uses.get(u, []))})
    elif p and ok(p) and ((p["fp2"] != r["fp2"]) if p.get("fp2") and r.get("fp2") else (p["fp"] != r["fp"]) if p.get("fp") and r.get("fp") else (p.get("sha") != r.get("sha"))):
        # 兩邊都有指紋才比指紋（只看跟回饋有關的句子）；舊快照沒指紋就退回比全文雜湊，不拿指紋去比雜湊（2026-11-05 誤報 93 頁的原因）
        changed.append({"url": u, "file": r["path"], "uses": uses.get(u, []), "kind": "回饋相關句子變了" if r.get("fp") and p.get("fp") else "整頁內容變了"})
    elif p and ok(p) and p.get("sha") != r.get("sha"):
        minor.append({"url": u, "uses": len(uses.get(u, []))})
for f in glob.glob("data/banks/*.json"):
    b = json.load(open(f, encoding="utf-8"))
    for c in b["cards"]:
        if not c.get("verified"): continue
        for r in c["rules"]:
            v = r.get("validTo")
            if v and 0 <= (dt.date.fromisoformat(v) - today).days <= DAYS:
                expiring.append({"rule": r["id"], "card": c["id"], "validTo": v, "url": r.get("sourceUrl")})
chg_urls = {c["url"] for c in changed}               # 到期規則的來源頁剛好變了＝銀行可能已公布新年度回饋，優先重抽
renewal = [e for e in expiring if e["url"] in chg_urls]
out = {"date": str(today), "renewalLikely": renewal, "compared": hist[-1] if hist else None, "changed": changed, "blocked": blocked, "expiring": expiring, "minor": minor, "shrunk": shrunk,
       "summary": {"pages": len(cur["pages"]), "changed": len(changed), "blocked": len(blocked), "expiringRules": len(expiring), "minor": len(minor), "shrunk": len(shrunk), "renewalLikely": len(renewal)}}
os.makedirs("verify/changes", exist_ok=True)
json.dump(out, open(f"verify/changes/{today}.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
json.dump(out, open("verify/changes/latest.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(json.dumps(out["summary"], ensure_ascii=False))
