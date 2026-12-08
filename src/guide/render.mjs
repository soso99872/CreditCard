// 蝦皮省錢攻略頁畫面（sprint 014 T04）：純函式（不碰 DOM、fs），model → HTML 字串。
// 建置時（scripts/build-guides.mjs）與瀏覽器（guide.mjs 用當天日期重算後重畫）共用同一份，所有資料都經 esc()。
// 頁首用共用導覽 renderSiteNav；元件沿用 styles.css（.btn），版面在 guide.css。
import { renderSiteNav } from "../ui/site-nav.mjs";
import { cardFaceHtml } from "../ui/card-face.mjs";

export const SITE = "https://creditcardpick.pages.dev";
const SHOPEE_COIN_SOURCE = "https://shopee.tw/blog/how-to-use-shopeey/";
const fmt = new Intl.NumberFormat("en-US");

export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** 頁面上用的短名稱：「蝦皮購物」→ 別名第一個「蝦皮」（按鈕的 ?q= 用它）。 */
export const shortName = (merchant) => merchant.aliases?.[0] || merchant.name;

/** 「12/31」；跟 today 不同年寫「2027/12/31」。 */
export function mdText(date, today) {
  const [y, m, d] = date.split("-").map(Number);
  return `${y === Number(today.slice(0, 4)) ? "" : `${y}/`}${m}/${d}`;
}

const range = (d, today) => (d.start === d.end ? mdText(d.start, today) : `${mdText(d.start, today)}～${mdText(d.end, today)}`);
const src = (url, label = "來源") => `<a class="src" href="${esc(url)}" target="_blank" rel="noopener">${label}</a>`;
const btn = (href, text) => `<a class="btn" href="${esc(href)}">${text}</a>`;
/** 點了開看卡彈窗的卡（guide.mjs 綁 data-card-id）；沒有卡 id 就照原樣只放內容。html 須已跳脫。 */
const cardButton = (id, html, className, label) =>
  id ? `<button type="button" class="${className}" data-card-id="${esc(id)}"${label ? ` aria-label="${esc(label)}"` : ""}>${html}</button>` : html;

function nextBlock(next, today) {
  if (!next) return "";
  const when = next.ongoing ? `進行中・到 ${mdText(next.end, today)}` : `還有 ${next.daysToStart} 天`;
  return `<section class="guide-next" aria-labelledby="next-h">
<p class="next-label" id="next-h">下一個省錢日</p>
<p class="next-name">${esc(next.name)}</p>
<p class="next-when"><b>${when}</b><span class="num">${range(next, today)}</span></p>
</section>`;
}

// 步驟編號由 renderGuideMain 依實際有幾步補上（沒有平台幣的商家少一步）
const step = (title, body) => ({ title, body });
const stepHtml = ({ title, body }, n) => `<li class="step"><span class="step-n num" aria-hidden="true">${n}</span><h2 class="step-title" id="step-${n}">${title}</h2><div class="step-body">${body}</div></li>`;

function step1(coupon, today) {
  const live = coupon ? `<li><span>現在有${esc(coupon.name)}（到 ${mdText(coupon.end, today)}）</span></li>` : "";
  return step("先領平台券、免運券", `<p class="step-rule">結帳前，先把能領的券領起來。</p>
<ul class="step-list">${live}<li><span>券能不能一起用，以結帳頁顯示為準。</span></li></ul>`);
}

// 蝦幣上限數字只對蝦皮寫（來源是蝦皮官方）；其他商家的平台幣只寫通用句，不編數字
function step2(coin, merchantId) {
  const li = (t) => `<li><span>${t}</span>${src(SHOPEE_COIN_SOURCE)}</li>`;
  if (merchantId !== "shopee") {
    return step(`再用${esc(coin)}折抵`, `<p class="step-rule">${esc(coin)}當折扣用，折抵上限與到期日依該平台規定。</p>
<ul class="step-list"><li><span>能折多少、何時到期，以結帳頁與平台公告為準。</span></li></ul>`);
  }
  return step(`再用${esc(coin)}折抵`, `<p class="step-rule">${esc(coin)}當折扣用，但有上限。</p>
<ul class="step-list">${li("單筆最多折訂單金額 25%")}${li(`每 24 小時最多 2,000 ${esc(coin)}，七日無上限`)}${li("3 個月到期、以月計，先扣最早拿到的")}<li><span>1 ${esc(coin)}折 1 元</span></li></ul>`);
}

// onlyDirect：使用者在找卡頁的「只看無腦刷」設定（沒存過＝開）；關掉時第一名跟找卡頁一樣從全部卡取（AC-04）
const pickTop = (m, onlyDirect) => (onlyDirect === false ? m.all[0] : m.direct[0] || m.all[0]);

