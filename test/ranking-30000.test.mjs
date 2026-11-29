// sprint 012 AC-03：真資料、全部卡別、填 30000，「只看無腦刷」開／關的第 1 名與試算金額。
// 期望值是組長用並行公式獨立重算的結果（sprints/012-cardpick-calc-toggle/checks/leader-calc-30000.txt），改 1 元就要失敗。
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";

import { recommend, capOnlyBonus } from "../src/engine/recommend.mjs";
import { loadAllData } from "../src/engine/data-loader.mjs";
import { buildResultList } from "../src/ui/result-list.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const readJson = async (p) => JSON.parse(await readFile(path.join(ROOT, p), "utf8"));
const data = await loadAllData({ baseUrl: "data/", fetchJson: readJson });
const TODAY = "2026-11-26";

const first = (query, onlyDirect) => {
  const { recommendations } = recommend({ ...data, query, today: TODAY, amount: 30000 });
  const [top] = buildResultList(recommendations, onlyDirect);
  return { cardId: top.cardId, amount: top.estimatedAmount };
};

describe("填 30000 的第 1 名（真資料、全部卡別）", () => {
  test("蝦皮：開關開、關都是滙豐 Live+ 1,352 元", () => {
    assert.deepEqual(first("蝦皮", true), { cardId: "hsbc-liveplus", amount: 1352 });
    assert.deepEqual(first("蝦皮", false), { cardId: "hsbc-liveplus", amount: 1352 });
  });

  test("蝦皮：上限只管加碼的卡寫「加碼上限」，沒有基本回饋的卡字樣不變", () => {
    const { recommendations } = recommend({ ...data, query: "蝦皮", today: TODAY, amount: 30000 });
    assert.equal(recommendations.find((r) => r.cardId === "hsbc-liveplus").capText, "每月加碼上限 888 點");
    for (const r of recommendations) {
      if (!r.cap) assert.equal(r.capText, "無上限");
      else if (!(r.baseRate > 0)) assert.doesNotMatch(r.capText, /加碼/);
    }
  });

  test("加碼都拆進 subCaps 時：上限等於各段加碼合計才寫「加碼上限」，原文是整個回饋率的上限就照寫「上限」", () => {
    const capText = (query, cardId) =>
      recommend({ ...data, query, today: TODAY, amount: 30000 }).recommendations.find((r) => r.cardId === cardId).capText;
    assert.equal(capText("momo", "hsbc-cashback-titanium"), "每月上限 2,000 點");
    assert.equal(capText("蝦皮", "hncb-ishopping"), "每期帳單上限 200 元");
    const rules = new Map(data.cards.flatMap((c) => c.rules).map((r) => [r.id, r]));
    assert.equal(capOnlyBonus(rules.get("kgi-eslite-store-gold-autodebit")), true); // 400＋1,400＝1,800
    assert.equal(capOnlyBonus(rules.get("kgi-eslite-store-black-autodebit")), true); // 400＋4,200＝4,600
    assert.equal(capOnlyBonus(rules.get("hsbc-liveplus-triple-channels-autopay")), true); // 主加碼 3% 上限 888
  });

  test("全聯：關＝DAWHO 1,300 元（有門檻）、開＝凱基誠品 490 元", () => {
    assert.deepEqual(first("全聯", false), { cardId: "sinopac-dawho", amount: 1300 });
    assert.deepEqual(first("全聯", true), { cardId: "kgi-eslite", amount: 490 });
  });
});
