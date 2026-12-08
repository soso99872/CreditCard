// 把 recommend() 的結果整理成畫面上的一條清單（sprint 012）。純函式，方便測試。

/**
 * @param {Array<{cardId: string, group: "direct" | "gated", effectiveRate: number}>} recs recommend() 的 recommendations
 * @param {boolean} onlyDirect true＝只留不需門檻的列；false＝每張卡只留實拿最高那一列（可能有門檻），整體由高到低
 * @returns {Array} 清單（第 1 列＝第 1 名）
 */
export function buildResultList(recs, onlyDirect) {
  const list = recs || [];
  if (onlyDirect) return list.filter((r) => r.group !== "gated");
  const best = new Map();
  for (const rec of list) {
    const cur = best.get(rec.cardId);
    if (!cur || rec.effectiveRate > cur.effectiveRate) best.set(rec.cardId, rec);
  }
  // Array.prototype.sort 穩定：同分維持引擎原本的順序
  return list.filter((r) => best.get(r.cardId) === r).sort((a, b) => b.effectiveRate - a.effectiveRate);
}

/**
 * 篩完是空的就自動放寬，直到有卡（老闆 2026-12-08）：先關「只看無腦刷」，還是空的再關「只看我的卡」。
 * 只決定這次怎麼列，不改使用者存的偏好；首頁格子與結果頁共用，第 1 名才對得上。
 * 關掉只看我的卡時，全部卡裡有無腦刷的就照偏好留著，沒有才一起放寬（放寬最少）。
 * @param {Array} recs 照目前範圍算出的 recommendations
 * @param {boolean} onlyDirect 使用者的「只看無腦刷」偏好
 * @param {null | (() => Array)} allRecs 目前是只看我的卡時，取全部卡的 recommendations；不是就傳 null
 * @returns {{list: Array, onlyDirect: boolean, mine: boolean, relaxed: Array<"direct" | "mine">}}
 */
export function relaxedList(recs, onlyDirect, allRecs) {
  const mine = typeof allRecs === "function";
  let list = buildResultList(recs, onlyDirect);
  if (list.length) return { list, onlyDirect, mine, relaxed: [] };
  if (onlyDirect) {
    list = buildResultList(recs, false);
    if (list.length || !mine) return { list, onlyDirect: false, mine, relaxed: ["direct"] };
  }
  if (!mine) return { list, onlyDirect, mine, relaxed: [] };
  const all = allRecs();
  list = buildResultList(all, onlyDirect);
  if (list.length) return { list, onlyDirect, mine: false, relaxed: ["mine"] };
  return { list: buildResultList(all, false), onlyDirect: false, mine: false, relaxed: onlyDirect ? ["direct", "mine"] : ["mine"] };
}

export const TAG_TEXT = {
  register: "登錄／綁定",
  ebill: "電子帳單",
  autopay: "自動扣繳",
  plan: "切換方案",
  asset: "資產門檻",
  quota: "限量",
  spend: "消費門檻",
  newcard: "新戶",
};
export const GATED_TAGS = ["asset", "plan", "quota", "newcard", "spend"];

/** 有條件的卡要做什麼：要切方案的寫「需切換：方案名」，其他門檻寫「需要：…」；沒有門檻回傳空字串。 */
export function needText(rec) {
  const tags = (rec.conditionTags || []).filter((t) => GATED_TAGS.includes(t));
  const switchPlan = tags.includes("plan") && rec.plan;
  const names = tags.filter((t) => !(switchPlan && t === "plan")).map((t) => TAG_TEXT[t]);
  return [switchPlan ? `需切換：${rec.plan}` : "", names.length ? `需要：${names.join("、")}` : ""].filter(Boolean).join("；");
}

/**
 * 方案名放哪：要切方案才拿得到的（conditionTags 有 plan）是「必須」，寫「需切換：方案名」；
 * 其餘只是卡別或級距的名字（例如「大大（基本）」「雙幣白金卡」），歸說明，不當成限制。
 * @returns {{kind: "required" | "info", text: string} | null}
 */
export function planItem(rec) {
  if (!rec.plan) return null;
  return (rec.conditionTags || []).includes("plan") ? { kind: "required", text: `需切換：${rec.plan}` } : { kind: "info", text: `方案：${rec.plan}` };
}

/**
 * 已經列了「需切換：方案名」時，原文裡講同一件事的那句（「需切換至固定回饋方案」）重複，不再列。
 * 方案名帶級距（「玩數位 Level 3」「Chill刷 LEVEL 1」）時原文只寫「切換至玩數位方案」，所以比對去掉級距的名字。
 */
export function isPlanDup(rec, text) {
  const base = (rec.plan || "").replace(/\s*level\s*\d+$/i, "").trim();
  return planItem(rec)?.kind === "required" && Boolean(base) && /切換/.test(text) && text.includes(base);
}
