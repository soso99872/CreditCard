import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import test from "node:test";
import { COVER_MIN_FONT, OG_SIZE, coverSvg, ogHtml, ogImageUrl, titleLines } from "../src/guide/cover.mjs";
import { GUIDE_TYPE, SITE } from "../src/guide/render.mjs";

const guides = JSON.parse(readFileSync(new URL("../data/guides.json", import.meta.url), "utf8"));
const G = { slug: "x", type: "points", title: "標題<b>", checkedAt: "2026-12-04" };

test("縮圖 SVG：4KB 內、最小字 ≥ 96、系統字、不外連", () => {
  for (const g of [...guides, G, { ...G, coverStat: { value: "12%" } }]) {
    const svg = coverSvg(g);
    assert.ok(Buffer.byteLength(svg) <= 4096, `${g.slug} 縮圖 ${Buffer.byteLength(svg)} bytes`);
    const sizes = [...svg.matchAll(/font-size="(\d+)"/g)].map((m) => Number(m[1]));
    assert.ok(sizes.length > 0 && Math.min(...sizes) >= COVER_MIN_FONT, `${g.slug} 最小字 ${Math.min(...sizes)}`);
    assert.ok(!/https?:\/\/(?!www\.w3\.org)|<image|@import/.test(svg));
  }
});

test("縮圖 SVG：不放核對日、日期條、文章標題（旁邊文章卡已有標題）；分類名在裡面", () => {
  for (const g of [...guides, G]) {
    const svg = coverSvg(g);
    const [, m, d] = g.checkedAt.split("-");
    assert.ok(!svg.includes("最後核對") && !svg.includes(`${m}/${d}`) && !svg.includes(`${Number(m)}/${Number(d)}`) && !/週[日一二三四五六]/.test(svg), g.slug);
    assert.ok(!svg.includes(g.title), `${g.slug} 縮圖不該含標題`);
    assert.ok(svg.includes(GUIDE_TYPE[g.type]) && svg.includes("<path"), `${g.slug} 要有分類名與圖示`);
  }
  assert.ok(!coverSvg(G).includes("標題"));
});

test("縮圖 SVG：不同種類圖示不同；有／沒有重點數字", () => {
  const A = { ...G, type: "points" };
  const B = { ...G, slug: "y", type: "channel" };
  assert.notEqual(coverSvg(A), coverSvg(B));
  assert.ok(!/font-size="150"/.test(coverSvg(A)));
  assert.ok(coverSvg({ ...A, coverStat: { value: "12%" } }).includes(">12%<"));
});

test("標題斷行：在「？」後斷、不拆子句、最多 3 行", () => {
  const t = "蝦皮怎麼省最多？刷哪張卡、什麼時候刷，一頁看完";
  assert.deepEqual(titleLines(t, 14), ["蝦皮怎麼省最多？", "刷哪張卡、什麼時候刷，", "一頁看完"]);
  assert.ok(titleLines("字".repeat(100), 13).length <= 3);
  assert.ok(ogHtml({ ...G, title: t }).includes("蝦皮怎麼省最多？<br>刷哪張卡"));
});

test("分享圖頁：標題要跳脫、不含數字欄位", () => {
  const h = ogHtml(G);
  assert.ok(h.includes("標題&lt;b&gt;") && !h.includes("<b>"));
});

test("og:image 絕對網址、尺寸 1200×630", () => {
  assert.equal(ogImageUrl(G), `${SITE}/og/x.png`);
  assert.deepEqual(OG_SIZE, { width: 1200, height: 630 });
});

test("guides.json 每篇都有分享圖 PNG（public/og/<slug>.png），尺寸 1200×630", () => {
  for (const g of guides) {
    const f = new URL(`../public/og/${g.slug}.png`, import.meta.url);
    assert.ok(existsSync(f), `${g.slug} 沒有分享圖，請跑 node scripts/make-og.mjs ${g.slug}`);
    const b = readFileSync(f);
    assert.equal(b.subarray(1, 4).toString(), "PNG");
    assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [1200, 630], `${g.slug} 尺寸不對`);
  }
});
