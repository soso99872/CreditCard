// 重產分享圖：data/guides.json 每篇 → public/og/<slug>.png（1200×630）。本機執行，結果進 repo；Cloudflare 建置不跑它（Linux 沒中文字型會變豆腐字）。
// 需要全域 @playwright/cli（npm i -g @playwright/cli）與本機 Chrome，不加專案依賴。
// 用法：node scripts/make-og.mjs [slug…]（不帶 slug＝全部重產）
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { OG_SIZE, ogHtml } from "../src/guide/cover.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const globalRoot = spawnSync("npm root -g", { encoding: "utf8", shell: true }).stdout.trim();
const pwDir = join(globalRoot, "@playwright/cli/node_modules/playwright-core");
const { chromium } = createRequire(join(pwDir, "package.json"))(pwDir);

const only = process.argv.slice(2);
const guides = JSON.parse(readFileSync(join(root, "data/guides.json"), "utf8")).filter((g) => !only.length || only.includes(g.slug));
mkdirSync(join(root, "public/og"), { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: OG_SIZE });
for (const g of guides) {
  await page.setContent(ogHtml(g));
  await page.screenshot({ path: join(root, "public/og", `${g.slug}.png`) });
  console.log("產生 public/og/" + g.slug + ".png");
}
await browser.close();
