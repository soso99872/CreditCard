// 把網站真的會載入的檔案複製到 dist/，Cloudflare Pages 只發布 dist/（伺服器、驗證腳本、測試不公開）。
// 推薦引擎和 UI 在瀏覽器跑，src/ 的 .mjs 必須留著。
// 用白名單：新增網頁要用的檔案時，記得加進下面的清單，不然線上會 404。
// 用法：node scripts/build-public.mjs（不需要安裝任何套件）
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "dist");

const rootFiles = ["index.html", "styles.css", "guide.css", "nav.css", "mycards.css", "my-cards/index.html"];
// 整個資料夾複製，但只收這些副檔名
const dirs = {
  src: [".mjs"],
  data: [".json"],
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
      if (name.startsWith(".")) return false;
      return statSync(src).isDirectory() || exts.some((e) => name.endsWith(e));
    },
  });
}

// 商家攻略頁與 sitemap.xml（正式站只跑這一條建置指令）
execFileSync(process.execPath, [join(root, "scripts", "build-guides.mjs"), "--out=" + out], { stdio: "inherit" });

let n = 0;
(function count(p) { for (const e of readdirSync(p, { withFileTypes: true })) e.isDirectory() ? count(join(p, e.name)) : n++; })(out);
console.log("dist/ 完成：" + n + " 個檔案");
