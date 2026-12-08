// 018 v7 看卡彈窗方向圖資料：國泰 CUBE 在預設 8 間常去的店的回饋，對照「假設已持有富邦 J 卡＋玉山 Unicard」。
// node design-proposals/018-v7/gen-data.mjs > design-proposals/018-v7/data.json
import { readFileSync } from "node:fs";
import { loadAllData } from "../../src/engine/data-loader.mjs";
import { recommend } from "../../src/engine/recommend.mjs";
import { DEFAULT_HOME_STORES } from "../../src/ui/quick-picks.mjs";
const root = new URL("../../", import.meta.url);
const data = await loadAllData({ fetchJson: async (p) => JSON.parse(readFileSync(new URL(p, root), "utf8")) });
const CARD = "cathay-cube", HELD = ["fubon-jcard", "esun-unicard"], MONTHLY = 2000;
const today = new Date().toISOString().slice(0, 10);
const stores = DEFAULT_HOME_STORES.map((q) => {
  const r = recommend({ query: q, cards: data.cards, merchants: data.merchants, categoryKeywords: data.categoryKeywords, categories: data.categories, categoryDefaults: data.categoryDefaults, today, amount: MONTHLY });
  const recs = r.recommendations;
  // 保守估：只算「切方案就拿得到」的那一級（條件只有 plan），不算 Level 2／3（要自動扣繳等）、慶生月（一年一個月）、固定回饋（切了到年底不能再切）
  // 引擎同方案只回最高那級，Level 2／3 改用卡片規則裡同方案 Level 1 的回饋率
  const cube = data.cards.find((c) => c.id === CARD);
  const lv1 = (x) => {
    if (!/Level [23]$/.test(x.plan)) return x;
    const plan = x.plan.replace(/Level [23]$/, "Level 1");
    const rule = cube.rules.find((r) => r.plan === plan && r.rawReward.split(/\d/)[0] === x.rawReward.split(/\d/)[0]);
    return rule && { ...x, plan, effectiveRate: rule.rate, conditionTags: rule.conditionTags, conditions: rule.conditions, estimatedAmount: Math.round(MONTHLY * rule.rate / 100) };
  };
  const mine = recs.filter((x) => x.cardId === CARD).map(lv1).filter((x) => x && x.conditionTags.every((t) => t === "plan") && !["慶生月", "固定回饋"].includes(x.plan)).sort((a, b) => b.effectiveRate - a.effectiveRate)[0];
  const held = recs.filter((x) => HELD.includes(x.cardId) && x.group !== "gated").sort((a, b) => b.effectiveRate - a.effectiveRate)[0];
  return { store: q, cube: mine && { rate: mine.effectiveRate, plan: mine.plan, group: mine.group, est: mine.estimatedAmount, conditions: mine.conditions.slice(0, 2) },
    held: held && { cardName: held.cardName, rate: held.effectiveRate, est: held.estimatedAmount } };
});
console.log(JSON.stringify({ today, monthly: MONTHLY, held: HELD, stores }, null, 1));
