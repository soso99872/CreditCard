// 018 v6：算星巴克 $800（含要做事的卡）前 7 名與四段條件，給方向圖注入用。node design-proposals/018-v6/gen-data.mjs > design-proposals/018-v6/data.json
import { readFileSync } from "node:fs";
import { loadAllData } from "../../src/engine/data-loader.mjs";
import { recommend } from "../../src/engine/recommend.mjs";
import { buildResultList, needText } from "../../src/ui/result-list.mjs";
import { plainConditions } from "../../src/ui/condition-plain.mjs";
const root = new URL("../../", import.meta.url);
const data = await loadAllData({ fetchJson: async (p) => JSON.parse(readFileSync(new URL(p, root), "utf8")) });
const r = recommend({ query: "星巴克", cards: data.cards, merchants: data.merchants, categoryKeywords: data.categoryKeywords, categories: data.categories, categoryDefaults: data.categoryDefaults, today: new Date().toISOString().slice(0, 10), amount: 800 });
const list = buildResultList(r.recommendations, false).slice(0, 7).map((rec) => {
  const card = data.cards.find((c) => c.id === rec.cardId);
  const rule = card?.rules?.find((x) => x.rawReward === rec.rawReward && x.rate === rec.rate) ?? rec;
  return { cardId: rec.cardId, cardName: rec.cardName, bankId: rec.bankId, rate: rec.effectiveRate, rateText: rec.rateText, est: rec.estimatedAmount, group: rec.group, need: needText(rec), plain: plainConditions(rule, card) };
});
console.log(JSON.stringify({ match: r.match?.categoryId, list }, null, 1));
