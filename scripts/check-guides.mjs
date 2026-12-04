// 攻略頁實跑驗證：把專案複製到暫存目錄、加一篇沒有 merchantId 的假文章，真的跑 Astro 建置，檢查產出（不污染正式資料）。
// 用法：npm run check:guides（約 10 秒，不放進 npm test）。失敗結束碼 1。
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = mkdtempSync(join(tmpdir(), "cardpick-guides-"));
const SLUG = "check-no-merchant";
const TITLE = "實跑驗證：沒有商家的文章";
const errors = [];
const must = (ok, msg) => { if (!ok) errors.push(msg); };

try {
  for (const f of ["astro.config.mjs", "package.json", "src", "scripts", "content", "data"]) cpSync(join(root, f), join(tmp, f), { recursive: true });
  symlinkSync(join(root, "node_modules"), join(tmp, "node_modules"), "junction");
  const guides = JSON.parse(readFileSync(join(tmp, "data/guides.json"), "utf8"));
  guides.push({ slug: SLUG, type: "card-change", title: TITLE, summary: "假文章摘要，用來驗證沒有商家的文章", tags: [], keywords: [], checkedAt: "2026-12-04", relatedCards: ["cathay-shopee"], sources: ["https://example.com/official"] });
  writeFileSync(join(tmp, "data/guides.json"), JSON.stringify(guides));
  writeFileSync(join(tmp, `content/guides/${SLUG}.md`), "## 小標題\n\n這是 **粗體** 與 [連結](https://example.com/x)。\n\n- 清單一\n- 清單二\n\n| 欄 A | 欄 B |\n|---|---|\n| 1 | 2 |\n");
  writeFileSync(join(tmp, "data/savings-days.json"), "[]"); // 順便驗：沒有省錢日時蝦皮頁正常

  execFileSync(process.execPath, [join(root, "node_modules/astro/bin/astro.mjs"), "build"], {
    cwd: tmp, stdio: "pipe", env: { ...process.env, ASTRO_TELEMETRY_DISABLED: "1", CARDPICK_TODAY: "2026-12-04" },
  }); // 結束碼非 0 會丟錯 → 走到 catch

  const read = (slug) => readFileSync(join(tmp, ".astro-out/guide", slug, "index.html"), "utf8");
  for (const slug of [SLUG, "shopee"]) {
    must(existsSync(join(tmp, ".astro-out/guide", slug, "index.html")), `${slug}：沒有產出`);
    if (!existsSync(join(tmp, ".astro-out/guide", slug, "index.html"))) continue;
    const html = read(slug);
    must(!/undefined|NaN|\[object/.test(html), `${slug}：出現 undefined／NaN`);
    must(/<title>[^<]+｜刷哪張<\/title>/.test(html), `${slug}：title 不對`);
    must(/<meta name="description" content="[^"]{5,}">/.test(html), `${slug}：缺 description`);
    must(html.includes(`<link rel="canonical" href="https://creditcardpick.pages.dev/guide/${slug}/">`), `${slug}：canonical 不對`);
    must((html.match(/<main[\s>]/g) || []).length === 1, `${slug}：<main> 不是剛好 1 個`);
    must(/<div class="guide-body">\s*\S/.test(html), `${slug}：.guide-body 是空的`);
  }
  const a = read(SLUG);
  must(a.includes(`<h1 class="guide-title">${TITLE}</h1>`), "假文章：h1 不是文章標題");
  must(a.includes("<strong>粗體</strong>") && a.includes('href="https://example.com/x"') && a.includes("<table>") && a.includes("<li>清單一</li>"), "假文章：內文 md 沒轉成粗體／連結／表格／清單");
  must(!/class="steps"|class="step"|guide-days/.test(a), "假文章：不該有蝦皮步驟區塊");
  const s = read("shopee");
  must(s.includes('class="steps"') && s.includes("<h1"), "蝦皮頁：步驟區塊或 h1 不見了");
  must(!/class="day-list"/.test(s), "蝦皮頁：沒有省錢日時不該有清單");
} catch (e) {
  errors.push("Astro 建置失敗：" + String(e.stderr || e.message).split("\n").slice(-12).join("\n"));
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
if (errors.length) { console.error("check:guides 失敗：\n- " + errors.join("\n- ")); process.exit(1); }
console.log(`check:guides 通過（假文章 ${SLUG} 與蝦皮頁，Astro 實跑建置）`);
