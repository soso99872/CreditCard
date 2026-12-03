"""量變動頁的雜訊：比對新舊快照裡「回饋相關句子」差在哪，分成 只有日期／有回饋數字 兩類。
用法：python verify/pipeline/noise.py 2026-12-03   （舊快照從 git 取，新快照用工作目錄）"""
import json, re, subprocess, sys
sys.path.insert(0, "verify/pipeline")
from fingerprint import relevant
date = sys.argv[1]
ch = json.load(open(f"verify/changes/{date}.json", encoding="utf-8"))
def old_text(path):
    # 該檔在今天快照 commit 的前一版
    cs = subprocess.run(["git", "log", "--format=%h", "-2", "--", path], capture_output=True, text=True).stdout.split()
    if len(cs) < 2: return None
    return subprocess.run(["git", "show", f"{cs[1]}:{path}"], capture_output=True, text=True, encoding="utf-8").stdout
DATE = re.compile(r"\d{2,4}\s*[/年.]\s*\d{1,2}\s*[/月.]\s*\d{1,2}日?")
RATE = re.compile(r"\d+(?:\.\d+)?\s*(?:%|％|倍|點)")
out = {"date_only": 0, "rate": 0, "no_old": 0}
for c in ch["changed"]:
    new = relevant(open(c["file"], encoding="utf-8").read()); o = old_text(c["file"])
    if o is None: out["no_old"] += 1; continue
    old = relevant(o); a, b = set(old) - set(new), set(new) - set(old)
    strip = lambda s: DATE.sub("", s)
    kind = "rate" if any(RATE.search(strip(x)) for x in a | b) else "date_only"
    out[kind] += 1
    print(kind, len(a), len(b), c["url"][:70], "| 舊:", (sorted(a) or [""])[0][:50], "| 新:", (sorted(b) or [""])[0][:50])
print(out)
