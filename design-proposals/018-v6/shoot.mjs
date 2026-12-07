// 018 v6 結果頁方向圖：本機真頁面注入（不改正式程式）。node design-proposals/018-v6/shoot.mjs <before|A|B> [BASE]
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire("C:/nvm4w/nodejs/node_modules/@playwright/cli/node_modules/");
const { chromium } = require("playwright-core");
const DIR_NAME = process.argv[2] ?? "before", BASE = process.argv[3] ?? "http://localhost:8188";
const OUT = new URL("../../../../sprints/018-cardpick-new-layout/shots/", import.meta.url).pathname.slice(1);
const read = (n) => readFileSync(new URL(n, import.meta.url), "utf8");
// 共用資料 common.js ＋方向 dir-X.js 包成一個 async 函式字串注入
const inject = DIR_NAME === "before" ? null : `(async () => {${read("./common.js")}\n${read(`./dir-${DIR_NAME}.js`)}})()`;
const browser = await chromium.launch({ channel: "chrome" });
const out = {};
for (const [w, h] of [[1440, 900], [390, 844]]) {
  const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w > 800 ? 1 : 2, locale: "zh-TW" });
  const p = await c.newPage();
  await p.goto(BASE + "/?q=" + encodeURIComponent("星巴克") + "&scope=all&amount=800");
  await p.waitForSelector("#answer-body *");
  // 老闆看的情境：無腦刷關掉（含要做事的卡），第 1 名元大鑽金智富 icash 11.2%
  await p.click("#gated-hint-btn");
  await p.waitForTimeout(800);
  if (inject) out[w] = await p.evaluate(inject);
  await p.waitForTimeout(800);
  // 手機下方分頁列是固定的，整頁截圖會卡在中間；截圖時改貼在頁底（只影響截圖）
  if (w < 800) await p.addStyleTag({ content: "body{position:relative}.site-nav-tabs{position:absolute!important}" });
  await p.screenshot({ path: `${OUT}direction-result-${DIR_NAME}-${w}.png`, fullPage: true });
  if (process.env.DUMP && w === 1440) out.dump = await p.evaluate(() => document.querySelector("main").outerHTML.replace(/<svg[\s\S]*?<\/svg>/g, "<svg/>").replace(/\s+/g, " "));
  await c.close();
}
await browser.close();
console.log(JSON.stringify(out, null, 1).slice(0, 20000));
