// sprint 015 T09：攻略中心首頁的純函式（優惠狀態、過期、日期條、搜尋、渲染）與建置產物
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { offerState, visibleOffers, upcomingDays, renderOffer, renderArticle, renderDayStrip, searchHub, suggestWords, NO_RESULT_SUGGESTIONS, NO_ONGOING_TEXT, titleHtml } from "../src/guide/hub.mjs";
import { renderArticleMeta } from "../src/guide/render.mjs";

const offer = (id, startDate, endDate, extra = {}) => ({ id, title: `優惠 ${id}`, merchants: [], cards: [], startDate, endDate, sourceUrl: "https://example.com/a?x=1&y=2", keywords: ["蝦皮"], ...extra });
const OFFERS = [offer("c", "2026-12-01", "2027-06-30"), offer("a", "2026-01-01", "2026-12-12"), offer("b", "2027-01-01", "2027-03-31"), offer("old", "2026-01-01", "2026-12-01")];
const GUIDE = { slug: "shopee", type: "channel", title: "蝦皮怎麼省最多", summary: "先領券", tags: ["電商"], keywords: ["蝦皮", "LINE Points"], checkedAt: "2026-12-04" };

describe("O2／AC-05：優惠狀態與過期", () => {
  test("結束日當天仍算進行中，隔天 ended", () => {
    assert.equal(offerState(OFFERS[3], "2026-12-01").state, "ongoing");
    assert.equal(offerState(OFFERS[3], "2026-12-02").state, "ended");
  });
  test("還沒開始標「X 月 X 日開始」", () => {
    assert.deepEqual(offerState(OFFERS[2], "2026-12-04"), { state: "upcoming", text: "1 月 1 日開始" });
  });
  test("visibleOffers：過期的拿掉，依結束日近到遠", () => {
    assert.deepEqual(visibleOffers(OFFERS, "2026-12-02").map((o) => o.id), ["a", "b", "c"]);
    assert.deepEqual(visibleOffers(OFFERS, "2026-12-13").map((o) => o.id), ["b", "c"]);
  });
});

test("日期條：今天＋接下來的日子（同天合併），今天格寫進行中幾項", () => {
  const days = upcomingDays(OFFERS, "2026-12-04");
  assert.deepEqual(days.map((d) => d.date), ["2026-12-04", "2026-12-12", "2027-01-01", "2027-03-31", "2027-06-30"]);
  assert.equal(days[0].text, "進行中 2 項");
  assert.equal(days[2].text, "1 項開始");
  assert.match(renderDayStrip(days, "2026-12-04"), /data-today="true"[\s\S]*12\/12/);
});

test("沒有進行中優惠：今天格說明不重複寫「今天」", () => {
  const days = upcomingDays([offer("x", "2026-01-01", "2026-06-30")], "2026-07-01");
  assert.equal(days[0].text, NO_ONGOING_TEXT);
  assert.ok(!renderDayStrip(days, "2026-07-01").includes("<em>今天</em>"));
});

test("標題「刷哪張卡」包 nowrap，其餘照常 esc", () => {
  assert.equal(titleHtml("刷哪張卡 <b>"), '<span class="nw">刷哪張卡</span> &lt;b&gt;');
});

