// 條件四段式（sprint 018）：把一條規則改寫成給使用者看的四段——回饋怎麼來／要做的事／上限／不算回饋。
// 資料檔不改：結構欄位（rate、baseRate、cap、subCaps、conditionTags）用算的，conditions 原文分類後挑能確定的句子；
// 句子裡有內部用語（資料來源、本站怎麼算、認定方式）就整句不顯示，寧可少一段，不露原始資料文字。
// 誠品、滙豐 Live+ 幾條照設計圖 2a 手寫（HAND）。

import { conditionKind, visibleCondition } from "./condition-kind.mjs";

const PERIOD = { month: "每月", quarter: "每季", "billing-cycle": "每期帳單", campaign: "活動期間", year: "每年", "per-transaction": "每筆" };
const TAG_BONUS = { autopay: "自動扣繳加碼", ebill: "電子帳單加碼", register: "登錄加碼", plan: "切換方案加碼", newcard: "新戶加碼" };

// 看到這些字就是內部資料用語，整句不上畫面
const INTERNAL = /MCC|本條|保守|第三方(稱|整理|資料|文章|來源|表格|說法)|待確認|不一致|未收錄|取自|原文|認定|官方提醒|核對|推測|資料|本站|sourceNote/i;
// 講「哪些不算」的句子，句尾或句中寫法多，conditionKind 會當成要做的事
const NOT_COUNTED = /不適用$|不列入|不列於|不計點數|不計回饋|不回饋|不計入/;

const num = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const pct = (n) => `${Math.round(n * 1000) / 1000}%`;

/**
 * 要刷多少元，回饋差額才到 twd 元（到頂、划算門檻共用）：無條件進位到百元，全站同一種寫法（142,857.1 → 142,900）。
 * 進位而不四捨五入：划算門檻寫低了會讓人刷到門檻還虧。
 */
export const spendFor = (twd, ratePct) => Math.ceil(twd / (ratePct / 100) / 100 - 1e-9) * 100;

const HAND = {
  "kgi-eslite-autodebit": {
    how: "基本 0.3% ＋ 自動扣繳加碼 2%",
    todo: ["卡費設定用凱基銀行帳戶自動扣繳"],
    cap: ["加碼每月最多 400 點，約刷 20,000 元就到頂"],
    exclude: ["繳保費"],
  },
  "hsbc-liveplus-general-autopay": {
    how: "基本 0.88% ＋ 自動扣繳加碼 1%",
    todo: ["卡費設定用滙豐帳戶自動扣繳"],
    cap: ["加碼每月最多 200 點，約刷 20,000 元就到頂"],
    exclude: ["歐盟、英國的實體店"],
  },
  "hsbc-liveplus-triple-channels": {
    how: "基本 0.88% ＋ 餐廳、購物、娛樂加碼 3%",
    todo: ["結帳直接刷卡；綁 LINE Pay、街口付款只有 0.88%"],
    cap: ["加碼每月最多 888 點，約刷 29,600 元就到頂"],
    exclude: ["外送平台（foodpanda、Uber Eats）", "歐盟、英國的實體店"],
  },
  "hsbc-liveplus-triple-channels-autopay": {
    how: "基本 0.88% ＋ 餐廳、購物、娛樂加碼 3% ＋ 自動扣繳加碼 1%",
    todo: ["卡費設定用滙豐帳戶自動扣繳", "結帳直接刷卡；綁 LINE Pay、街口付款只有 0.88%"],
    cap: ["購物加碼每月最多 888 點，約刷 29,600 元就到頂", "自動扣繳加碼每月最多 200 點，約刷 20,000 元就到頂"],
    exclude: ["外送平台（foodpanda、Uber Eats）", "歐盟、英國的實體店"],
  },
};

function howText(rule) {
  if (!rule.baseRate) return `回饋 ${pct(rule.rate)}`;
  const bonus = rule.rate - rule.baseRate;
  const tags = rule.conditionTags || [];
  const label = tags.length === 1 && TAG_BONUS[tags[0]] && !rule.subCaps?.length ? TAG_BONUS[tags[0]] : "加碼"; // 條件不只一類就不猜是哪一類加碼
  return `基本 ${pct(rule.baseRate)} ＋ ${label} ${pct(bonus)}`;
}

function capLine(cap, bonusRate, twdPerPoint, prefix) {
  const period = PERIOD[cap.period];
  if (!period || !(cap.amount > 0)) return null;
  const unit = cap.unit === "point" ? "點" : "元";
  const head = `${prefix}${period}最多 ${num(cap.amount)} ${unit}`;
  if (!(bonusRate > 0)) return head;
  const twd = cap.unit === "point" ? cap.amount * twdPerPoint : cap.amount;
  return `${head}，約刷 ${num(spendFor(twd, bonusRate))} 元就到頂`;
}

function capLines(rule, twdPerPoint) {
  if (!rule.cap) return [];
  const base = rule.baseRate ?? 0;
  const prefix = rule.baseRate ? "加碼" : "";
  if (!rule.subCaps?.length) return [capLine(rule.cap, rule.rate - base, twdPerPoint, prefix)].filter(Boolean);
  // 加碼裡各段有自己的上限：每段一行，單位不同就不換算
  return rule.subCaps
    .map((s) => (s.cap.unit === rule.cap.unit ? capLine(s.cap, s.rate, twdPerPoint, `加碼 ${pct(s.rate)} `) : null))
    .filter(Boolean);
}

/**
 * 「為什麼是 X%」那一行：有基本＋加碼組成或有上限才有內容；只剩「回饋 X%」等於重講大字，回空字串（老闆 2026-12-08）。
 * @param {{how:string, cap:string[]}} plain plainConditions 的結果
 */
export function whyText(plain) {
  return [mixText(plain), ...(plain?.cap || [])].filter(Boolean).join("；");
}

/** 回饋組成（「基本 1% ＋ 加碼 2%」）；沒有組成、只剩「回饋 X%」回空字串。 */
export const mixText = (plain) => (/^回饋 /.test(plain?.how || "") ? "" : plain?.how || "");

const clean = (s) => visibleCondition(s).replace(/（[^）]*(官方|來源)[^）]*）/g, "").trim();

/**
 * @param {object} rule 卡片規則（data/banks/*.json 的 rules 一筆）
 * @param {object} [card] 卡片（取 pointValue.twdPerPoint 換算點數上限）
 * @returns {{ how: string, todo: string[], cap: string[], exclude: string[] }} 空陣列＝那段不顯示
 */
export function plainConditions(rule, card) {
  if (HAND[rule.id]) return structuredClone(HAND[rule.id]);
  const twdPerPoint = card?.pointValue?.twdPerPoint ?? 1;
  const todo = [];
  const exclude = [];
  for (const raw of rule.conditions || []) {
    const s = clean(raw);
    if (!s || INTERNAL.test(s) || /上限|可刷|計算$/.test(s)) continue; // 上限由結構欄位算，原文的上限句不重複放
    const kind = NOT_COUNTED.test(s) ? "exclude" : conditionKind(s);
    if (kind === "exclude") exclude.push(s.replace(/^(不含|排除|不適用|不回饋|不計(點數|回饋)[：:])/, "").trim() || s);
    else if (kind === "required") todo.push(s.replace(/^[需須]於?/, "").trim());
    else if (kind === "downgrade") todo.push(s);
  }
  return { how: howText(rule), todo, cap: capLines(rule, twdPerPoint), exclude };
}
