// sprint 011 T04：商家攻略頁渲染
import { test } from "node:test";
import assert from "node:assert/strict";
import { SITE, esc, renderGuidePage } from "../src/guide/render.mjs";

const base = { merchantId: "shopee", today: "2026-12-30", direct: [], all: [], amount: 1000 };

test("esc 跳脫五個特殊字元", () => {
  assert.equal(esc(`<a href="x">&'`), "&lt;a href=&quot;x&quot;&gt;&amp;&#39;");
});

test("沒卡時頁面仍可產生，title 與 canonical 正確、無空值", () => {
  const html = renderGuidePage(base, { name: "蝦皮" });
  assert.match(html, /<title>蝦皮刷哪張信用卡？2026 回饋整理｜刷哪張<\/title>/);
  assert.ok(html.includes(`<link rel="canonical" href="${SITE}/guide/shopee/">`));
  assert.doesNotMatch(html, /undefined|NaN|\[object /);
});

test("商家名含特殊字元會被跳脫，不會變成標籤", () => {
  const html = renderGuidePage(base, { name: "<b>x</b>" });
  assert.ok(!html.includes("<b>x</b>"));
  assert.ok(html.includes("&lt;b&gt;"));
});

test("跨年日期：title 年份跟著 today", () => {
  assert.match(renderGuidePage({ ...base, today: "2027-01-02" }, { name: "蝦皮" }), /蝦皮刷哪張信用卡？2027 回饋整理/);
});