function step3(m, name, today, onlyDirect) {
  const top = pickTop(m, onlyDirect);
  const more = btn(`/?q=${encodeURIComponent(name)}&amount=${m.amount}&scope=all`, "看全部卡");
  if (!top) {
    return step("剩下的刷這張卡", `<div class="pick"><p class="pick-text">目前沒有整理到${esc(name)}的刷卡回饋，到找卡頁用你的金額試算。</p>${more}</div>`);
  }
  const gated = top.group === "gated";
  const needs = gated ? [{ tag: "有條件", text: top.need }] : top.notes.filter((n) => n.tag === "必須");
  const list = needs.filter((n) => n.text).map((n) => `<li><span class="kind-tag" data-kind="required">${esc(n.tag)}</span><span>${esc(n.text)}</span></li>`).join("");
  // 條件清單放在按鈕前面：手機直排時，要先看到「必須」條件才看到「看全部卡」
  return step("剩下的刷這張卡", `<div class="pick pick-answer">
<div class="pick-main">
<p class="pick-text">刷 <span class="num">NT$${fmt.format(m.amount)}</span> 用 ${cardButton(top.cardId, `${cardFaceHtml(top.face, { size: "sm" })}<b>${esc(top.cardName)}</b>`, "pick-card", `看 ${top.cardName} 的回饋與方案`)}</p>
${top.gain ? `<p class="pick-gain">${esc(top.gain).replace(/NT\$[\d,]+/, (n) => `<strong class="pick-gain-n num">${n}</strong>`)}</p>` : ""}
${list ? `<ul class="step-list">${list}</ul>` : ""}</div>${more}</div>`);
}

function step4() {
  return step("拿到的點數怎麼花", `<div class="pick"><p class="pick-text">每種點數怎麼折、能不能換哩程、何時到期都不一樣。</p>${btn("/my-cards/", "看我的卡的點數用法")}</div>`);
}

/** 麵包屑（018 設計圖 4a）：攻略 › 文章種類。 */
export const renderCrumb = (type) => `<p class="crumb"><a href="/guide/">攻略</a><span aria-hidden="true"> › </span><span>${esc(GUIDE_TYPE[type] ?? "")}</span></p>`;

// 先看重點＋本文目錄（018 設計圖 4a）：重點＝每一步的標題，刷卡那步換成實際第一名的卡名
function keyBlock(steps, keys) {
  const toc = steps.map((x, i) => `<li><a href="#step-${i + 1}">${x.title}</a></li>`).join("");
  return `<section class="guide-key" aria-labelledby="key-h"><h2 class="key-title" id="key-h">先看重點</h2><ol class="key-list">${keys.map((k) => `<li>${k}</li>`).join("")}</ol></section>
<details class="guide-toc"><summary>本文目錄・<span class="num">${steps.length}</span> 步<span class="toc-open" aria-hidden="true">展開</span></summary><ol class="toc-list">${toc}</ol></details>`;
}

function daysBlock(s, today) {
  const items = s.list.map((d) => `<li><span class="day-name">${esc(d.name)}</span><span class="day-range num">${range(d, today)}</span>${src(d.sourceUrl)}</li>`);
  const body = items.length ? `<ul class="day-list">${items.join("")}</ul>` : `<p class="day-none">最近沒有大型促銷，有新活動會放在這裡。</p>`;
  return `<section class="guide-days" aria-labelledby="days-h"><h2 class="days-title" id="days-h">近期省錢日</h2>${body}</section>`;
}

/** <main> 裡面的全部。meta：renderArticleMeta 的結果（文章種類與核對日，放在 h1 下面；沒有就不放）。m：buildGuideModel 的結果；s：buildSavingsModel 的結果；name：短名稱（shortName）；coin：平台幣名（coinName，沒有就 null、少「用幣折抵」那一步）；onlyDirect：只看無腦刷設定（建置時不傳＝開）。 */
export function renderGuideMain(m, s, opts) {
  const { name, coin = null, meta = "", onlyDirect = null } = opts ?? {};
  const steps = [step1(s.coupon, m.today), ...(coin ? [step2(coin, m.merchantId)] : []), step3(m, name, m.today, onlyDirect), step4()];
  const top = pickTop(m, onlyDirect);
  const keys = steps.map((x) => (x.title === "剩下的刷這張卡" && top ? `剩下的刷 ${esc(top.cardName)}` : x.title));
  return `<div class="guide-top">
<div class="guide-intro">
${renderCrumb("channel")}
<h1 class="guide-title">在${esc(name)}怎麼省最多</h1>
${meta}<p class="guide-lead">照順序來：先領券、${coin ? `再用${esc(coin)}、` : ""}最後刷卡，拿到的點數再想怎麼花。</p>
</div>
${nextBlock(s.next, m.today)}
</div>
${keyBlock(steps, keys)}
<ol class="steps">${steps.map((x, i) => stepHtml(x, i + 1)).join("")}</ol>
${daysBlock(s, m.today)}
<p class="guide-foot">疊加順序依${esc(name)}結帳頁實際顯示為準；刷卡回饋以銀行公告為準。卡面圖僅供參考</p>`;
}

