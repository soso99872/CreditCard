"""漏抽檢查：快照原文裡每個「數字%」，有沒有出現在 A 或 B 的輸出（規則、引文）。沒出現的列出來人看。
用法：python verify/pipeline/recall.py 2026-12-01"""
import json, re, sys, collections
d = sys.argv[1]; base = f"verify/runs/{d}"
pages = json.load(open(f"{base}/pages.json", encoding="utf-8"))
RATE = re.compile(r"(\d+(?:\.\d+)?)\s*[%％]")
def nums(s): return {m.group(1).rstrip("0").rstrip(".") if "." in m.group(1) else m.group(1) for m in RATE.finditer(s)}
tot = collections.Counter()
for p in pages:
    n = p["n"]; text = open(p["snapshot"], encoding="utf-8").read()
    src = nums(text); got = {}
    for who in "AB":
        try: got[who] = nums(open(f"{base}/{who}/{n}.json", encoding="utf-8").read())
        except FileNotFoundError: got[who] = None
    if got["A"] is None: continue
    both = got["A"] | (got["B"] or set())
    miss = sorted(src - both, key=float); missA = sorted(src - got["A"], key=float)
    tot["pages"] += 1; tot["src"] += len(src); tot["missBoth"] += len(miss)
    print(f"{n:>3} 原文{len(src):>3}個% A漏{len(missA):>3} A+B都漏{len(miss):>3} | {p['page'][:60]} | {miss[:12]}")
print(dict(tot))
