// 排序對照集（sprint 015 T00）：固定日期跑推薦引擎，輸出每組的完整排序，用來證明改架構沒有動到找卡排序。
// 用法：node checks/ranking-golden.mjs > checks/ranking-golden.txt；驗證：node checks/ranking-golden.mjs | diff - checks/ranking-golden.txt
import { readFile } from "node:fs/promises";
import { loadAllData, recommend } from "../src/engine/index.mjs";

const root = new URL("../data/", import.meta.url);
const data = await loadAllData({
  baseUrl: "",
  fetchJson: async (p) => JSON.parse(await readFile(new URL(p, root), "utf8")),
});

const TODAY = "2026-12-02";
const QUERIES = ["蝦皮", "全聯", "Netflix", "7-11", "中油", "momo", "Uber Eats", "日本", "家樂福", "餐廳"];
const AMOUNTS = [300, 3000, 30000];
const MY_CARDS = ["cathay-cube", "esun-unicard", "hsbc-cashback-titanium", "taishin-richart", "ctbc-linepay-visa"];

const known = new Set(data.cards.map((c) => c.id));
const myCards = MY_CARDS.filter((id) => known.has(id));
console.log(`# today=${TODAY} cards=${data.cards.length} myCards=${myCards.join(",")}`);

for (const query of QUERIES) {
  for (const amount of AMOUNTS) {
    for (const scope of ["all", "mine"]) {
      const { match, recommendations } = recommend({
        query, amount, today: TODAY,
        cards: data.cards, merchants: data.merchants, categoryKeywords: data.categoryKeywords,
        categories: data.categories, categoryDefaults: data.categoryDefaults,
        cardIds: scope === "mine" ? myCards : null,
      });
      for (const onlyDirect of [false, true]) {
        const list = onlyDirect ? recommendations.filter((r) => r.group === "direct") : recommendations;
        console.log(`\n## ${query} | ${amount} | ${scope} | onlyDirect=${onlyDirect} | ${match.type}:${match.merchantId ?? match.categoryId ?? ""} | n=${list.length}`);
        list.forEach((r, i) => console.log(`${i + 1}. ${r.cardId} ${r.plan ?? ""} ${r.group} rate=${r.rate} eff=${r.effectiveRate} base=${r.baseRate} lvl=${r.matchLevel}`));
      }
    }
  }
}
