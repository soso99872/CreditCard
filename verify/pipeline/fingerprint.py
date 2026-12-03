"""頁面指紋：只看「跟回饋有關的句子」（有數字加 %、元、點、日期的行），排序去重後算雜湊。
倒數計時、輪播順序、cookie 提示這類跟回饋無關的變動不會改變指紋。"""
import hashlib, re, unicodedata
REL = re.compile(r"\d+(?:\.\d+)?\s*(?:%|％|元|點|倍|日圓|円)|\d{2,4}\s*[/年.]\s*\d{1,2}\s*[/月.]\s*\d{1,2}")
NOISE = re.compile(r"cookie|Cookie|隱私|隐私|倒數|剩餘|天\s*$")
def relevant(text):
    t = unicodedata.normalize("NFKC", text)
    return sorted({re.sub(r"\s+", "", l) for l in t.splitlines() if REL.search(l) and not NOISE.search(l)})
def fingerprint(text):
    return hashlib.sha256("\n".join(relevant(text)).encode()).hexdigest()[:16]

NUM = re.compile(r"\d+(?:\.\d+)?")
# 條件詞：沒有數字的限制（不適用、排除、需登錄…）也是會改推薦結果的變動（2026-12-03 評審指出 fp2 會漏）
COND = re.compile(r"不再|不適用|不得|不含|不包含|不計|排除|除外|僅限|限定|需登錄|須登錄|登錄|取消|停止|終止|暫停|調降|調整|上限|門檻|併用|正卡|第三方")
def prefix(l): return l[:20]
def line_key(l):
    """句子頭 20 字加數字加條件詞：尾巴黏到旁邊廣告文字、數字和條件詞沒變時，key 不變"""
    return prefix(l) + "|" + ",".join(NUM.findall(l)) + "|" + ",".join(sorted(set(COND.findall(l))))
def relevant2(text):
    """fp2 專用：除了有數字的句子，也留有條件詞的句子（fp1 的 relevant 不動，免得舊指紋全部失效）"""
    t = unicodedata.normalize("NFKC", text)
    return sorted({re.sub(r"\s+", "", l) for l in t.splitlines() if (REL.search(l) or COND.search(l)) and not NOISE.search(l)})
def fingerprint2(text, shared):
    """fp2：去掉很多頁共用的句子（側欄、相關文章輪播），其餘句子用 line_key 算雜湊。
    共用以句子前 20 字認，因為輪播文字會黏在正文句尾，整句比對認不出來。"""
    return hashlib.sha256("\n".join(sorted({line_key(l) for l in relevant2(text) if prefix(l) not in shared})).encode()).hexdigest()[:16]
def shared_lines(texts, min_pages=4):
    from collections import Counter
    c = Counter(p for t in texts for p in {prefix(l) for l in relevant2(t)})
    return {p for p, n in c.items() if n >= min_pages}
