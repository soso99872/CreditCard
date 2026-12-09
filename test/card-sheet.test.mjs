// 看卡彈窗第一頁（sprint 018 第 23 段）：回饋分組、怎麼拿、限制、慶生月照實列
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { rewardTiers, firstPage, howLine, rateRange, shopList, planWorth } from "../src/ui/card-sheet.mjs";
import { spendFor } from "../src/ui/condition-plain.mjs";

const TODAY = "2026-12-08";
const dir = new URL("../data/banks/", import.meta.url);
const cards = readdirSync(dir).flatMap((f) => JSON.parse(readFileSync(new URL(f, dir), "utf8")).cards);
const basics = JSON.parse(readFileSync(new URL("../data/card-basics.json", import.meta.url), "utf8")).cards;
const page = (id) => firstPage(rewardTiers(cards.find((c) => c.id === id), TODAY), basics.find((b) => b.cardId === id), TODAY);

test("Unicard：第一組是 UP選 4.5%，怎麼拿寫出切方案、自動扣繳、電子帳單、消費門檻，限制有上限", () => {
  const p = page("esun-unicard");
  assert.equal(p.rows[0].label, "UP選");
  assert.equal(rateRange(p.rows[0].min, p.rows[0].max), "4.5%");
  assert.equal(howLine(p.rows[0]), "要：切換「UP選」方案、自動扣繳、電子帳單、消費門檻");
  assert.ok(p.limits.some((l) => l.startsWith("UP選：") && l.includes("5,000 點")));
  assert.equal(rateRange(p.general.min, p.general.max), "0.3%～1%");
  assert.ok(p.highlights.length > 0);
});

test("Richart：Chill刷 最高 10%，Level 1～2 合成一組顯示範圍", () => {
  const p = page("taishin-richart");
  assert.equal(p.rows[0].label, "Chill刷");
  assert.equal(rateRange(p.rows[0].min, p.rows[0].max), "1.3%～10%");
  assert.match(howLine(p.rows[0]), /^要：切換「Chill刷」方案、自動扣繳/);
  assert.equal(p.notBirthday, null, "沒有慶生月方案就不出「不是生日月」");
  assert.equal(howLine(p.general), "", "一般消費沒有方案名，不寫「切換方案」");
});

test("CUBE 慶生月：照實列、有標，不佔前 3 名額，另給不是生日月最高的那組", () => {
  const p = page("cathay-cube");
  const bday = p.rows.filter((t) => t.birthday);
  assert.deepEqual(bday.map((t) => t.label), ["慶生月"]);
  assert.equal(bday[0].max, 10);
  assert.equal(p.rows.filter((t) => !t.birthday).length, 3);
  assert.equal(p.notBirthday.birthday, false);
  const others = p.rows.filter((t) => !t.birthday).map((t) => t.max);
  assert.equal(p.notBirthday.max, Math.max(...others));
  assert.ok(p.limits.some((l) => l.startsWith("一般消費不含：全聯")));
});

test("過期規則不算；全過期的方案整組不出現", () => {
  const card = {
    rules: [
      { plan: "", rate: 0.5, scope: { type: "general" }, conditionTags: [], validTo: null },
      { plan: "舊方案 Level 1", rate: 9, scope: { type: "merchant", merchants: ["A店"] }, conditionTags: ["plan"], validTo: "2026-11-30" },
      { plan: "新方案", rate: 2, scope: { type: "merchant", merchants: ["B店", "C店", "D店"] }, conditionTags: [], validTo: "2027-01-31" },
    ],
  };
  const tiers = rewardTiers(card, TODAY);
  assert.deepEqual(tiers.map((t) => t.label), ["新方案", "一般消費"]);
  assert.equal(tiers[0].where, "B店、C店 等 3 家");
  const p = firstPage(tiers, null, TODAY);
  assert.deepEqual(p.highlights, []);
  assert.deepEqual(p.limits, ["活動回饋到 2027/01/31"]);
});

test("基本資料的主要權益過了 rewardsUntil 不顯示", () => {
  const p = firstPage([], { highlights: ["最高 5%"], rewardsUntil: "2026-11-30" }, TODAY);
  assert.deepEqual(p.highlights, []);
});

test("常去的店：每間店列這張卡最高回饋；值多少只算不用門檻、比手上的卡好的部分", async () => {
  const { loadAllData } = await import("../src/engine/index.mjs");
  const { storeRows, yearWorth, worthText } = await import("../src/ui/card-sheet.mjs");
  const root = new URL("../", import.meta.url);
  const data = await loadAllData({ baseUrl: "data/", fetchJson: async (p) => JSON.parse(readFileSync(new URL(p, root), "utf8")) });
  const stores = [{ name: "全聯", label: "全聯" }, { name: "麥當勞", label: "麥當勞" }];
  const rows = storeRows(data, stores, "cathay-cube", TODAY);
  assert.deepEqual(rows.map((r) => r.label), ["全聯", "麥當勞"]);
  assert.ok(rows.every((r) => /%$/.test(r.rateText)));
  assert.equal(yearWorth(data, stores, "cathay-cube", [], TODAY), 0, "沒有卡不算");
  assert.equal(yearWorth(data, stores, "cathay-cube", ["cathay-cube"], TODAY), 0, "已持有不算");
  const n = yearWorth(data, stores, "cathay-cube", ["esun-unicard"], TODAY);
  assert.equal(n % 10, 0);
  assert.equal(worthText(0), "");
  assert.match(worthText(1230), /一年約多拿 NT\$1,230$/);
});

