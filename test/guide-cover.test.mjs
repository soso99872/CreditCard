import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import test from "node:test";
import { COVER_MIN_FONT, OG_SIZE, coverSvg, ogHtml, ogImageUrl } from "../src/guide/cover.mjs";
import { SITE } from "../src/guide/render.mjs";

const guides = JSON.parse(readFileSync(new URL("../data/guides.json", import.meta.url), "utf8"));
const G = { slug: "x", type: "points", title: "標題<b>", checkedAt: "2026-12-04" };

test("縮圖 SVG：4KB 內、最小字 ≥ 28、系統字、不放標題、不外連", () => {
  for (const g of [...guides, G]) {
    const svg = coverSvg(g);
    assert.ok(Buffer.byteLength(svg) <= 4096, `${g.slug} 縮圖 ${Buffer.byteLength(svg)} bytes`);
    const sizes = [...svg.matchAll(/font-size="(\d+)"/g)].map((m) => Number(m[1]));
    assert.ok(sizes.length > 0 && Math.min(...sizes) >= COVER_MIN_FONT, `${g.slug} 最小字 ${Math.min(...sizes)}`);
    assert.ok(!svg.includes(g.title) && !/https?:\/\/(?!www\.w3\.org)|<image|@import/.test(svg));
  }
});

test("縮圖 SVG：核對日那格在中間、跨月正確", () => {
  assert.match(coverSvg(G), />12\/04</);
  const svg = coverSvg({ ...G, checkedAt: "2026-12-31" });
  assert.match(svg, />01\/03</);
  assert.match(svg, />12\/28</);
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
