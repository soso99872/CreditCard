// 產生 sitemap.xml 與商家攻略靜態頁（舊產生器，Astro 會蓋掉同網址）：對 data/guides.json 每篇有 merchantId 的文章，用 today 建 model、寫 <out>/guide/<slug>/index.html。
// 瀏覽器打開後 src/guide/guide.mjs 會再用使用者當天日期重算一次；這裡的內容是給搜尋引擎與 JS 載入失敗時看的。
// 用法：node scripts/build-guides.mjs [--today=YYYY-MM-DD] [--out=dist]（guide.css 由 build-public.mjs 複製；它跑完會自動呼叫本檔）
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadAllData } from "../src/engine/index.mjs";
import { buildGuideModel, buildSavingsModel } from "../src/guide/model.mjs";
import { SITE, coinName, esc, renderGuidePage, shortName } from "../src/guide/render.mjs";
import { taiwanToday } from "../src/ui/date.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
const today = arg("today") ?? taiwanToday();
const out = resolve(root, arg("out") ?? "dist");
if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) throw new Error(`--today 要寫成 YYYY-MM-DD：${today}`);

const readJson = async (p) => JSON.parse(await readFile(join(root, p), "utf8"));
const data = await loadAllData({ baseUrl: "data/", fetchJson: readJson });
const guides = await readJson("data/guides.json");
const pointRules = await readJson("data/point-rules.json");
const images = await readJson("data/card-images.json").catch(() => ({ items: [] })); // 卡面圖清單，缺檔就全用銀行色卡
const savings = buildSavingsModel(await readJson("data/savings-days.json"), today);
assert.equal(esc(`<a href="x">&'`), "&lt;a href=&quot;x&quot;&gt;&amp;&#39;"); // 跳脫是畫面安全的前提，壞了就不要產頁

for (const guide of guides.filter((g) => g.merchantId)) {
  const { merchantId } = guide;
  const model = buildGuideModel(data, { merchantId, today, images });
  if (!model) throw new Error(`找不到商家或比對不到：${merchantId}`);
  const html = renderGuidePage(guide, model, savings, { name: shortName(data.merchants.find((m) => m.id === merchantId)), coin: coinName(pointRules, merchantId) });
  assert.doesNotMatch(html, /undefined|NaN|\[object /, `${merchantId} 頁面有空值`);
  const dir = join(out, "guide", guide.slug);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "index.html"), html);
  console.log(`guide/${guide.slug}/：${model.direct.length} 張無腦刷、${model.all.length} 張全部、${savings.list.length} 筆省錢日（${today}）`);
}
// /guide/ 首頁（src/pages/guide/index.astro，T09）還沒有就不列，免得 sitemap 指到不存在的頁
const hub = existsSync(join(root, "src/pages/guide/index.astro")) ? [`${SITE}/guide/`] : [];
const urls = [`${SITE}/`, ...hub, ...guides.map((g) => `${SITE}/guide/${g.slug}/`)];
const locs = urls.map((u) => `<url><loc>${u}</loc></url>`).join("\n");
await writeFile(join(out, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${locs}\n</urlset>\n`);
