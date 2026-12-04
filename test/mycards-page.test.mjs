// sprint 014 T03：我的卡頁——規則卡畫面資料、機票小算式、頁面檔結構
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { loadAllData } from "../src/engine/index.mjs";
import { renderSiteNav } from "../src/ui/site-nav.mjs";
import { pointRuleCards, PENDING_TEXT } from "../src/mycards/point-rules.mjs";
import { ruleCardView, mileWorthText, parseAmount, programExpired, NO_SOURCE_TEXT } from "../src/mycards/page.mjs";

const read = (p) => readFile(new URL("../" + p, import.meta.url), "utf8");
const data = await loadAllData({ baseUrl: "./data/", fetchJson: async (u) => JSON.parse(await read(u)) });
const rules = JSON.parse(await read("data/point-rules.json"));
const views = (ids, today = "2026-12-01") => pointRuleCards(data.cards, ids, rules).map((e) => ruleCardView(e, today));
const norm = (h) => h.replace(/\s+/g, " ").replace(/> </g, "><").trim();
const text = (v) => JSON.stringify(v);

describe("規則卡畫面資料（AC-06a、16a、17）", () => {
  test("只加 CUBE：小樹點卡有 1 點值、即時折抵、長榮 380 點換 1,000 哩、每哩 0.38，沒有「＝多少元」", () => {
    const [v, ...rest] = views(["cathay-cube"]);
    assert.equal(rest.length, 0);
    assert.equal(v.kind, "known");
    const all = v.rows.map((r) => `${r.label} ${r.value}`).join("\n");
    assert.match(all, /1 點值 1 點 = 1 元/);
    assert.match(all, /即時折抵/);
    assert.match(all, /換哩程：長榮 380 點換 1,000 哩・每哩成本 0.38 元/);
    assert.match(all, /每哩成本 0.39 元/);
    assert.match(all, /每哩成本 1 元/);
    assert.ok(!text(v).includes("＝"));
    assert.ok(v.calc && v.calc.programs.length === 3);
    assert.equal(v.source.url.startsWith("https://"), true);
    assert.equal(v.source.checkedAt, "2026-11-30");
  });

  test("OPENPOINT 的卡：「這種點數的用法還沒整理」＋是哪張卡", () => {
    const [v] = views(["ctbc-uniopen"]);
    assert.equal(v.kind, "pending");
    assert.equal(v.text, PENDING_TEXT);
    assert.equal(v.title, "OPENPOINT");
    assert.deepEqual(v.cards, ["中國信託 uniopen 聯名卡"]);
  });

  test("三張卡：小樹點、玉山e point 是已整理，現金積點是還沒整理", () => {
    const v = views(["cathay-cube", "esun-unicard", "hsbc-cashback-titanium"]);
    assert.deepEqual(v.map((x) => [x.title, x.kind]), [["國泰小樹點（信用卡）", "known"], ["玉山 e point", "known"], ["現金積點", "pending"]]);
  });

  test("推測與否只留在資料，畫面文字不出現「未經官方確認」（老闆 2026-12-04）", () => {
    const [v] = views(["cathay-cube"]);
    assert.ok(v.rows.some((r) => r.inferred));
    assert.ok(v.rows.find((r) => r.label === "1 點值" && !r.inferred));
    assert.doesNotMatch(JSON.stringify(views(allCashbackCard().concat(["cathay-cube"]))), /未經官方確認|未經官網/);
  });

  test("現金回饋有官方來源網址（BUG-01）；規則沒有網址時寫「以各銀行公告為準」", () => {
    const v = views(allCashbackCard())[0];
    assert.match(v.source.url, /^https:\/\/www\.esunbank\.com\//);
    assert.equal(v.source.noSourceText, "");
    assert.equal(v.source.label, "官方來源（玉山 U Bear 範例）", "T13 F2：範例來源寫明是哪張卡");
    const [other] = views(["cathay-cube"]);
    assert.equal(other.source.label, "官方來源", "沒有 sourceLabel 的照舊");
    const noUrl = { ...rules, rules: rules.rules.map((r) => (r.unit === "現金回饋" ? { ...r, sourceUrl: null } : r)) };
    const [w] = pointRuleCards(data.cards, allCashbackCard(), noUrl).map((e) => ruleCardView(e, "2026-12-01"));
    assert.equal(w.source.url, null);
    assert.equal(w.source.noSourceText, NO_SOURCE_TEXT);
  });

  test("過期的哩程方案不顯示、沒有方案就沒有小算式；還沒開始的方案照樣顯示", () => {
    const [late] = views(["cathay-cube"], "2028-01-01");
    assert.ok(!late.rows.some((r) => r.label.startsWith("換哩程：")));
    assert.ok(late.rows.some((r) => r.value === "目前沒有進行中的換哩程方案"));
    assert.equal(late.calc, null);
    assert.equal(programExpired({ to: "2027-12-31" }, "2027-12-31"), false);
    assert.equal(programExpired({ to: "2027-12-31" }, "2028-01-01"), true);
    const [early] = views(["cathay-cube"], "2026-12-01");
    assert.ok(early.rows.some((r) => r.label === "換哩程：長榮" && r.note.includes("2027-01-01")));
  });

  test("台新 Point 沒有每哩成本欄位：用 1 點 1 元換算並寫明", () => {
    const id = data.cards.find((c) => c.rewardUnit === "台新Point" || c.rules?.some((r) => r.rewardUnit === "台新Point"))?.id;
    const [v] = views([id]);
    assert.ok(v.rows.some((r) => r.label === "換哩程：華航" && r.value.includes("依 1 點 1 元換算")));
  });
});

describe("機票小算式（決定 6 a，只在畫面算）", () => {
  test("省下的錢除以哩數跟每哩成本比", () => {
    assert.match(mileWorthText(12000, 30000, 0.38), /每哩價值約 0.4 元，每哩成本 0.38 元：換哩程比即時折抵划算/);
    assert.match(mileWorthText(9000, 30000, 0.38), /沒有比即時折抵划算/);
    assert.equal(mileWorthText(NaN, 30000, 0.38), "");
    assert.equal(mileWorthText(12000, 0, 0.38), "");
  });
  test("欄位文字：千分位、全形數字可以，非正數或亂打回 NaN", () => {
    assert.equal(parseAmount("12,000"), 12000);
    assert.equal(parseAmount("１２０００"), 12000);
    assert.ok(Number.isNaN(parseAmount("")));
    assert.ok(Number.isNaN(parseAmount("-5")));
    assert.ok(Number.isNaN(parseAmount("abc")));
  });
});

describe("頁面檔", () => {
  test("my-cards/index.html 的頁首與 renderSiteNav({current:'myCards', live:true}) 結構一致", async () => {
    const page = await read("my-cards/index.html");
    const m = page.match(/<header class="app-header site-nav">[\s\S]*?<\/header>/);
    assert.ok(m, "找不到頁首");
    assert.equal(norm(m[0]), norm(renderSiteNav({ current: "myCards", live: true })));
  });

  test("頁面引用三份樣式與 page.mjs（絕對路徑，/my-cards/ 底下才找得到）、寫明資料只存在瀏覽器", async () => {
    const page = await read("my-cards/index.html");
    for (const ref of ['href="/styles.css"', 'href="/nav.css"', 'href="/mycards.css"', 'src="/src/mycards/page.mjs"']) assert.ok(page.includes(ref), ref);
    assert.ok(page.includes("資料只存在你的瀏覽器，不用註冊、不上傳"));
    assert.ok(page.includes("這個瀏覽器不能記住"));
    assert.ok(!page.includes("＝"));
  });

  test("page.mjs 不用 innerHTML、不自己碰 localStorage、不新增儲存鍵", async () => {
    const src = await read("src/mycards/page.mjs");
    assert.ok(!/innerHTML|insertAdjacentHTML/.test(src));
    assert.ok(!/localStorage\.|cardpick:/.test(src.replace(/^\s*\/\/.*$/gm, "").replace(/getSafeLocalStorage/g, "")));
  });

  test("build-public 白名單有 my-cards/index.html 與 mycards.css", async () => {
    const src = await read("scripts/build-public.mjs");
    assert.ok(src.includes('"mycards.css"') && src.includes('"my-cards/index.html"'));
  });
});

function allCashbackCard() {
  return [data.cards.find((c) => c.rewardUnit === "現金回饋").id];
}

test("T03-R1：資料裡的研究筆記 note 不進畫面（只有換哩程方案的期間說明會顯示）", () => {
  const all = views(data.cards.map((c) => c.id));
  const text = JSON.stringify(all);
  for (const k of ["搜尋摘要", "原頁", "研究"]) assert.ok(!text.includes(k), k);
});
