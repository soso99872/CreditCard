// sprint 014 T04：蝦皮省錢攻略頁渲染
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { SITE, coinName, esc, guideHead, mdText, renderGuideMain, renderGuidePage, shortName } from "../src/guide/render.mjs";
import { buildGuideModel, buildSavingsModel } from "../src/guide/model.mjs";
import { loadAllData } from "../src/engine/index.mjs";

const day = (name, start, end) => ({ name, start, end, dataDate: "2026-12-01", sourceUrl: "https://shopee.tw/blog/1212-sale/" });
const DAYS = [day("雙 12 領券", "2026-11-14", "2026-12-12"), day("雙 12 返場", "2026-12-13", "2026-12-14")];
const card = (cardName, group = "direct") => ({
  cardName, group, face: { kind: "color", color: "#345", label: "國泰", alt: `國泰 ${cardName} 卡面` }, checkedAt: "2026-11-20", need: "月刷滿 3 萬", gain: "回饋約 NT$146 等值現金積點",
  notes: [{ tag: "必須", text: "需設定自動扣繳" }, { tag: "不含", text: "不含外送" }],
});
const base = { merchantId: "shopee", today: "2026-12-01", amount: 3000, updated: "2026-10-14", direct: [card("甲卡")], all: [card("乙卡")] };
const guide = JSON.parse(readFileSync("data/guides.json", "utf8")).find((g) => g.slug === "shopee");
const page = (m = base, days = DAYS) => renderGuidePage(guide, m, buildSavingsModel(days, m.today), { name: "蝦皮", coin: "蝦幣" });

test("esc 跳脫五個特殊字元", () => {
  assert.equal(esc(`<a href="x">&'`), "&lt;a href=&quot;x&quot;&gt;&amp;&#39;");
});

test("mdText：同年省略年份，跨年補年份", () => {
  assert.equal(mdText("2026-12-12", "2026-12-01"), "12/12");
  assert.equal(mdText("2027-01-05", "2026-12-01"), "2027/1/5");
});

