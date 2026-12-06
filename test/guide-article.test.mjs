// sprint 015 T07：文章頁模板（種類、核對日、相關卡、來源）、沒有 merchantId 的文章、即時區塊與找卡頁第一名一致
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { loadAllData, recommend } from "../src/engine/index.mjs";
import { buildGuideModel, buildSavingsModel } from "../src/guide/model.mjs";
import { SITE, assertFilled, guideHead, renderArticleFoot, renderArticleHead, renderGuideMain, shortName } from "../src/guide/render.mjs";
import { buildResultList } from "../src/ui/result-list.mjs";

const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));
const data = await loadAllData({ baseUrl: "data/", fetchJson: async (p) => readJson(p) });
const guides = readJson("data/guides.json");
const days = readJson("data/savings-days.json");
const TODAY = "2026-12-04";
// 沒有 merchantId 的文章（換卡、LINE Points 這類）：只用在測試，不放進正式 guides.json
const FIXTURE = { slug: "fixture-no-merchant", type: "card-change", title: "測試文章：沒有商家", summary: "沒有商家的文章摘要", tags: [], keywords: [], checkedAt: "2026-12-04", relatedCards: [], sources: ["https://www.cathaybk.com.tw/cathaybk/"] };

describe("guides.json 與 content/guides", () => {
  test("每篇都有內文檔，且有種類、核對日、官方來源", () => {
    for (const g of guides) {
      assert.ok(existsSync(`content/guides/${g.slug}.md`), `${g.slug} 缺 content/guides/${g.slug}.md`);
      assert.ok(readFileSync(`content/guides/${g.slug}.md`, "utf8").trim().length > 0);
      assert.ok(g.type && g.checkedAt && g.sources.length > 0);
    }
  });
});

describe("沒有 merchantId 的文章", () => {
  test("head：title 用文章標題、description 用摘要、canonical 用 slug", () => {
    assert.deepEqual(guideHead(FIXTURE, null), { title: "測試文章：沒有商家｜刷哪張", desc: "沒有商家的文章摘要", canonical: `${SITE}/guide/fixture-no-merchant/` });
  });
  test("固定區：h1、種類、核對日都有、官方來源不上畫面（018）；沒有即時區塊的任何元素；不出現 undefined", () => {
    const head = renderArticleHead(FIXTURE, { live: false, today: "2026-12-04" });
    const foot = renderArticleFoot(FIXTURE, { cards: [{ name: "測試卡" }], name: undefined });
    const html = head + foot;
    assert.match(head, /<h1 class="guide-title">測試文章：沒有商家<\/h1>/);
    assert.ok(html.includes("換卡攻略") && html.includes("2026-12-04") && !html.includes("cathaybk.com.tw") && html.includes("測試卡"));
    assert.ok(html.includes('href="/"') && html.includes('href="/my-cards/"'), "沒有商家：試算連到首頁");
    assert.doesNotMatch(html, /undefined|NaN|\[object |guide-days|class="steps"|pick-answer/);
  });
  test("有即時區塊的文章，h1 不在固定區（已在即時區塊裡）", () => {
    assert.doesNotMatch(renderArticleHead(guides[0], { live: true, today: "2026-12-04" }), /<h1/);
  });
  test("assertFilled：空字串、undefined 都丟錯", () => {
    assert.doesNotThrow(() => assertFilled("x", { a: "有" }));
    assert.throws(() => assertFilled("x", { a: "" }), /a 是空的/);
    assert.throws(() => assertFilled("x", { a: undefined }), /a 是空的/);
  });
});

describe("AC-04：即時區塊第一名＝找卡頁同條件第一名", () => {
  for (const onlyDirect of [true, false]) {
    test(`蝦皮 3000 元，無腦刷${onlyDirect ? "開" : "關"}`, () => {
      const find = buildResultList(recommend({ ...data, query: "蝦皮", cardIds: null, today: TODAY, amount: 3000 }).recommendations, onlyDirect)[0];
      const m = buildGuideModel(data, { merchantId: "shopee", today: TODAY });
      assert.equal((onlyDirect ? m.direct : m.all)[0].cardName, find.cardName);
      assert.ok(renderGuideMain(m, buildSavingsModel(days, TODAY), { name: shortName(data.merchants.find((x) => x.id === "shopee")), coin: "蝦幣", onlyDirect }).includes(`<b>${find.cardName}</b>`));
    });
  }
  test("Astro 產出的頁（dist）第 3 步的卡＝找卡頁同條件第一名", (t) => {
    if (!existsSync("dist/guide/shopee/index.html")) return t.skip("沒有 dist：先跑 node scripts/build-public.mjs");
    const { today } = readJson("dist/build-info.json");
    const find = buildResultList(recommend({ ...data, query: "蝦皮", cardIds: null, today, amount: 3000 }).recommendations, true)[0];
    assert.ok(readFileSync("dist/guide/shopee/index.html", "utf8").includes(`<b>${find.cardName}</b>`));
  });
});

test("guideHead 吃得下 null（無商家文章傳 null 不丟錯）", () => {
  const h = guideHead(FIXTURE, null, null);
  assert.equal(h.desc, FIXTURE.summary);
  assert.doesNotThrow(() => guideHead(FIXTURE, undefined, undefined));
  assert.doesNotThrow(() => renderGuideMain(buildGuideModel(data, { merchantId: "shopee", today: TODAY }), buildSavingsModel([], TODAY), null));
});

describe("AC-02：dist 的文章頁與 sitemap", () => {
  test("每篇都有 title、description、canonical，關 JS 看得到內文與固定區；sitemap 列每一篇", (t) => {
    if (!existsSync("dist/sitemap.xml")) return t.skip("沒有 dist：先跑 node scripts/build-public.mjs");
    const sitemap = readFileSync("dist/sitemap.xml", "utf8");
    for (const g of guides) {
      const html = readFileSync(`dist/guide/${g.slug}/index.html`, "utf8");
      assert.match(html, /<title>[^<]+｜刷哪張<\/title>/);
      assert.match(html, /<meta name="description" content="[^"]+">/);
      assert.ok(html.includes(`<link rel="canonical" href="${SITE}/guide/${g.slug}/">`));
      assert.match(html, /<div class="guide-body">\s*\S[\s\S]*?<\/div>\s*<section class="guide-related"/); // .guide-body 非空
      assert.ok(html.includes("guide-related") && !html.includes("guide-sources") && !html.includes("官方來源"));
      assert.ok(sitemap.includes(`<loc>${SITE}/guide/${g.slug}/</loc>`));
    }
    // /guide/ 首頁（T09）有原始碼才該列，沒有就不能列
    assert.equal(sitemap.includes(`<loc>${SITE}/guide/</loc>`), existsSync("src/pages/guide/index.astro"));
  });
});
