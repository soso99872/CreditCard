// sprint 014 T02：點數規則卡（AC-06a、AC-16a、AC-17 的資料與邏輯部分）
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pointRuleCards, unitsOfCard, costPerMile, mileWorth, programActive, PENDING_TEXT } from "../src/mycards/point-rules.mjs";
import { validatePointRules } from "../scripts/validate.mjs";
import { loadCards } from "../scripts/reward-unit.mjs";

const DATA = path.join(import.meta.dirname, "..", "data");
const pointRules = JSON.parse(fs.readFileSync(path.join(DATA, "point-rules.json"), "utf8"));
const loadAll = () => loadCards(path.join(DATA, "banks")).map((x) => x.card);

// 固定資料快照：三張卡的單位（取自 data/banks 2026-12-01，最後一個測試另確認真實資料沒走樣）
const cards = [
  { id: "cathay-cube", name: "CUBE 卡", rewardUnit: "小樹點", rules: [{ id: "a" }] },
  { id: "esun-unicard", name: "玉山 Unicard", rewardUnit: "玉山e point", rules: [{ id: "b" }] },
  { id: "hsbc-cashback-titanium", name: "滙豐匯鑽卡", rewardUnit: "現金積點", rules: [{ id: "c" }] },
  { id: "x-openpoint", name: "OPENPOINT 卡", rewardUnit: "OPENPOINT", rules: [] },
  { id: "x-tiger", name: "樂虎卡", rewardUnit: "現金回饋", rules: [{ rewardUnit: "tigerpoints" }] },
  { id: "x-nounit", name: "沒單位", rules: [{ id: "d" }] },
];

test("CUBE → 小樹點規則卡：1 點值、即時折抵、長榮 380／1,000 哩、每哩 0.38（AC-06a 資料面）", () => {
  const [c] = pointRuleCards(cards, ["cathay-cube"], pointRules);
  assert.equal(c.status, "known");
  assert.equal(c.unit, "小樹點");
  assert.equal(c.rule.pointValue.twd, 1);
  assert.ok(c.rule.uses.some((u) => u.text.includes("即時折抵")));
  const evaa = c.rule.miles.programs.find((p) => p.airline === "長榮");
  assert.deepEqual([evaa.points, evaa.miles, evaa.costPerMile, evaa.from, evaa.to], [380, 1000, 0.38, "2027-01-01", "2027-12-31"]);
  assert.equal(c.rule.miles.programs.find((p) => p.airline === "亞洲萬里通").costPerMile, 0.39);
  assert.equal(c.rule.miles.programs.find((p) => p.airline === "華夏").costPerMile, 1);
  assert.equal(costPerMile(1, 380, 1000), 0.38);
});

test("OPENPOINT 的卡 → 還沒整理一筆，帶單位名稱（AC-16a）", () => {
  assert.deepEqual(pointRuleCards(cards, ["x-openpoint"], pointRules), [
    { unit: "OPENPOINT", status: "pending", text: PENDING_TEXT, cardIds: ["x-openpoint"], cardNames: ["OPENPOINT 卡"] },
  ]);
});

test("三卡快照：CUBE＋Unicard＋匯鑽卡 → 3 張，順序照卡、現金積點落到還沒整理", () => {
  const out = pointRuleCards(cards, ["cathay-cube", "esun-unicard", "hsbc-cashback-titanium"], pointRules);
  assert.deepEqual(out.map((o) => [o.unit, o.status, o.cardIds]), [
    ["小樹點", "known", ["cathay-cube"]],
    ["玉山e point", "known", ["esun-unicard"]],
    ["現金積點", "pending", ["hsbc-cashback-titanium"]],
  ]);
});

test("同單位的卡去重成一張；規則層單位另出一張；重複 id、未知 id、沒單位的卡不報錯", () => {
  const two = [...cards, { id: "cube2", name: "另一張小樹點卡", rewardUnit: "小樹點", rules: [] }];
  const out = pointRuleCards(two, ["cathay-cube", "cube2", "cathay-cube", "不存在", "x-nounit"], pointRules);
  assert.equal(out.length, 1);
  assert.deepEqual(out[0].cardIds, ["cathay-cube", "cube2"]);
  assert.deepEqual(pointRuleCards(cards, ["x-tiger"], pointRules).map((o) => [o.unit, o.status]), [["現金回饋", "known"], ["tigerpoints", "pending"]]);
  assert.deepEqual(unitsOfCard(cards[4]), ["現金回饋", "tigerpoints"]);
  assert.deepEqual(pointRuleCards(cards, [], pointRules), []);
  assert.deepEqual(pointRuleCards(cards, null, pointRules), []);
});

