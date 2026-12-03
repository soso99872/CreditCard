"""活動到期檢查：A 輸出每條規則的 validTo，列出已到期與 N 天內到期的。
用法：python verify/pipeline/expiry.py 2026-12-01 [天數=45] [基準日=今天]"""
import json, sys, glob, datetime, collections
d = sys.argv[1]; days = int(sys.argv[2]) if len(sys.argv) > 2 else 45
today = datetime.date.fromisoformat(sys.argv[3]) if len(sys.argv) > 3 else datetime.date.today()
pages = json.load(open(f"verify/runs/{d}/pages.json", encoding="utf-8"))
byn = {p["n"]: p["page"] for p in pages}
rows = []; tot = collections.Counter()
for f in sorted(glob.glob(f"verify/runs/{d}/A/*.json")):
    n = int(f.split("/")[-1].split("\\")[-1][:-5]) if f.split("/")[-1][:-5].isdigit() else f
    j = json.load(open(f, encoding="utf-8"))
    for c in j.get("cards", []):
        for r in c.get("rules", []):
            tot["rules"] += 1; v = r.get("validTo")
            if not v: tot["無期限"] += 1; continue
            try: dt = datetime.date.fromisoformat(v)
            except ValueError: tot["格式怪"] += 1; rows.append((v, "?", c.get("cardId"), r)); continue
            left = (dt - today).days
            if left < 0: tot["已到期"] += 1; rows.append((v, left, c.get("cardId"), r))
            elif left <= days: tot[f"{days}天內到期"] += 1; rows.append((v, left, c.get("cardId"), r))
for v, left, card, r in sorted(rows, key=lambda x: str(x[0])):
    print(f"{v} ({left:>4}天) {card} [{r.get('plan','')}] {r.get('rate')}% {str(r.get('rawReward',''))[:40]}")
print(dict(tot), "基準日", today)
