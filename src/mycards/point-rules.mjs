// 「我的卡」頁的點數規則卡（sprint 014 T02）。純函式：不碰畫面、不碰 localStorage。
// 規則資料在 data/point-rules.json（格式見 data/SCHEMA.md）；單位從卡片資料取：規則層 rewardUnit 與卡層 rewardUnit（同 src/ui/reward-text.mjs）。

export const PENDING_TEXT = "這種點數的用法還沒整理";

/**
 * 這張卡出現的所有回饋單位（卡層＋各規則層，去重，照出現順序）。判斷不出單位回傳空陣列。
 * @param {{rewardUnit?: string, rules?: Array<{rewardUnit?: string}>}} card
 * @returns {string[]}
 */
export function unitsOfCard(card) {
  const units = [card?.rewardUnit, ...(card?.rules || []).map((r) => r.rewardUnit)].filter(Boolean);
  return [...new Set(units)];
}

/**
 * 使用者的卡 → 要顯示的規則卡清單（每種單位一張，照使用者卡的順序）。
 * 對得上規則表：{ unit, status: "known", rule, cardIds, cardNames }；對不上：{ unit, status: "pending", text, cardIds, cardNames }。
 * 找不到的卡 id、判斷不出單位的卡直接略過，不報錯。
 * @param {Array} cards 全部卡片（data.cards）
 * @param {string[]} myCardIds
 * @param {{rules: Array<{unit: string}>}} pointRules data/point-rules.json 內容
 */
export function pointRuleCards(cards, myCardIds, pointRules) {
  const byId = new Map((cards || []).map((c) => [c.id, c]));
  const ruleOf = new Map((pointRules?.rules || []).map((r) => [r.unit, r]));
  const out = new Map();
  for (const id of new Set(myCardIds || [])) {
    const card = byId.get(id);
    if (!card) continue;
    for (const unit of unitsOfCard(card)) {
      if (!out.has(unit)) {
        const rule = ruleOf.get(unit);
        out.set(unit, rule ? { unit, status: "known", rule, cardIds: [], cardNames: [] } : { unit, status: "pending", text: PENDING_TEXT, cardIds: [], cardNames: [] });
      }
      out.get(unit).cardIds.push(card.id);
      out.get(unit).cardNames.push(card.name);
    }
  }
  return [...out.values()];
}

/** 每哩成本（元）＝1 點值 × 點數 ÷ 哩數，例：1 × 380 ÷ 1,000 = 0.38。 */
export function costPerMile(twdPerPoint, points, miles) {
  return Math.round((twdPerPoint * points / miles) * 1e6) / 1e6;
}

/**
 * 使用者自己填「機票省下的錢」與「要用的哩程」的小算式（不存，只在畫面上算）。
 * perMile 大於每哩成本，換哩程才比即時折抵划算；省下的錢要自己先扣掉稅金與燃油附加費。
 * @returns {{perMile: number, worthIt: boolean} | null} 輸入不合理回 null
 */
export function mileWorth(savedTwd, miles, perMileCost) {
  if (!(savedTwd > 0) || !(miles > 0) || !(perMileCost > 0)) return null;
  const perMile = savedTwd / miles;
  return { perMile, worthIt: perMile > perMileCost };
}

/** 哩程方案在指定日期有沒有效（from、to 含頭尾，YYYY-MM-DD 字串比較）。 */
export function programActive(program, today) {
  return (!program.from || program.from <= today) && (!program.to || program.to >= today);
}
