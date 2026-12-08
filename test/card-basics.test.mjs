// 熱門卡基本資料 card-basics.json 的檢查（sprint 018 第 19 段）：官方網域、字串陣列、日期格式
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validate, validateCardBasics } from "../scripts/validate.mjs";

const basics = JSON.parse(readFileSync(new URL("../data/card-basics.json", import.meta.url), "utf8"));
const domains = new Map([["cathay-cube", ["cathaybk.com.tw"]]]);
const ok = { schemaVersion: 1, checkedAt: "2026-12-08", cards: [{ cardId: "cathay-cube", sourceUrl: "https://www.cathaybk.com.tw/cube", applyUrl: "https://www.cathaybk.com.tw/apply", annualFee: ["首年免年費"] }] };
const withCard = (patch) => ({ ...ok, cards: [{ ...ok.cards[0], ...patch }] });

test("正式資料通過，而且有 20 張", async () => {
  assert.equal(basics.cards.length, 20);
  const errs = await validate("data");
  assert.deepEqual(errs.filter((e) => e.includes("card-basics")), []);
});

test("合格的一筆沒有錯誤", () => {
  assert.deepEqual(validateCardBasics(ok, domains), []);
});

test("辦卡網址不在銀行官方網域：擋下", () => {
  const errs = validateCardBasics(withCard({ applyUrl: "https://card-compare.example.com/cube" }), domains);
  assert.ok(errs.some((e) => /applyUrl 不在銀行官方網域/.test(e)));
});

test("網址不是 https、欄位不是字串陣列、日期格式錯、卡不存在、重複：各自擋下", () => {
  assert.ok(validateCardBasics(withCard({ applyUrl: "http://www.cathaybk.com.tw/apply" }), domains).some((e) => /applyUrl 要是 https/.test(e)));
  assert.ok(validateCardBasics(withCard({ perks: "旅平險" }), domains).some((e) => /perks 要是非空的字串陣列/.test(e)));
  assert.ok(validateCardBasics(withCard({ plans: [] }), domains).some((e) => /plans/.test(e)));
  assert.ok(validateCardBasics(withCard({ rewardsUntil: "2026/12/31" }), domains).some((e) => /rewardsUntil/.test(e)));
  assert.ok(validateCardBasics(withCard({ cardId: "no-such-card" }), domains).some((e) => /找不到/.test(e)));
  assert.ok(validateCardBasics({ ...ok, cards: [ok.cards[0], ok.cards[0]] }, domains).some((e) => /重複/.test(e)));
});

test("沒有辦卡網址可以（不放辦卡鈕）", () => {
  const { applyUrl, ...noUrl } = ok.cards[0];
  assert.deepEqual(validateCardBasics({ ...ok, cards: [noUrl] }, domains), []);
});

test("planCosts 格式不對要擋", () => {
  assert.deepEqual(validateCardBasics(withCard({ planCosts: [{ plan: "UP選", points: 149, period: "month" }] }), domains), []);
  assert.ok(validateCardBasics(withCard({ planCosts: [{ plan: "UP選", points: 0, period: "month" }] }), domains).some((e) => /planCosts/.test(e)));
});
