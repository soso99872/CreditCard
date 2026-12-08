// 018 v7 看卡彈窗方向圖：本機真頁面注入（不改正式程式）。node design-proposals/018-v7/shoot.mjs <before|A|B> [BASE]
// 截圖存本資料夾：<方向>-<browse|own>-<寬>[-<第幾張>].png；browse＝沒持有、從找卡（全聯）點開；own＝已持有（選了 JCB 卡面）、從我的卡點開
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire("C:/nvm4w/nodejs/node_modules/@playwright/cli/node_modules/");
const { chromium } = require("playwright-core");
const DIR_NAME = process.argv[2] ?? "before", BASE = process.argv[3] ?? "http://localhost:8188";
const OUT = new URL("./", import.meta.url).pathname.slice(1);
const read = (n) => readFileSync(new URL(n, import.meta.url), "utf8");
const browser = await chromium.launch({ channel: "chrome" });
const out = [], errs = [];
for (const STATE of ["browse", "own"]) {
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w > 800 ? 1 : 2, locale: "zh-TW", reducedMotion: "reduce" });
    const p = await c.newPage();
    p.on("pageerror", (e) => errs.push(e.message));
    await p.addInitScript((own) => {
      localStorage.setItem("cardpick:my-cards", JSON.stringify(own ? ["cathay-cube", "fubon-jcard", "esun-unicard"] : ["fubon-jcard", "esun-unicard"]));
      if (own) localStorage.setItem("cardpick:card-choice", JSON.stringify({ "cathay-cube": { face: "jcb", network: "jcb" } }));
    }, STATE === "own");
    const name = `${DIR_NAME}-${STATE}-${w}`;
    if (STATE === "own") {
      await p.goto(BASE + "/my-cards/");
      await p.waitForSelector("#my-cards-list .wall-card");
      if (DIR_NAME === "before") await p.evaluate(() => document.querySelector("#my-cards-list .wall-card[data-card-id=cathay-cube]").click());
    } else {
      await p.goto(BASE + "/?q=" + encodeURIComponent("全聯") + "&scope=all&amount=1000");
      await p.waitForSelector("#answer-body *");
      if (DIR_NAME === "before") { out.push(`${name}：找卡頁目前點卡不開看卡彈窗，略過`); await c.close(); continue; }
    }
    await p.waitForTimeout(600);
    if (DIR_NAME !== "before") {
      const js = `(async () => { const V7 = ${read("./data.json")}; const STATE = ${JSON.stringify(STATE)};\n${read("./common.js")}\n${read(`./dir-${DIR_NAME}.js`)}})()`;
      out.push(name + " " + JSON.stringify(await p.evaluate(js)));
      await p.waitForFunction(() => [...document.querySelectorAll("#v7 img")].every((i) => i.complete && i.naturalWidth > 0));
    }
    await p.screenshot({ path: `${OUT}${name}.png` });
    // 第 2 張起：A 捲到底；B 切第 2、3 頁籤
    if (DIR_NAME === "A") {
      await p.evaluate(() => { const b = document.querySelector("#v7 .a-box"); b.scrollTop = b.scrollHeight; });
      await p.screenshot({ path: `${OUT}${name}-2.png` });
    } else if (DIR_NAME === "B") {
      for (const k of [1, 2]) { await p.click(`#v7 .b-tab >> nth=${k}`); await p.screenshot({ path: `${OUT}${name}-${k + 1}.png` }); }
    }
    await c.close();
  }
}
await browser.close();
console.log(out.join("\n"));
console.log("頁面錯誤：", errs.length ? errs : 0);
