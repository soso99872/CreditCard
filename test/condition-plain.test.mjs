// 條件四段式（sprint 018）：回饋怎麼來／要做的事／上限／不算回饋
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { plainConditions } from "../src/ui/condition-plain.mjs";

test("誠品自動扣繳照設計圖 2a 手寫", () => {
  assert.deepEqual(plainConditions({ id: "kgi-eslite-autodebit" }), {
    how: "基本 0.3% ＋ 自動扣繳加碼 2%",
    todo: ["卡費設定用凱基銀行帳戶自動扣繳"],
    cap: ["加碼每月最多 400 點，約刷 20,000 元就到頂"],
    exclude: ["繳保費"],
  });
});

test("規則轉換：加碼上限換算約刷多少到頂、條件分段、內部字整句不顯示", () => {
  const rule = {
    id: "x", rate: 3, baseRate: 1, conditionTags: ["autopay"],
    cap: { amount: 300, unit: "point", period: "month" },
    conditions: ["需設定本行帳戶自動扣繳", "依收單機構MCC碼認定", "不含保費", "外幣交易另計國外2.5%，本條保守以國內計", "上限300點/月"],
  };
  const p = plainConditions(rule, { pointValue: { twdPerPoint: 1 } });
  assert.equal(p.how, "基本 1% ＋ 自動扣繳加碼 2%");
  assert.deepEqual(p.todo, ["設定本行帳戶自動扣繳"]);
  assert.deepEqual(p.cap, ["加碼每月最多 300 點，約刷 15,000 元就到頂"]);
  assert.deepEqual(p.exclude, ["保費"]);
});

test("沒有加碼結構：只寫回饋率；無上限就不出上限段", () => {
  const p = plainConditions({ id: "y", rate: 1.2, cap: null, conditionTags: [], conditions: [] });
  assert.deepEqual(p, { how: "回饋 1.2%", todo: [], cap: [], exclude: [] });
});

test("全部已核對卡的每條規則：四段都不露內部用語、不出現 NaN／undefined", () => {
  const bad = /MCC|本條|保守|第三方(稱|整理|資料)|待確認|認定|本站|核對|推測|NaN|undefined/;
  for (const f of readdirSync("data/banks")) {
    for (const c of JSON.parse(readFileSync(`data/banks/${f}`, "utf8")).cards ?? []) {
      if (!c.verified) continue;
      for (const r of c.rules) {
        const p = plainConditions(r, c);
        const text = [p.how, ...p.todo, ...p.cap, ...p.exclude].join("｜");
        assert.doesNotMatch(text, bad, r.id);
      }
    }
  }
});

test("為什麼是 X%：只剩「回饋 X%」不出現；有組成或上限才有內容", async () => {
  const { whyText } = await import("../src/ui/condition-plain.mjs");
  assert.equal(whyText({ how: "回饋 10%", cap: [] }), "");
  assert.equal(whyText({ how: "回饋 10%", cap: ["每月最多 500 點"] }), "每月最多 500 點");
  assert.equal(whyText({ how: "基本 0.3% ＋ 自動扣繳加碼 2%", cap: [] }), "基本 0.3% ＋ 自動扣繳加碼 2%");
});
