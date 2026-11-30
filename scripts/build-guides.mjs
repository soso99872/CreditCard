// 產生商家攻略靜態頁：對 data/guides.json 每個商家，用 today 建 model、寫 <out>/guide/<merchantId>/index.html，並複製 guide.css。
// 瀏覽器打開後 src/guide/guide.mjs 會再用使用者當天日期重算一次；這裡的內容是給搜尋引擎與 JS 載入失敗時看的。
// 用法：node scripts/build-guides.mjs [--today=YYYY-MM-DD] [--out=dist]（先跑 build-public.mjs，它會清空 dist/）
import assert from "node:assert/strict";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadAllData } from "../src/engine/index.mjs";
import { buildGuideModel } from "../src/guide/model.mjs";
import { esc, renderGuidePage, shortName } from "../src/guide/render.mjs";
import { localToday } from "../src/ui/date.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
const today = arg("today") ?? localToday();
const out = resolve(root, arg("out") ?? "dist");
if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) throw new Error(`--today 要寫成 YYYY-MM-DD：${today}`);

const readJson = async (p) => JSON.parse(await readFile(join(root, p), "utf8"));
const data = await loadAllData({ baseUrl: "data/", fetchJson: readJson });
const guides = await readJson("data/guides.json");
assert.equal(esc(`<a href="x">&'`), "&lt;a href=&quot;x&quot;&gt;&amp;&#39;"); // 跳脫是畫面安全的前提，壞了就不要產頁

for (const { merchantId } of guides) {
  const model = buildGuideModel(data, { merchantId, today });
  if (!model) throw new Error(`找不到商家或比對不到：${merchantId}`);
  const html = renderGuidePage(model, { name: shortName(data.merchants.find((m) => m.id === merchantId)) });
  assert.doesNotMatch(html, /undefined|NaN|\[object /, `${merchantId} 頁面有空值`);
  const dir = join(out, "guide", merchantId);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "index.html"), html);
  console.log(`guide/${merchantId}/：${model.direct.length} 張無腦刷、${model.all.length} 張全部（${today}）`);
}
await copyFile(join(root, "guide.css"), join(out, "guide.css"));