test("每筆規則卡有來源網址與查核日，推測欄位有標記（AC-17）", () => {
  assert.equal(pointRules.rules.length, 6);
  for (const r of pointRules.rules) {
    assert.match(r.checkedAt, /^\d{4}-\d{2}-\d{2}$/, r.id);
    const items = [r.pointValue, ...r.uses, ...r.miles.items, ...r.miles.programs, ...r.expiry.items];
    assert.ok(items.every((i) => ["official", "inferred"].includes(i.evidence)), r.id);
    if (r.sourceUrl) assert.match(r.sourceUrl, /^https:\/\//);
    else assert.ok(items.every((i) => i.evidence === "inferred"), `${r.id} 沒來源網址就不能標官方`);
  }
  // 現金回饋 12/02 補了玉山 U Bear 官網原句（BUG-01），每筆都有來源網址
  assert.deepEqual(pointRules.rules.filter((r) => !r.sourceUrl).map((r) => r.unit), []);
  const byUnit = Object.fromEntries(pointRules.rules.map((r) => [r.unit, r]));
  assert.equal(byUnit["LINE POINTS"].pointValue.evidence, "inferred");
  assert.equal(byUnit["蝦幣"].pointValue.evidence, "inferred");
  assert.equal(byUnit["玉山e point"].miles.items.find((i) => i.text.includes("比例")).evidence, "inferred");
});

test("到期規則是可程式判斷的欄位（給第二期）", () => {
  const rule = Object.fromEntries(pointRules.rules.map((r) => [r.unit, r.expiry.rule]));
  assert.deepEqual(rule["小樹點"], { kind: "per-batch", years: 3, monthBased: true });
  assert.deepEqual(rule["玉山e point"], { kind: "per-batch", days: 365 });
  assert.deepEqual(rule["LINE POINTS"], { kind: "all-at-once", days: 180, from: "last-earn" });
  assert.deepEqual(rule["蝦幣"], { kind: "per-batch", months: 3, monthBased: true });
  assert.equal(rule["現金回饋"].kind, "none");
});

test("每哩算式與方案期間", () => {
  assert.deepEqual(mileWorth(20000, 40000, 0.38), { perMile: 0.5, worthIt: true });
  assert.equal(mileWorth(10000, 40000, 0.38).worthIt, false);
  assert.equal(mileWorth(0, 40000, 0.38), null);
  assert.equal(mileWorth(1000, "", 0.38), null);
  const p = pointRules.rules[0].miles.programs[0];
  assert.equal(programActive(p, "2027-06-01"), true);
  assert.equal(programActive(p, "2028-01-01"), false);
  assert.equal(programActive(p, "2026-12-31"), false);
});

test("validatePointRules：真實資料通過；壞資料抓得到", () => {
  assert.deepEqual(validatePointRules(pointRules, [{ data: { cards: loadAll() } }]), []);
  const bad = structuredClone(pointRules);
  bad.rules[0].miles.programs[0].costPerMile = 0.5;
  bad.rules[1].miles.items[0].evidence = "猜的";
  bad.rules[2].unit = "不存在的單位";
  bad.rules[3].expiry.rule.kind = "x";
  const errs = validatePointRules(bad, [{ data: { cards: loadAll() } }]);
  assert.ok(errs.some((e) => e.includes("每哩成本")));
  assert.ok(errs.some((e) => e.includes("evidence")));
  assert.ok(errs.some((e) => e.includes("不存在的單位")));
  assert.ok(errs.some((e) => e.includes("expiry.rule.kind")));
});

test("真實資料：三張卡的單位沒走樣（快照的依據）", () => {
  const all = loadAll();
  const unit = (id) => all.find((c) => c.id === id).rewardUnit;
  assert.equal(unit("cathay-cube"), "小樹點");
  assert.equal(unit("esun-unicard"), "玉山e point");
  assert.equal(unit("hsbc-cashback-titanium"), "現金積點");
  const out = pointRuleCards(all, ["cathay-cube", "esun-unicard", "hsbc-cashback-titanium"], pointRules);
  assert.deepEqual(out.map((o) => [o.unit, o.status]), [["小樹點", "known"], ["玉山e point", "known"], ["現金積點", "pending"]]);
});
