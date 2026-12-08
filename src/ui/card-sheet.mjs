// 看卡彈窗（sprint 018 第 23 段，老闆 2026-12-08：A 的置中對話框＋B 的三個頁籤，第一頁就看到回饋、怎麼拿、限制）。
// 全站點卡都開這一個：我的卡、找卡結果、攻略。純函式在上（測試用），DOM 在下。
// 資料只取規則結構欄位與 plainConditions 濾過的句子；算不出、拿不準的段落整段不出現，不猜。

import { isRuleActive } from "../engine/index.mjs";
import { plainConditions } from "./condition-plain.mjs";
import { TAG_TEXT } from "./result-list.mjs";

const pct = (n) => `${Math.round(n * 1000) / 1000}%`;
const BIRTHDAY = /慶生|生日當月/;
const planBase = (plan) => (plan || "").replace(/\s*level\s*\d+$/i, "").trim();

/** 回饋率顯示：範圍寫「2%～3.3%」，同值只寫一個。 */
export function rateRange(min, max) {
  return min === max ? pct(max) : `${pct(min)}～${pct(max)}`;
}

function scopeNames(rules, categoryNames) {
  const names = [];
  for (const r of rules) {
    const list = r.scope?.type === "merchant" ? r.scope.merchants : r.scope?.type === "category" ? (r.scope.categories || []).map((id) => categoryNames?.[id]) : [];
    for (const n of list || []) if (n && !names.includes(n)) names.push(n);
  }
  return names;
}

/** 「ChatGPT、Canva 等 23 家」；一個都沒有回空字串。 */
function whereText(rules, categoryNames) {
  if (rules.every((r) => r.scope?.type === "general")) return "一般消費";
  const names = scopeNames(rules, categoryNames);
  if (!names.length) return "";
  return names.length > 2 ? `${names.slice(0, 2).join("、")} 等 ${names.length} 處` : names.join("、");
}

function groupKey(rule) {
  const base = planBase(rule.plan);
  if (base) return base;
  if (rule.scope?.type === "general") return "一般消費";
  return `${rule.scope?.type}:${(rule.scope?.merchants || rule.scope?.categories || []).slice(0, 2).join("、")}`;
}

/**
 * 今天有效的規則依方案分組（Level 1～3 合成一組），每組取最高那條說明怎麼拿。
 * @param {object} card 卡片（rules、pointValue）
 * @param {string} today YYYY-MM-DD
 * @param {Record<string,string>} [categoryNames] 類別 id → 名稱
 * @returns {Array<{label:string, where:string, min:number, max:number, need:string[], todo:string[], cap:string[], exclude:string[], validTo:string|null, birthday:boolean, general:boolean}>} 依 max 由高到低
 */
export function rewardTiers(card, today, categoryNames) {
  const groups = new Map();
  for (const r of card?.rules || []) {
    if (!isRuleActive(r, today) || !(r.rate > 0)) continue;
    const k = groupKey(r);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  const tiers = [];
  for (const [key, rules] of groups) {
    const top = rules.reduce((a, b) => (b.rate > a.rate ? b : a));
    const plain = plainConditions(top, card);
    const general = key === "一般消費";
    const ends = rules.map((r) => r.validTo).filter(Boolean).sort();
    tiers.push({
      label: general ? "一般消費" : planBase(top.plan) || whereText(rules, categoryNames) || "指定通路",
      where: general ? "" : whereText(rules, categoryNames),
      min: Math.min(...rules.map((r) => r.rate)),
      max: top.rate,
      need: (top.conditionTags || []).map((t) => TAG_TEXT[t]).filter(Boolean),
      todo: plain.todo.slice(0, 2),
      cap: plain.cap,
      exclude: general && top.scope?.excludeMerchants?.length ? top.scope.excludeMerchants : plain.exclude,
      validTo: ends[0] ?? null,
      birthday: rules.some((r) => BIRTHDAY.test(r.plan || "") || (r.conditions || []).some((c) => BIRTHDAY.test(c))),
      general,
    });
  }
  return tiers.sort((a, b) => b.max - a.max);
}

/**
 * 第一頁「回饋怎麼拿」要放的東西。慶生月照實列在原本的位置、標「只限生日當月」，不佔前 3 名額，
 * 並給「不是生日月：最高 X%」（老闆 2026-12-08）。
 * @returns {{highlights:string[], rows:Array, notBirthday:object|null, general:object|null, limits:string[]}}
 */
export function firstPage(tiers, basics, today) {
  const highlights = basics && !(basics.rewardsUntil && basics.rewardsUntil < today) ? basics.highlights || [] : [];
  const general = tiers.find((t) => t.general) ?? null;
  const rest = tiers.filter((t) => !t.general);
  const normal = rest.filter((t) => !t.birthday);
  const top = new Set(normal.slice(0, 3));
  const rows = rest.filter((t) => t.birthday || top.has(t));
  const notBirthday = rows.some((t) => t.birthday) ? normal[0] ?? general : null;
  // 限制最多 3 行：第一條上限、一般消費不含哪些、活動到哪天，空位再補其他上限
  const caps = [...new Set(rows.flatMap((t) => t.cap.map((c) => `${t.label}：${c}`)))];
  const end = rows.map((t) => t.validTo).filter(Boolean).sort()[0];
  const exclude = general?.exclude.length ? `一般消費不含：${general.exclude.slice(0, 5).join("、")}${general.exclude.length > 5 ? " 等" : ""}` : "";
  const limits = [caps[0], exclude, end && `活動回饋到 ${end.replaceAll("-", "/")}`, ...caps.slice(1)].filter(Boolean).slice(0, 3);
  return { highlights, rows, notBirthday, general, limits };
}

/**
 * 怎麼拿（一行）：用規則的條件標籤，要切方案的寫出方案名（「要：切換「UP選」方案、自動扣繳、電子帳單、消費門檻」）。
 * 標籤比原文句子完整（原文常只剩一句「申請帳單e化」）；沒有標籤回空字串（原文句子留給第二頁，第一頁不猜）。
 */
export function howLine(tier) {
  // 方案排第一個（先切方案，其他條件才有意義）；一般消費沒有方案名，「切換方案」不寫
  const plan = tier.need.includes(TAG_TEXT.plan) && !tier.general ? [`切換「${tier.label}」方案`] : [];
  const need = [...plan, ...tier.need.filter((t) => t !== TAG_TEXT.plan)];
  return need.length ? `要：${need.join("、")}` : "";
}
