// 把網站真的會載入的檔案複製到 dist/，Cloudflare Pages 只發布 dist/（伺服器、驗證腳本、測試不公開）。
// 推薦引擎和 UI 在瀏覽器跑，src/ 的 .mjs 必須留著。
// 用白名單：新增網頁要用的檔案時，記得加進下面的清單，不然線上會 404。
// 用法：npm ci && node scripts/build-public.mjs（攻略中心要 Astro，需先 npm ci）
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { coverSvg } from "../src/guide/cover.mjs";
import { taiwanToday } from "../src/ui/date.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "dist");
// 建置日（台灣日期；Cloudflare 建置機是 UTC）：build-guides、Astro、search-index 都用同一個，--today=YYYY-MM-DD 可覆寫
const today = process.argv.find((a) => a.startsWith("--today="))?.split("=")[1] ?? taiwanToday();
if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) throw new Error(`--today 要寫成 YYYY-MM-DD：${today}`);
const astroBin = join(root, "node_modules", "astro", "bin", "astro.mjs");
if (!existsSync(astroBin)) throw new Error("找不到 Astro，請先 npm ci");

const rootFiles = ["index.html", "styles.css", "find.css", "guide.css", "nav.css", "mycards.css", "card-sheet.css", "my-cards/index.html"];
// 整個資料夾複製，但只收這些副檔名
const dirs = {
  src: [".mjs"],
  data: [".json", ".webp"], // .webp＝卡面圖 data/card-images/
  vendor: [".js", ".css", ".png", "LICENSE"],
};

rmSync(out, { recursive: true, force: true });
mkdirSync(out);
for (const f of rootFiles) {
  if (!existsSync(join(root, f))) throw new Error("找不到 " + f);
  mkdirSync(dirname(join(out, f)), { recursive: true });
  cpSync(join(root, f), join(out, f));
}
for (const [d, exts] of Object.entries(dirs)) {
  cpSync(join(root, d), join(out, d), {
    recursive: true,
    filter: (src) => {
      const name = src.split(/[\\/]/).pop();
      if (name.startsWith(".") || src.replaceAll("\\", "/").endsWith("src/pages")) return false; // src/pages 是 Astro 原始碼，不公開
      return statSync(src).isDirectory() || exts.some((e) => name.endsWith(e));
    },
  });
}

// sitemap.xml 與商家攻略頁（舊產生器；/guide/shopee/ 下一步由 Astro 蓋掉，正式站只跑這一條建置指令）
execFileSync(process.execPath, [join(root, "scripts", "build-guides.mjs"), "--out=" + out, "--today=" + today], { stdio: "inherit" });

// 攻略中心由 Astro 產生（astro.config.mjs 的 outDir），整個產出合進 dist/（原始碼不會進 outDir）
const astroOut = join(root, ".astro-out");
rmSync(astroOut, { recursive: true, force: true });
execFileSync(process.execPath, [astroBin, "build"], {
  cwd: root, stdio: "inherit", env: { ...process.env, ASTRO_TELEMETRY_DISABLED: "1", CARDPICK_TODAY: today },
});
cpSync(astroOut, out, { recursive: true });

// 分享圖 PNG（本機預先產出，scripts/make-og.mjs）在 public/og/，Astro 會原樣帶進 outDir；站內縮圖 SVG 每次建置由 guides.json 重算
for (const g of JSON.parse(readFileSync(join(root, "data/guides.json"), "utf8"))) writeFileSync(join(out, "guide", g.slug, "cover.svg"), coverSvg(g));

// 搜尋索引（文章＋沒過期的優惠）；--today=YYYY-MM-DD 可覆寫建置日（預設台灣時間今天）
execFileSync(process.execPath, [join(root, "scripts", "build-search-index.mjs"), "--out=" + out, "--today=" + today], { stdio: "inherit" });

// 建置日寫進產物，測試讀它（不猜「今天」）
writeFileSync(join(out, "build-info.json"), JSON.stringify({ today }) + "\n");

// 合併後整頁檢查：不管哪一條建置產的攻略頁，都不能有空值
(function check(p) {
  for (const e of readdirSync(p, { withFileTypes: true })) {
    const f = join(p, e.name);
    if (e.isDirectory()) check(f);
    else if (e.name.endsWith(".html") && /undefined|NaN|\[object /.test(readFileSync(f, "utf8"))) throw new Error(f + " 有空值（undefined／NaN／[object）");
  }
})(join(out, "guide"));

let n = 0;
(function count(p) { for (const e of readdirSync(p, { withFileTypes: true })) e.isDirectory() ? count(join(p, e.name)) : n++; })(out);
console.log("dist/ 完成：" + n + " 個檔案");