test("長店家清單：CUBE 慶生月列出全部店、依回饋率分段、常去的店先講、分不出的放其他", () => {
  const merchants = JSON.parse(readFileSync(new URL("../data/merchants.json", import.meta.url), "utf8"));
  const catNames = Object.fromEntries(JSON.parse(readFileSync(new URL("../data/categories.json", import.meta.url), "utf8")).map((c) => [c.id, c.name]));
  const bday = rewardTiers(cards.find((c) => c.id === "cathay-cube"), TODAY, catNames).find((t) => t.birthday);
  const list = shopList(bday.shops, merchants, catNames, ["屋馬燒肉", "全聯"]);
  assert.equal(list.total, bday.shops.size);
  assert.equal(list.sections[0].rate, 10);
  assert.equal(list.sections.reduce((n, s) => n + s.n, 0), list.total); // 每家只出現在一段
  assert.deepEqual(list.mine, ["屋馬燒肉"]); // 全聯不在慶生月
  assert.equal(list.summary.reduce((n, g) => n + g.n, 0), list.total);
  const odd = shopList(new Map([["沒登記的店", 5], ["屋馬燒肉", 5]]), merchants, catNames, []);
  assert.deepEqual(odd.summary.at(-1), { cat: "其他", n: 1 });
});

test("刷多少划算、到頂：無條件進位到百元，全站同一種寫法", () => {
  assert.equal(spendFor(5000, 3.5), 142900); // 142,857.1
  assert.equal(spendFor(149, 1.5), 10000); // 9,933.3，寫低了刷到門檻還虧
  assert.equal(spendFor(149, 1), 14900); // 剛好整除不多進一百
});

test("Unicard UP選：免費開的條件＋扣 149 點時比任意選、簡單選划算的門檻；沒有訂閱成本的卡不出現", () => {
  const uni = cards.find((c) => c.id === "esun-unicard");
  const w = planWorth(rewardTiers(uni, TODAY), basics.find((b) => b.cardId === "esun-unicard"));
  assert.deepEqual([...w.keys()], ["UP選"]);
  assert.match(w.get("UP選").free, /3 萬元.*30 萬元/);
  assert.deepEqual(w.get("UP選").lines, ["每月刷約 14,900 元以上，比「任意選」划算", "每月刷約 10,000 元以上，比「簡單選（預設）」划算"]);
  const cube = cards.find((c) => c.id === "cathay-cube");
  assert.equal(planWorth(rewardTiers(cube, TODAY), basics.find((b) => b.cardId === "cathay-cube")).size, 0);
});

test("從找卡結果打開：這次搜的店在名單裡就標出來（大腕燒肉 10%），不在就沒有", () => {
  const merchants = JSON.parse(readFileSync(new URL("../data/merchants.json", import.meta.url), "utf8"));
  const bday = rewardTiers(cards.find((c) => c.id === "cathay-cube"), TODAY).find((t) => t.birthday);
  const list = shopList(bday.shops, merchants, {}, [], "大腕燒肉");
  assert.equal(list.hit, "大腕燒肉");
  assert.equal(list.hitRate, 10);
  assert.equal(shopList(bday.shops, merchants, {}, [], "全聯").hit, null);
  assert.equal(shopList(bday.shops, merchants, {}, []).hit, null);
});

test("結果頁主卡是慶生月：寫出其他月份在這家改用哪個權益、拿多少；不是慶生月方案不出現", async () => {
  const { notBirthdayLine, withoutBirthday } = await import("../src/ui/card-sheet.mjs");
  const { recommend } = await import("../src/engine/index.mjs");
  const json = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), "utf8"));
  const data = { merchants: json("merchants.json"), categories: json("categories.json"), categoryKeywords: json("category-keywords.json"), categoryDefaults: json("category-defaults.json") };
  const cube = cards.find((c) => c.id === "cathay-cube");
  const best = (card, query) =>
    recommend({ ...data, query, cards: [card], cardIds: [card.id], today: TODAY, amount: 1000 }).recommendations.reduce((a, b) => (!a || b.effectiveRate > a.effectiveRate ? b : a), null);
  const main = best(cube, "大腕燒肉");
  assert.equal(main.plan, "慶生月");
  const alt = best(withoutBirthday(cube), "大腕燒肉");
  assert.ok(alt && !/慶生/.test(alt.plan), "拿掉生日月規則後不會再算到慶生月");
  assert.equal(notBirthdayLine(main.plan, alt), "其他月份改用「樂饗購」權益：這裡 3.3%");
  // 方案名去掉 Level；其他月份只剩一般消費的照講
  assert.equal(notBirthdayLine("慶生月", { plan: "玩數位 Level 2", rateText: "3%" }), "其他月份改用「玩數位」權益：這裡 3%");
  assert.equal(notBirthdayLine("慶生月", { plan: "", rateText: "0.3%" }), "其他月份：這裡只有一般回饋 0.3%");
  assert.equal(notBirthdayLine("玩數位", alt), "");
  assert.equal(notBirthdayLine(main.plan, null), "");
});
