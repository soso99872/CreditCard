// 結果頁方向 A（sprint 018 第 14 段）：把四段條件（condition-plain.mjs）再分成
// 「要先符合」（門檻、設定）與「這家店要注意」（只挑跟這次店家、類別有關的那句）。
//
// 判斷規則（寧可不顯示，不亂猜）：
// 1. 範圍句＝開頭是一串店名或類別名，接「限／僅限／不含／不包含／排除」，例如「餐飲不含百貨公司…」「愛買、萬家福僅限賣場內…」。
//    開頭每個詞都要認得出是類別名、類別關鍵字或商家名，才算範圍句；認不出就當一般條件留在「要先符合」。
// 2. 範圍句開頭有這次的店名、類別或上層類別（星巴克→咖啡→餐飲）才放進「這家店要注意」，其他範圍句（旅遊限…）兩邊都不放。
// 3. 「不算回饋」的句子，寫到這次的店名或類別詞才放進「這家店要注意」（句子沒寫「不算」就補「不算回饋：」）；沒寫到就不放（例如「分期交易不適用」）。
// 4. 「行業代碼 5411」這種代碼使用者看不懂，拿掉。

const SCOPE = /^([^，。；：（）]{1,24}?)(僅限|限|不含|不包含|排除)/;
const SPLIT = /[、／/]|及|與/;

// 句子本身就講了「不算」，不用再加「不算回饋：」
const SAYS_NOT = /不算|不適用|不列入|不含|不回饋|不計/;

const norm = (s) => String(s).trim().toLowerCase();

/**
 * 這次查詢的店家脈絡：relevant＝這次的店名、別名、類別與上層類別的名稱和關鍵字；known＝所有類別與商家的名字（認範圍句用）。
 * @param {{ match: object, categories: Array, categoryKeywords: object, merchants: Array }} data
 */
export function storeContext({ match, categories = [], categoryKeywords = {}, merchants = [] }) {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const words = (c) => [c.name, ...(categoryKeywords[c.id] || [])];
  const known = new Set();
  for (const c of categories) words(c).forEach((w) => known.add(norm(w)));
  for (const m of merchants) [m.name, ...(m.aliases || [])].forEach((w) => known.add(norm(w)));

  const relevant = new Set();
  if (match?.merchantName) relevant.add(norm(match.merchantName));
  const merchant = match?.merchantId && merchants.find((m) => m.id === match.merchantId);
  if (merchant) [merchant.name, ...(merchant.aliases || [])].forEach((w) => relevant.add(norm(w)));
  for (let c = byId.get(match?.categoryId), n = 0; c && n < 6; c = byId.get(c.parent), n++) words(c).forEach((w) => relevant.add(norm(w)));
  return { known: [...known], relevant: [...relevant] };
}

// 兩個詞算同一個：一樣，或至少 2 個字且一邊是另一邊的開頭（「旅遊」對「旅遊住宿」）
const same = (a, b) => a === b || (Math.min(a.length, b.length) >= 2 && (a.startsWith(b) || b.startsWith(a)));

/** 範圍句的開頭詞；不是範圍句（或開頭有認不出的詞）回傳 null。 */
export function scopeHead(line, known) {
  const m = SCOPE.exec(line);
  if (!m) return null;
  const tokens = m[1].split(SPLIT).map(norm).filter(Boolean);
  if (!tokens.length || !tokens.every((t) => known.some((k) => same(t, k)))) return null;
  return tokens;
}

const mentions = (line, relevant) => relevant.some((w) => w.length >= 2 && norm(line).includes(w));

/**
 * @param {{ todo: string[], exclude: string[] }} plain condition-plain.mjs 的輸出
 * @param {{ known: string[], relevant: string[] }} ctx storeContext 的輸出
 * @returns {{ need: string[], store: string[] }} need＝要先符合／要設定的；store＝這家店要注意
 */
export function splitNotes(plain, ctx) {
  const need = [];
  const store = [];
  for (const line of plain.todo || []) {
    const head = scopeHead(line, ctx.known);
    if (!head) need.push(tidyNeed(line));
    else if (head.some((t) => ctx.relevant.some((w) => same(t, w)))) store.push(line);
  }
  for (const line of plain.exclude || []) if (mentions(line, ctx.relevant)) store.push(SAYS_NOT.test(line) ? line : `不算回饋：${line}`);
  return { need, store: store.map((s) => s.replace(/行業代碼\s*\d+\s*/g, "")) };
}

/** 門檻句改順一點：「為鑽石會員（會員點數3,000點以上…）」→「鑽石會員：會員點數3,000點以上…」。 */
export function tidyNeed(line) {
  const s = line.replace(/^為/, "");
  const m = /^([^（]{2,16})（(.+)）$/.exec(s);
  return m ? `${m[1]}：${m[2]}` : s;
}

/**
 * 右欄每張卡的一行條件。
 * @param {string[]} need splitNotes 的 need
 * @param {boolean} gated 推薦紀錄 group === "gated"
 * @param {string} fallback 門檻細節都被濾掉時用的（result-list.mjs needText，例如「需要：資產門檻」）
 * @returns {{ kind: "need" | "easy", text: string }}
 */
export function needLine(need, gated, fallback = "") {
  if (gated) return { kind: "need", text: need.length ? `要先符合：${need.join("；")}` : fallback || "要先符合條件" };
  return { kind: "easy", text: need.length ? `不用門檻：${need.join("；")}` : "不用門檻，直接刷" };
}
