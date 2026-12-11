import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { cardFace, cardHighlight, cardFaceHtml } from "../src/ui/card-face.mjs";

const categories = [{ id: "online-shopping", name: "網購" }, { id: "general", name: "一般消費" }];
const gen = (rate, extra = {}) => ({ scope: { type: "general" }, rate, validFrom: null, validTo: null, ...extra });
const cat = (rate, extra = {}) => ({ scope: { type: "category", categories: ["online-shopping"] }, rate, validFrom: null, validTo: null, ...extra });
const today = "2026-12-04";
const hl = (rules) => cardHighlight({ rules }, { today, categories });

describe("cardFace", () => {
  const card = { id: "a", name: "測試卡" };
  const images = { items: [{ cardId: "a", file: "a.webp", sourceUrl: "https://x.test/p" }] };
  test("有圖", () => {
    assert.deepEqual(cardFace(card, { bankName: "國泰世華銀行", images }), {
      kind: "img", src: "/data/card-images/a.webp", width: 640, height: 404, alt: "國泰世華 測試卡 卡面", sourceUrl: "https://x.test/p", portrait: false,
    });
  });
  test("直式卡面帶 portrait，HTML 加 card-face--portrait", () => {
    const face = cardFace(card, { bankName: "國泰世華銀行", images: { items: [{ ...images.items[0], portrait: true }] } });
    assert.equal(face.portrait, true);
    assert.match(cardFaceHtml(face, { size: "sm" }), /class="card-face card-face--sm card-face--portrait"/);
  });
  test("沒圖用銀行色與簡稱", () => {
    assert.deepEqual(cardFace({ id: "b", name: "乙卡" }, { bankName: "國泰世華銀行", images, color: "#123" }), {
      kind: "color", color: "#123", label: "國泰世華", alt: "國泰世華 乙卡 卡面",
    });
  });
  test("images 缺或空也不壞", () => {
    assert.equal(cardFace(card, { bankName: "甲銀行" }).kind, "color");
    assert.equal(cardFace(card, { bankName: "甲銀行", images: { items: [] } }).kind, "color");
  });
});

describe("cardHighlight", () => {
  test("有加碼＋一般", () => assert.equal(hl([gen(1), cat(3.5), cat(2)]), "網購 3.5%・一般 1%"));
  test("商家規則用商家名", () => assert.equal(hl([gen(1), { scope: { type: "merchant", merchants: ["蝦皮"] }, rate: 5 }]), "蝦皮 5%・一般 1%"));
  test("只有一般", () => assert.equal(hl([gen(1.5)]), "一般 1.5%"));
  test("加碼不比一般高只寫一般", () => assert.equal(hl([gen(2), cat(2)]), "一般 2%"));
  test("只有加碼", () => assert.equal(hl([cat(3)]), "網購 3%"));
  test("過期與未開始的規則不算", () => {
    assert.equal(hl([gen(1), cat(5, { validTo: "2026-12-03" }), cat(6, { validFrom: "2026-12-05" })]), "一般 1%");
  });
  test("今天剛好是起迄日算有效", () => assert.equal(hl([gen(1), cat(4, { validFrom: today, validTo: today })]), "網購 4%・一般 1%"));
  test("沒規則回空字串", () => {
    assert.equal(hl([]), "");
    assert.equal(cardHighlight({}, { today, categories }), "");
    assert.equal(hl([gen(1, { validTo: "2026-01-01" })]), "");
  });
});

describe("cardFaceHtml", () => {
  test("有圖與沒圖的值都跳脫", () => {
    const img = cardFaceHtml({ kind: "img", src: "/d/a.webp", width: 320, height: 202, alt: `<b>"A"&'` , sourceUrl: "" });
    assert.ok(img.includes('alt="&lt;b&gt;&quot;A&quot;&amp;&#39;"') && !img.includes("<b>"));
    assert.ok(img.includes('loading="lazy"') && img.includes('width="320"'));
    const span = cardFaceHtml({ kind: "color", color: 'red"x', label: "<i>", alt: "&" });
    assert.ok(span.includes("&lt;i&gt;") && span.includes('aria-label="&amp;"') && span.includes("red&quot;x"));
  });
});
