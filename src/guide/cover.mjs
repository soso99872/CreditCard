// 攻略封面：站內縮圖 SVG（建置時由 guides.json 產生）與分享圖（og:image）的網址／頁面。純函式，不碰檔案。
// SVG 放在 <img> 裡讀不到 CSS 變數，所以色碼直接寫，對應 DESIGN.md 色彩 token（同值）。
import { GUIDE_TYPE, SITE, esc } from "./render.mjs";

const C = { bg: "#f2f1ee", surface: "#ffffff", sunken: "#e8e6e1", text: "#1b1b1a", text2: "#57554f", brand: "#1f55c9" };
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang TC','Noto Sans TC','Microsoft JhengHei',sans-serif";
const WEEK = "日一二三四五六";
const DAY_MS = 86400000;

export const COVER_MIN_FONT = 28; // 以 1200 寬計，縮成 340px 寬仍讀得到

/** 站內縮圖：分類小標、大日期、一排 7 天日期條（核對日那格 brand 底）。不放標題、不畫卡面。 */
export function coverSvg(guide) {
  const [y, m, d] = guide.checkedAt.split("-").map(Number);
  const t0 = Date.UTC(y, m - 1, d);
  const cells = [-3, -2, -1, 0, 1, 2, 3].map((k, i) => {
    const dt = new Date(t0 + k * DAY_MS);
    const on = k === 0;
    const x = 60 + i * 156;
    const fg = on ? C.surface : C.text;
    return `<rect x="${x}" y="440" width="144" height="130" rx="16" fill="${on ? C.brand : C.sunken}"/>` +
      `<text x="${x + 72}" y="505" text-anchor="middle" font-size="40" font-weight="700" fill="${fg}">${String(dt.getUTCMonth() + 1).padStart(2, "0")}/${String(dt.getUTCDate()).padStart(2, "0")}</text>` +
      `<text x="${x + 72}" y="548" text-anchor="middle" font-size="30" fill="${fg}">週${WEEK[dt.getUTCDay()]}</text>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" font-family="${FONT}">` +
    `<rect width="1200" height="630" fill="${C.bg}"/>` +
    `<text x="60" y="110" font-size="48" font-weight="700" fill="${C.brand}">${esc(GUIDE_TYPE[guide.type])}</text>` +
    `<text x="60" y="320" font-size="190" font-weight="700" fill="${C.text}">${String(m).padStart(2, "0")}/${String(d).padStart(2, "0")}</text>` +
    `<text x="60" y="395" font-size="40" fill="${C.text2}">最後核對</text>${cells}</svg>`;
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
h1{text-wrap:balance;font-size:68px;line-height:1.3;font-weight:700;max-width:1000px}
.s{font-size:40px;font-weight:700;color:${C.text2}}
</style><body><p class="t">${esc(GUIDE_TYPE[guide.type])}</p><h1>${esc(guide.title)}</h1><p class="s">刷哪張</p></body></html>`;
}