test("AC-01：四步依序出現，步驟標題含券、蝦幣、刷、點數；頁首導覽目前頁是攻略", () => {
  const html = page();
  const titles = [...html.matchAll(/<h2 class="step-title" id="step-\d">(.*?)<\/h2>/g)].map((m) => m[1]);
  assert.equal(titles.length, 4);
  // 018：先看重點 4 條、目錄連到每一步的錨點、麵包屑
  assert.equal((html.match(/<ol class="key-list">(.*?)<\/ol>/)[1].match(/<li>/g) || []).length, 4);
  [1, 2, 3, 4].forEach((n) => assert.ok(html.includes(`href="#step-${n}"`)));
  assert.ok(html.includes('<p class="crumb"><a href="/guide/">攻略</a>'));
  ["券", "蝦幣", "刷", "點數"].forEach((k, i) => assert.ok(titles[i].includes(k), titles[i]));
  assert.ok(html.includes('href="/guide/" data-tab="guide" aria-current="page"'));
  assert.match(html, /<title>蝦皮怎麼省最多？刷哪張卡、什麼時候刷，一頁看完｜刷哪張<\/title>/);
  assert.ok(html.includes(`<link rel="canonical" href="${SITE}/guide/shopee/">`));
  assert.doesNotMatch(html, /undefined|NaN|\[object /);
});

test("AC-02：第 3 步只有一張卡＝direct 第 1 名，按鈕帶 ?q=蝦皮&amount=3000", () => {
  const html = page();
  assert.ok(html.includes("<b>甲卡</b>") && !html.includes("乙卡"));
  assert.ok(html.includes("NT$3,000") && html.includes("回饋約 <strong class=\"pick-gain-n num\">NT$146</strong> 等值現金積點"));
  assert.ok(html.includes('href="/?q=%E8%9D%A6%E7%9A%AE&amp;amount=3000&amp;scope=all"'));
  assert.ok(html.includes("需設定自動扣繳") && !html.includes("不含外送"), "只列必須條件");
});

test("direct 空：用 all 第 1 名並標「有條件」；都沒有：一句說明＋同一個按鈕", () => {
  const gated = page({ ...base, direct: [], all: [card("乙卡", "gated")] });
  assert.ok(gated.includes("<b>乙卡</b>") && gated.includes("有條件") && gated.includes("月刷滿 3 萬"));
  const none = page({ ...base, direct: [], all: [] });
  assert.ok(none.includes("目前沒有整理到蝦皮的刷卡回饋") && none.includes("看全部卡"));
});

test("AC-05：第 2 步每個數字旁有來源連結；1 蝦幣折 1 元不標未經官方確認（老闆 2026-12-04）；頁面沒有 50%", () => {
  const html = page();
  const step2 = html.match(/<li class="step"><span class="step-n num" aria-hidden="true">2<\/span>[\s\S]*?<\/li><\/ul>/)[0];
  const items = step2.match(/<li>[\s\S]*?<\/li>/g);
  assert.equal(items.length, 4);
  for (const li of items.slice(0, 3)) assert.ok(li.includes('href="https://shopee.tw/blog/how-to-use-shopeey/"'), li);
  assert.match(items[3], /1 蝦幣折 1 元/);
  assert.doesNotMatch(html, /未經官方確認|tag-unverified/);
  assert.doesNotMatch(html, /50%/);
  for (const t of ["25%", "2,000 蝦幣", "七日無上限", "3 個月到期"]) assert.ok(step2.includes(t), t);
});

test("下一個省錢日與第 1 步：進行中寫「進行中・到」，還沒開始寫「還有 N 天」，全過期整塊不顯示", () => {
  const ongoing = page();
  assert.ok(ongoing.includes("進行中・到 12/12"));
  assert.ok(ongoing.includes("現在有雙 12 領券（到 12/12）") && !ongoing.includes("雙 12 領券：進行中"), "第 1 步只寫到哪天，不帶起訖與來源");
  const soon = page({ ...base, today: "2026-12-13" }, [day("下檔", "2026-12-20", "2026-12-25")]);
  assert.ok(soon.includes("還有 7 天") && !soon.includes("進行中"));
  const none = page({ ...base, today: "2026-12-15" });
  assert.ok(!none.includes("下一個省錢日") && none.includes("最近沒有大型促銷，有新活動會放在這裡。"));
  assert.ok(!none.includes("活動資料") && !none.includes("官方部落格"), "018：內部資料來源說明不上畫面");
});

test("近期清單每筆有名稱、起訖日、來源；頁尾與步驟 4 按鈕", () => {
  const html = page();
  assert.match(html, /<li><span class="day-name">雙 12 返場<\/span><span class="day-range num">12\/13～12\/14<\/span><a class="src" href="https:\/\/shopee\.tw\/blog\/1212-sale\/"/);
  assert.ok(html.includes('href="/my-cards/"'));
  assert.ok(html.includes("疊加順序依蝦皮結帳頁實際顯示為準；刷卡回饋以銀行公告為準"));
  assert.ok(html.includes("卡面圖僅供參考"));
});

test("第 3 步推薦卡帶小卡面：有圖是 <img>（src 指向 /data/card-images/、alt 跳脫），沒圖是銀行色卡", () => {
  const img = { kind: "img", src: "/data/card-images/x.webp", width: 320, height: 202, alt: "國泰 <甲卡> 卡面", sourceUrl: "https://example.com" };
  const withImg = page({ ...base, direct: [{ ...card("甲卡"), face: img }] });
  assert.ok(withImg.includes('<img class="card-face card-face--sm" src="/data/card-images/x.webp"'));
  assert.ok(withImg.includes('alt="國泰 &lt;甲卡&gt; 卡面"'));
  assert.match(page(), /<span class="card-face card-face--sm card-face--color"[^>]*aria-label="國泰 甲卡 卡面"/);
});

test("資料欄位會被跳脫", () => {
  const html = page(base, [day("<b>x</b>", "2026-12-01", "2026-12-02")]);
  assert.ok(!html.includes("<b>x</b>") && html.includes("&lt;b&gt;"));
});

test("T04-R1：頁首含我的卡徽章位置；第 3 步放該卡核對日；不再有「刷卡回饋資料更新」", () => {
  const html = page();
  assert.ok(html.includes('id="toolbar-my-cards-count"') && !html.includes('id="checked-at"'));
  assert.ok(html.includes('<div class="app guide"'));
  assert.ok(!html.includes("刷卡回饋資料更新") && !html.includes("guide-updated"));
  assert.ok(!html.includes("資料核對"), "018：卡片核對日是內部資訊，不上畫面");
});

test("Astro 產出的 dist/guide/shopee 的 title／description／canonical 與 guideHead 相同，且確實是 Astro 產的（沒有 dist 就略過）", async (t) => {
  const file = "dist/guide/shopee/index.html";
  if (!existsSync(file)) return t.skip("沒有 dist：先跑 node scripts/build-public.mjs");
  const readJson = async (p) => JSON.parse(readFileSync(p, "utf8"));
  const data = await loadAllData({ baseUrl: "data/", fetchJson: readJson });
  const { today } = await readJson("dist/build-info.json"); // 建置當天，不猜「今天」
  const m = buildGuideModel(data, { merchantId: "shopee", today });
  const head = guideHead(guide, m, { name: shortName(data.merchants.find((x) => x.id === "shopee")), coin: coinName(await readJson("data/point-rules.json"), "shopee") });
  const html = readFileSync(file, "utf8");
  assert.ok(html.startsWith("<!DOCTYPE html>"), "Astro 產的頁以大寫 DOCTYPE 開頭（舊產生器是小寫）");
  assert.ok(html.includes(`<title>${esc(head.title)}</title>`));
  assert.ok(html.includes(`<meta name="description" content="${esc(head.desc)}">`));
  assert.ok(html.includes(`<link rel="canonical" href="${head.canonical}">`));
  assert.match(head.desc, /蝦幣/); // 幣名來自點數規則
});

test("沒有平台幣的商家：少「用幣折抵」那一步、編號接續、不出現 undefined 與蝦幣", () => {
  const html = renderGuideMain(base, buildSavingsModel(DAYS, base.today), { name: "全聯", coin: null });
  const nums = [...html.matchAll(/<span class="step-n num"[^>]*>(\d)<\/span>/g)].map((x) => x[1]);
  assert.deepEqual(nums, ["1", "2", "3"]);
  assert.doesNotMatch(html, /undefined|null|蝦幣|折抵/);
  assert.match(html, /先領券、最後刷卡/);
  assert.equal(guideHead({ ...guide, slug: "x" }, base, { name: "全聯", coin: null }).desc.includes("折抵"), false);
});

test("蝦幣上限數字與蝦皮來源只在蝦皮出現；其他商家有平台幣只寫幣名與通用句", () => {
  const days = buildSavingsModel(DAYS, base.today);
  const other = renderGuideMain({ ...base, merchantId: "momo" }, days, { name: "momo", coin: "momo幣" });
  assert.match(other, /momo幣/);
  assert.match(other, /依該平台規定/);
  assert.doesNotMatch(other, /25%|2,000|3 個月|how-to-use-shopeey|未經官方確認|undefined|null/);
  const shopee = renderGuideMain(base, days, { name: "蝦皮", coin: "蝦幣" });
  for (const t of ["25%", "2,000 蝦幣", "3 個月", "how-to-use-shopeey"]) assert.ok(shopee.includes(t), t);
});
