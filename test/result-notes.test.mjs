// 結果頁方向 A：要先符合／這家店要注意（src/ui/result-notes.mjs）
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { storeContext, splitNotes, tidyNeed, needLine, scopeHead } from "../src/ui/result-notes.mjs";
import { plainConditions } from "../src/ui/condition-plain.mjs";

const read = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), "utf8"));
const categories = read("categories.json").categories ?? read("categories.json");
const categoryKeywords = read("category-keywords.json");
const merchants = read("merchants.json").merchants ?? read("merchants.json");
const cards = readdirSync(new URL("../data/banks/", import.meta.url))
  .filter((f) => f.endsWith(".json"))
  .flatMap((f) => read(`banks/${f}`).cards || []);
const ctxOf = (match) => storeContext({ match, categories, categoryKeywords, merchants });
const plainOf = (cardId, pred) => {
  const card = cards.find((c) => c.id === cardId);
  return plainConditions(card.rules.find(pred), card);
};
const starbucks = { type: "merchant", merchantId: "starbucks", merchantName: "星巴克", categoryId: "coffee" };

test("元大鑽金智富 icash 在星巴克：餐飲那句放注意，旅遊那句不放，門檻寫具體", () => {
  const plain = plainOf("yuanta-diamond-icash-wealth", (r) => r.rate === 11.2 && (r.conditions || []).some((s) => s.startsWith("餐飲")));
  const { need, store } = splitNotes(plain, ctxOf(starbucks));
  assert.deepEqual(store, ["餐飲不含百貨公司、飯店、賣場內餐廳、美食街、速食店、KTV"]);
  assert.equal(need.length, 1);
  assert.match(need[0], /^鑽石會員：會員點數3,000點以上/);
  assert.ok(!need.concat(store).some((s) => s.startsWith("旅遊")));
});

test("範圍句只在查那家店時才出現：永豐 Green 的愛買那句，查星巴克不出現、查愛買才出現", () => {
  const plain = { todo: ["申請電子或行動帳單", "愛買、萬家福／樂家康僅限賣場內一般消費，美食街、專櫃不算"], exclude: ["分期交易不適用"] };
  const sb = splitNotes(plain, ctxOf(starbucks));
  assert.deepEqual(sb, { need: ["申請電子或行動帳單"], store: [] });
  const aimai = merchants.find((m) => m.name.includes("愛買"));
  const am = splitNotes(plain, ctxOf({ type: "merchant", merchantId: aimai.id, merchantName: aimai.name, categoryId: aimai.category }));
  assert.deepEqual(am.store, ["愛買、萬家福／樂家康僅限賣場內一般消費，美食街、專櫃不算"]);
});

test("不算回饋的句子要寫到這家店才放注意", () => {
  const plain = { todo: [], exclude: ["儲值交易不列入加碼（星巴克線上儲值適用至2026-12-31）", "分期交易不適用"] };
  assert.deepEqual(splitNotes(plain, ctxOf(starbucks)).store, ["儲值交易不列入加碼（星巴克線上儲值適用至2026-12-31）"]);
});

test("不算回饋的句子沒寫「不算」要補；行業代碼拿掉", () => {
  const ue = { type: "merchant", merchantName: "Uber Eats", categoryId: "delivery" };
  assert.deepEqual(splitNotes({ todo: [], exclude: ["外送平台（foodpanda、Uber Eats）"] }, ctxOf(ue)).store, ["不算回饋：外送平台（foodpanda、Uber Eats）"]);
  const px = { type: "merchant", merchantId: "pxmart", merchantName: "全聯", categoryId: "supermarket" };
  assert.deepEqual(splitNotes({ todo: [], exclude: ["限行業代碼5411超市、量販店；全聯、大全聯不適用"] }, ctxOf(px)).store, ["限超市、量販店；全聯、大全聯不適用"]);
});

test("開頭認不出的詞不當範圍句，留在要先符合（不確定就不藏）", () => {
  const { known } = ctxOf(starbucks);
  assert.equal(scopeHead("每月限登錄一次", known), null);
  assert.equal(scopeHead("限新戶", known), null);
  assert.deepEqual(splitNotes({ todo: ["每月限登錄一次"], exclude: [] }, ctxOf(starbucks)).need, ["每月限登錄一次"]);
});

test("類別查詢也認上層類別：查咖啡時餐飲那句算", () => {
  const { store } = splitNotes({ todo: ["餐飲不含美食街"], exclude: [] }, ctxOf({ type: "category", categoryId: "coffee" }));
  assert.deepEqual(store, ["餐飲不含美食街"]);
});

test("tidyNeed 與 needLine", () => {
  assert.equal(tidyNeed("為鑽石會員（會員點數3,000點以上）"), "鑽石會員：會員點數3,000點以上");
  assert.equal(tidyNeed("申請電子帳單"), "申請電子帳單");
  assert.deepEqual(needLine(["A", "B"], true), { kind: "need", text: "要先符合：A；B" });
  assert.deepEqual(needLine([], true, "需要：資產門檻"), { kind: "need", text: "需要：資產門檻" });
  assert.deepEqual(needLine(["設定自動扣繳"], false), { kind: "easy", text: "不用門檻：設定自動扣繳" });
  assert.deepEqual(needLine([], false), { kind: "easy", text: "不用門檻，直接刷" });
});

test("全部卡的全部規則：每句條件不是放進要先符合、就是被判成範圍句（不會丟出例外）", () => {
  const ctx = ctxOf(starbucks);
  let lines = 0;
  for (const card of cards)
    for (const rule of card.rules || []) {
      const plain = plainConditions(rule, card);
      const { need, store } = splitNotes(plain, ctx);
      lines += plain.todo.length;
      assert.ok(need.length + store.length <= plain.todo.length + plain.exclude.length);
    }
  assert.ok(lines > 100);
});
