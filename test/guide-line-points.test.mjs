// sprint 015 T12：LINE Points 文章裡的數字，一律回頭對資料（文章是 markdown，不能在建置時帶入，所以用測試守）
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));
const md = readFileSync("content/guides/line-points.md", "utf8");
const rules = readJson("data/point-rules.json").rules.find((r) => r.id === "line-points");
const ctbc = readJson("data/banks/ctbc.json").cards;
const fubon = readJson("data/banks/fubon.json").cards.find((c) => c.id === "fubon-jcard");
const rate = (card, id) => card.rules.find((r) => r.id === id).rate;

test("LINE Points 文章：點數換算、期限、回饋率與資料一致", () => {
  assert.equal(rules.pointValue.twd, 1);
  assert.match(md, /一點折抵 1 元/);
  assert.equal(rules.expiry.rule.days, 180);
  assert.match(md, new RegExp(`${rules.expiry.rule.days} 天`));
  for (const id of ["ctbc-linepay-visa", "ctbc-linepay-jcb"]) {
    const card = ctbc.find((c) => c.id === id);
    const general = rate(card, `${id}-general`), overseas = rate(card, `${id}-overseas-store`);
    assert.equal(general, 1);
    assert.equal(overseas, 2.8);
    assert.match(md, new RegExp(`\| ${general}% \| ${overseas}% \|`));
    assert.match(md, new RegExp(`一般消費 ${general}% 是 ${3000 * general / 100} 點，國外實體商店 ${overseas}% 是 ${Math.round(3000 * overseas / 100)} 點`));
    assert.match(md, new RegExp(`加碼 ${Number((overseas - general).toFixed(1))}%`));
    assert.equal(card.rules.find((r) => r.id === `${id}-general`).validTo, "2026-12-31");
  }
  assert.match(md, /2026-12-31/);
  assert.equal(rate(fubon, "fubon-jcard-general"), 1);
  // 富邦這條是第三方來源；來源類型只留在資料，文章不標未經官方確認（老闆 2026-12-04）
  assert.equal(fubon.rules.find((r) => r.id === "fubon-jcard-general").sourceType, "third-party");
  assert.match(md, /富邦 J 卡 \| 1% \|/);
  assert.doesNotMatch(md, /未經官方確認|未經官網/);
});

test("LINE Points 文章：不出現內部用語", () => {
  assert.doesNotMatch(md, /研究|搜尋摘要|推測|原頁|inferred/);
});
