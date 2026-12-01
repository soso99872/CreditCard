// sprint 014 T01：共用導覽 renderSiteNav 與 index.html 頁首結構一致
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { renderSiteNav, NAV_URLS } from "../src/ui/site-nav.mjs";

const norm = (h) => h.replace(/\s+/g, " ").replace(/> </g, "><").trim();

describe("src/ui/site-nav.mjs", () => {
  test("三個連結、網址對、目前頁有 aria-current", () => {
    for (const key of ["home", "guide", "myCards"]) {
      const html = renderSiteNav({ current: key });
      for (const url of Object.values(NAV_URLS)) assert.ok(html.includes(`href="${url}"`));
      assert.equal(html.match(/aria-current="page"/g).length, 1);
      assert.ok(html.includes(`href="${NAV_URLS[key]}" aria-current="page"`));
    }
  });

  test("live 才有張數徽章與核對日位置", () => {
    assert.ok(!renderSiteNav({ current: "guide" }).includes("toolbar-my-cards-count"));
    const live = renderSiteNav({ current: "home", live: true });
    assert.ok(live.includes('id="toolbar-my-cards-count"') && live.includes('id="checked-at"'));
  });

  test("index.html 的頁首與 renderSiteNav({current:'home', live:true}) 結構一致", async () => {
    const page = await readFile(new URL("../index.html", import.meta.url), "utf8");
    const m = page.match(/<header class="app-header site-nav">[\s\S]*?<\/header>/);
    assert.ok(m, "找不到頁首");
    assert.equal(norm(m[0]), norm(renderSiteNav({ current: "home", live: true })));
    assert.ok(page.includes('href="nav.css"'));
  });
});