/** 平台幣名跟點數規則走（id 慣例 <merchantId>-coin）；找不到回 null（沒有平台幣的商家，頁面不寫那一步）。 */
export const coinName = (pointRules, merchantId) => pointRules?.rules?.find((r) => r.id === `${merchantId}-coin`)?.unit ?? null;

/**
 * 文章頁 head 的 title、description、canonical；build-guides.mjs 與 Astro 頁共用這一份。
 * guide：guides.json 一筆；m：商家文章才有的 buildGuideModel 結果（沒有就用 guide.summary 當 description）。
 */
export function guideHead(guide, m, opts) {
  const { name, coin } = opts ?? {}; // 預設參數擋不住 null（無商家文章會傳 null）
  const top = m && (m.direct[0] || m.all[0]);
  return {
    title: `${guide.title}｜刷哪張`,
    desc: m ? `${name}怎麼省最多？照順序：先領平台券、免運券，${coin ? `再用${coin}折抵，` : ""}剩下的刷${top ? ` ${top.cardName}` : "回饋高的卡"}，最後看點數怎麼花。附近期省錢日。` : guide.summary,
    canonical: `${SITE}/guide/${guide.slug}/`,
  };
}

/** Astro 範本直接輸出欄位，undefined 會變空字串、整頁檢查抓不到，所以輸出前先確認每個欄位都有值。 */
export function assertFilled(label, fields) {
  for (const [k, v] of Object.entries(fields)) if (typeof v !== "string" || !v.trim()) throw new Error(`${label} 的 ${k} 是空的`);
}

export const GUIDE_TYPE = { points: "點數攻略", channel: "通路攻略", "card-change": "換卡攻略", news: "活動快訊" };

/** 種類與核對日（h1 下面一行）。「本文」是這篇的核對日；頁首「卡片資料」是找卡頁用的卡片資料核對日，兩個不是同一天。today 只用來決定要不要寫年份。 */
export function renderArticleMeta(guide, today) {
  return `<p class="guide-meta"><span class="guide-type">${esc(GUIDE_TYPE[guide.type])}</span><span><time class="num" datetime="${esc(guide.checkedAt)}">${Number(guide.checkedAt.slice(5, 7))} 月</time>更新</span></p>
`;
}

/** 文章固定區上半：沒有即時區塊的文章，h1 與種類、核對日在這裡；有即時區塊的文章，h1 在即時區塊裡，種類與核對日也跟著放在那裡（renderGuideMain 的 meta）。 */
export function renderArticleHead(guide, { live, today }) {
  return live ? "" : `<header class="guide-article-head">${renderCrumb(guide.type)}<h1 class="guide-title">${esc(guide.title)}</h1>
${renderArticleMeta(guide, today)}</header>`;
}

/** 文章固定區下半：相關卡（到找卡頁試算、到我的卡頁加入）。官方來源只留在資料（guides.json 的 sources），畫面不顯示。cards：[{ name }]；name：商家短名稱（沒有商家文章不帶）。 */
export function renderArticleFoot(guide, { cards, name }) {
  // 點卡名開看卡彈窗（guide.mjs 綁 data-card-id）
  const list = cards.map((c) => `<li>${cardButton(c.id, esc(c.name), "related-card")}</li>`).join("");
  return `<section class="guide-related" aria-labelledby="related-h"><h2 class="days-title" id="related-h">相關卡</h2>
${list ? `<ul class="related-list">${list}</ul>` : ""}<p class="related-actions">${btn(name ? `/?q=${encodeURIComponent(name)}` : "/", "到找卡頁試算")}${btn("/my-cards/", "到我的卡頁加入")}</p>
</section>`;
}

/** 商家文章的整頁 HTML 文件（舊產生器 build-guides.mjs 用；正式頁由 Astro 的 [slug].astro 產生）。 */
export function renderGuidePage(guide, m, s, { name, coin }) {
  const { title, desc, canonical } = guideHead(guide, m, { name, coin });
  return `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(canonical)}">
<link rel="icon" href="data:,">
<meta name="theme-color" content="#f2f1ee">
<link rel="stylesheet" href="/styles.css">
<link rel="stylesheet" href="/nav.css">
<link rel="stylesheet" href="/guide.css">
<script type="module" src="/src/guide/guide.mjs"></script>
</head>
<body>
<div class="app guide" data-merchant="${esc(m.merchantId)}" data-coin="${esc(coin ?? "")}">
${renderSiteNav({ current: "guide", live: true })}
<main class="guide-main" id="guide-main">
${renderGuideMain(m, s, { name, coin, meta: renderArticleMeta(guide, m.today) })}
</main>
</div>
</body>
</html>
`;
}
