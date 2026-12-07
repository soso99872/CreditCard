// sprint 018 第 19 段：卡組織選擇。造一條只限 JCB 的規則，選 JCB 算到、選 Visa 不算、沒選照算（＝改版前）。
import { test } from "node:test";
import assert from "node:assert/strict";
import { recommend } from "../src/engine/index.mjs";
import { withNetwork } from "../src/engine/rules.mjs";
import { loadCardChoices, saveCardChoice, networkChoiceOf, loadMyCardIds } from "../src/data/storage.mjs";

const categories = [{ id: "overseas", name: "海外消費", parent: null }];
const merchants = [];
const categoryKeywords = { overseas: ["日本"] };
const card = {
  id: "t-card", name: "測試卡", verified: true, rewardUnit: "cash",
  rules: [
    { id: "t-general", plan: "", scope: { type: "general" }, rate: 1, cap: null, conditionTags: [], conditions: [], validFrom: null, validTo: null },
    { id: "t-jcb-japan", plan: "", scope: { type: "category", categories: ["overseas"] }, rate: 5, cap: null, conditionTags: [], conditions: [], validFrom: null, validTo: null, network: "jcb" },
  ],
};
const run = (networkChoice) =>
  recommend({ query: "日本", cards: [card], merchants, categoryKeywords, categories, today: "2026-12-07", amount: 1000, networkChoice })
    .recommendations[0].rate;

test("限 JCB 的規則：選 JCB 算到", () => assert.equal(run({ "t-card": "jcb" }), 5));
test("限 JCB 的規則：選 Visa 不算", () => assert.equal(run({ "t-card": "visa" }), 1));
test("限 JCB 的規則：沒選照改版前算", () => {
  assert.equal(run(null), 5);
  assert.equal(run({}), 5);
});
test("withNetwork 沒有限卡組織的規則時回傳原物件", () => {
  const plain = { id: "p", rules: [{ id: "a" }] };
  assert.equal(withNetwork(plain, "visa"), plain);
});

function memStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
}
test("選擇存檔：存了讀得回、清掉會刪、壞資料回空", () => {
  const st = memStorage();
  let c = saveCardChoice(st, {}, "cathay-cube", { face: "jcb", network: "jcb" });
  assert.deepEqual(loadCardChoices(st), { "cathay-cube": { face: "jcb", network: "jcb" } });
  assert.deepEqual(networkChoiceOf(c), { "cathay-cube": "jcb" });
  c = saveCardChoice(st, c, "cathay-cube", { face: null, network: null });
  assert.deepEqual(loadCardChoices(st), {});
  assert.deepEqual(loadCardChoices(memStorage({ "cardpick:card-choice": "[1,2]" })), {});
  assert.deepEqual(loadCardChoices(memStorage({ "cardpick:card-choice": "{壞" })), {});
});
test("舊的我的卡存檔照常讀得進來（沒有選擇檔也不影響）", () => {
  const st = memStorage({ "cardpick:my-cards": JSON.stringify(["cathay-cube", "esun-unicard"]) });
  assert.deepEqual(loadMyCardIds(st), ["cathay-cube", "esun-unicard"]);
  assert.deepEqual(loadCardChoices(st), {});
});
