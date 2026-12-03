"""黃金資料集候選：從快照列出疑似回饋/優惠句，人只確認「是／不是／漏」。
用法：python verify/pipeline/gold_candidates.py 2026-12-01 1,2,5,8,9"""
import json, re, sys
d, ns = sys.argv[1], {int(x) for x in sys.argv[2].split(",")}
pages = json.load(open(f"verify/runs/{d}/pages.json", encoding="utf-8"))
HIT = re.compile(r"\d+(?:\.\d+)?\s*[%％]|回饋|現金|點數|哩|加碼|折抵|上限|不適用|排除|登錄")
NOISE = re.compile(r"循環|年息|違約|預借現金|逾期|最低應繳|Cookie|隱私")
out = []
for p in pages:
    if p["n"] not in ns: continue
    text = open(p["snapshot"], encoding="utf-8").read()
    seen, k = set(), 0
    out.append(f"\n## 頁 {p['n']}：{p['page']}\n")
    for s in re.split(r"[。\n；;]", text):
        s = s.strip()
        if 8 <= len(s) <= 120 and HIT.search(s) and not NOISE.search(s) and s not in seen:
            seen.add(s); k += 1; out.append(f"- [ ] {s}")
    out.append(f"\n（共 {k} 句）")
open("verify/gold/candidates.md", "w", encoding="utf-8").write("\n".join(out))
print("\n".join(l for l in out if l.startswith("##") or l.startswith("（共")))
