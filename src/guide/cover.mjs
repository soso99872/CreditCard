// 攻略封面：站內縮圖 SVG（建置時由 guides.json 產生）與分享圖（og:image）的網址／頁面。純函式，不碰檔案。
// SVG 放在 <img> 裡讀不到 CSS 變數，所以色碼直接寫，對應 DESIGN.md 色彩 token（同值）。
import { GUIDE_TYPE, SITE, esc } from "./render.mjs";

const C = { bg: "#f2f1ee", surface: "#ffffff", sunken: "#e8e6e1", text: "#1b1b1a", text2: "#57554f", brand: "#1f55c9" };
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang TC','Noto Sans TC','Microsoft JhengHei',sans-serif";
export const COVER_MIN_FONT = 28; // 以 1200 寬計，縮成 340px 寬仍讀得到

/** 標題斷行：先在「？！，。」後斷（子句不拆開），子句太長才硬切；每行最多 max 字、最多 3 行。 */
export function titleLines(title, max) {
  const parts = title.match(/[^？！，。]+[？！，。]?|[？！，。]/g) ?? [title];
  const lines = [];
  for (let p of parts) {
    while (p.length > max) { lines.push(p.slice(0, max)); p = p.slice(max); }
    if (lines.length && lines.at(-1).length + p.length <= max && !/[？！。]$/.test(lines.at(-1))) lines[lines.length - 1] += p;
    else lines.push(p);
  }
  return lines.slice(0, 3);
}

/** 站內縮圖（只給 /guide/ 文章卡）：分類小標、文章標題、可選重點數字 guide.coverStat = { value, label }。不放核對日。 */
export function coverSvg(guide) {
  const lines = titleLines(guide.title, 15);
  const stat = guide.coverStat;
  const top = stat ? 210 : 260;
  const t = lines.map((l, i) => `<text x="60" y="${top + i * 96}" font-size="72" font-weight="700" fill="${C.text}">${esc(l)}</text>`).join("");
  const s = stat ? `<text x="60" y="570" font-size="110" font-weight="700" fill="${C.brand}">${esc(stat.value)}</text>` +
    `<text x="${60 + 62 * String(stat.value).length + 24}" y="570" font-size="40" fill="${C.text2}">${esc(stat.label)}</text>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" font-family="${FONT}">` +
    `<rect width="1200" height="630" fill="${C.bg}"/><rect width="24" height="630" fill="${C.brand}"/>` +
    `<text x="60" y="110" font-size="48" font-weight="700" fill="${C.brand}">${esc(GUIDE_TYPE[guide.type])}</text>${t}${s}</svg>`;
}

/** 分享圖（public/og/<slug>.png）的絕對網址；Facebook、LINE、X 都要絕對網址。 */
export const ogImageUrl = (guide) => `${SITE}/og/${guide.slug}.png`;
export const OG_SIZE = { width: 1200, height: 630 };

/** 分享圖的版面（scripts/make-og.mjs 用瀏覽器對它截圖）。只放分類、標題、網站名，不放會變的數字。 */
export function ogHtml(guide) {
  return `<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;background:${C.bg};font-family:${FONT};color:${C.text};display:flex;flex-direction:column;justify-content:space-between;padding:72px 80px;border-left:24px solid ${C.brand}}
.t{font-size:44px;font-weight:700;color:${C.brand}}
h1{font-size:68px;line-height:1.3;font-weight:700;max-width:1000px}
.s{font-size:40px;font-weight:700;color:${C.text2}}
</style><body><p class="t">${esc(GUIDE_TYPE[guide.type])}</p><h1>${titleLines(guide.title, 14).map(esc).join("<br>")}</h1><p class="s">刷哪張</p></body></html>`;
}
