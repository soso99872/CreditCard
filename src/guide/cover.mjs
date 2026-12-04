// 攻略封面：站內縮圖 SVG（建置時由 guides.json 產生）與分享圖（og:image）的網址／頁面。純函式，不碰檔案。
// SVG 放在 <img> 裡讀不到 CSS 變數，所以色碼直接寫，對應 DESIGN.md 色彩 token（同值）。
import { GUIDE_TYPE, SITE, esc } from "./render.mjs";

const C = { bg: "#f2f1ee", surface: "#ffffff", sunken: "#e8e6e1", text: "#1b1b1a", text2: "#57554f", brand: "#1f55c9" };
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang TC','Noto Sans TC','Microsoft JhengHei',sans-serif";
export const COVER_MIN_FONT = 96; // 以 1200 寬計；縮圖在文章卡 200px 寬時字約 16px

/** 標題斷行：先在「？！，。：」後斷（子句不拆開），子句太長才硬切；每行最多 max 個全形字寬（半形英數算 0.55）、最多 3 行。 */
const w = (str) => [...str].reduce((n, c) => n + (c.charCodeAt(0) < 256 ? 0.55 : 1), 0);
export function titleLines(title, max) {
  const parts = title.match(/[^？！，。：]+[？！，。：]?|[？！，。：]/g) ?? [title];
  const lines = [];
  for (let p of parts) {
    while (w(p) > max) { let n = 1; while (w(p.slice(0, n + 1)) <= max) n++; lines.push(p.slice(0, n)); p = p.slice(n); }
    if (lines.length && w(lines.at(-1)) + w(p) <= max && !/[？！。]$/.test(lines.at(-1))) lines[lines.length - 1] += p;
    else lines.push(p);
  }
  return lines.slice(0, 3);
}

/** Lucide（ISC）圖示 path，24×24 格；依攻略種類選一個。 */
const ICON = {
  points: '<circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18"/><path d="M7 6h1v4"/><path d="m16.71 13.88.7.71-2.82 2.82"/>',
  channel: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
  "card-change": '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  news: '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
};

/** 站內縮圖（只給 /guide/ 文章卡，旁邊就有標題，所以不放標題）：Lucide 圖示＋分類大字＋可選大數字 guide.coverStat = { value }。
 *  value 只放不會過期的數字（例如固定的回饋率上限），會變的不要放。viewBox 1200×300，不放核對日。 */
export function coverSvg(guide) {
  const stat = guide.coverStat;
  const s = stat ? `<text x="1140" y="196" font-size="150" font-weight="700" fill="${C.brand}" text-anchor="end">${esc(stat.value)}</text>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 300" font-family="${FONT}">` +
    `<rect width="1200" height="300" fill="${C.bg}"/><rect width="24" height="300" fill="${C.brand}"/>` +
    `<g transform="translate(80 65) scale(7.5)" fill="none" stroke="${C.brand}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON[guide.type] ?? ""}</g>` +
    `<text x="300" y="195" font-size="112" font-weight="700" fill="${C.text}">${esc(GUIDE_TYPE[guide.type])}</text>${s}</svg>`;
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
</style><body><p class="t">${esc(GUIDE_TYPE[guide.type])}</p><h1>${titleLines(guide.title, 13).map(esc).join("<br>")}</h1><p class="s">刷哪張</p></body></html>`;
}
