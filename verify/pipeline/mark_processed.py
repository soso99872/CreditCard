"""抽取完成後，把這些頁的最新快照記成「最後成功處理」基準。沒標的頁，detect.py 明天還會再報變動。
用法：python verify/pipeline/mark_processed.py all | <網址> [<網址>…]"""
import json, sys
sys.path.insert(0, "verify/pipeline")
from snapindex import load
P = "verify/snapshots/processed.json"
d = json.load(open(P, encoding="utf-8")); cur = load()
urls = list(cur) if sys.argv[1:] == ["all"] else sys.argv[1:]
n = 0
for u in urls:
    r = cur.get(u)
    if r and r.get("status") == 200: d["pages"][u] = {k: v for k, v in r.items() if k not in ("path", "source")}; n += 1
json.dump(d, open(P, "w", encoding="utf-8"), ensure_ascii=False, indent=1); print(f"標記 {n} 頁")