describe("搜尋（AC-16）", () => {
  const index = { guides: [GUIDE], offers: OFFERS };
  test("空字串回 null", () => assert.equal(searchHub(index, "  ", "2026-12-04"), null));
  test("蝦皮：攻略、優惠兩組都有；過期的優惠不出現", () => {
    const r = searchHub(index, "蝦皮", "2026-12-13");
    assert.equal(r.guides.length, 1);
    assert.deepEqual(r.offers.map((o) => o.id), ["b", "c"]);
  });
  test("normalize：大小寫、空白、全形不影響", () => assert.equal(searchHub(index, "ｌｉｎｅ points", "2026-12-04").guides.length, 1));
  test("搜 zzz：兩組都空，建議詞都不空", () => {
    const r = searchHub(index, "zzz", "2026-12-04");
    assert.deepEqual([r.guides.length, r.offers.length], [0, 0]);
  });
  test("套用目前種類：攻略只留該種類、優惠不給；all 照舊", () => {
    const idx = { guides: [GUIDE, { ...GUIDE, slug: "n", type: "news" }], offers: OFFERS };
    const all = searchHub(idx, "蝦皮", "2026-12-04");
    assert.equal(all.guides.length, 2);
    const news = searchHub(idx, "蝦皮", "2026-12-04", "news");
    assert.deepEqual(news.guides.map((g) => g.slug), ["n"]);
    assert.deepEqual(news.offers, []);
  });
  test("只有標點／空白（normalize 後為空）回 null，畫面回到清單", () => {
    for (const q of ["，。！", "  ", "- -"]) assert.equal(searchHub(index, q, "2026-12-04"), null, q);
  });
  test("建議詞：每個種類下都搜得到結果（不會點了又是死路）", () => {
    const idx = { guides: [GUIDE, { ...GUIDE, slug: "n", type: "news", title: "換卡", tags: [], keywords: [], summary: "" }], offers: OFFERS };
    for (const type of ["all", "news", "points", "channel"]) {
      const words = suggestWords(idx, "2026-12-04", type);
      assert.ok(words.every((w) => NO_RESULT_SUGGESTIONS.includes(w)), type);
      for (const w of words) {
        const r = searchHub(idx, w, "2026-12-04", type);
        assert.ok(r.guides.length + r.offers.length > 0, `${type}:${w}`);
      }
    }
    assert.deepEqual(suggestWords({ guides: [], offers: [] }, "2026-12-04", "all"), []);
  });
  test("種類篩掉：該詞在全部有、在該種類沒有（畫面據此顯示「改搜全部」）", () => {
    const idx = { guides: [GUIDE], offers: OFFERS };
    const t = GUIDE.type === "points" ? "news" : "points";
    const r = searchHub(idx, "蝦皮", "2026-12-04", t);
    assert.equal(r.guides.length + r.offers.length, 0);
    assert.ok(searchHub(idx, "蝦皮", "2026-12-04", "all").guides.length > 0);
  });
  test("逐欄比對：跨欄湊出來的字不算命中", () => {
    const g = { ...GUIDE, title: "甲乙", summary: "丙丁", tags: ["戊"], keywords: ["己"] };
    assert.equal(searchHub({ guides: [g], offers: [] }, "乙丙", "2026-12-04").guides.length, 0);
    assert.equal(searchHub({ guides: [g], offers: [] }, "丙丁", "2026-12-04").guides.length, 1);
  });
  test("種類名也比得到（換卡攻略）", () => assert.equal(searchHub({ guides: [{ ...GUIDE, type: "card-change" }], offers: [] }, "換卡", "2026-12-04").guides.length, 1));
});

test("渲染：資料欄位跳脫、連結 rel、縮圖引用 cover.svg、第一張不 lazy", () => {
  const html = renderOffer(offer("x", "2026-01-01", "2026-12-12", { title: '<b>"x"</b>' }), "2026-12-04");
  assert.ok(html.includes("&lt;b&gt;") && html.includes('rel="noopener"') && html.includes("x=1&amp;y=2") && html.includes("到 12/12"));
  const a = renderArticle(GUIDE, "2026-12-04", { eager: true });
  assert.ok(a.includes('src="/guide/shopee/cover.svg"') && !a.includes("lazy") && a.includes("通路攻略") && a.includes("月</time>更新") && !a.includes("核對")); // 018：核對日是內部字
  assert.ok(renderArticle(GUIDE, "2026-12-04").includes('loading="lazy"'));
});

test("文章頁種類與更新月份：寫「M 月更新」，不寫「核對」（018 內部字不上畫面）", () => {
  const meta = renderArticleMeta(GUIDE, "2026-12-04");
  assert.match(meta, /通路攻略<\/span><span><time class="num" datetime="2026-12-04">12 月<\/time>更新/);
  assert.ok(!meta.includes("核對"));
});

test("建置產物 dist/guide/index.html（沒有 dist 就略過：先跑 node scripts/build-public.mjs）", (t) => {
  if (!existsSync("dist/guide/index.html")) return t.skip("沒有 dist");
  const html = readFileSync("dist/guide/index.html", "utf8");
  const { today } = JSON.parse(readFileSync("dist/build-info.json", "utf8"));
  assert.ok(html.includes("近期優惠") && html.includes("hub-article") && html.includes("這類還沒有文章") && html.includes('rel="canonical" href="https://creditcardpick.pages.dev/guide/"'));
  assert.doesNotMatch(html, /undefined|NaN|\[object /);
  const idx = JSON.parse(readFileSync("dist/search-index.json", "utf8"));
  assert.equal([...html.matchAll(/class="hub-offer"/g)].length, idx.offers.length, `優惠筆數＝search-index（${today}）`);
});
