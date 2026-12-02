// 蝦皮省錢攻略頁畫面（sprint 014 T04）：純函式（不碰 DOM、fs），model → HTML 字串。
// 建置時（scripts/build-guides.mjs）與瀏覽器（guide.mjs 用當天日期重算後重畫）共用同一份，所有資料都經 esc()。
// 頁首用共用導覽 renderSiteNav；元件沿用 styles.css（.btn），版面在 guide.css。
import { renderSiteNav } from "../ui/site-nav.mjs";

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

function nextBlock(next, today) {
  if (!next) return "";
  const when = next.ongoing ? `進行中・到 ${mdText(next.end, today)}` : `還有 ${next.daysToStart} 天`;
  return `<section class="guide-next" aria-labelledby="next-h">
<p class="next-label" id="next-h">下一個省錢日</p>
<p class="next-name">${esc(next.name)}</p>
<p class="next-when"><b>${when}</b><span class="num">${range(next, today)}</span></p>
</section>`;
}

function step(n, title, body) {
  return `<li class="step"><span class="step-n num" aria-hidden="true">${n}</span><h2 class="step-title">${title}</h2><div class="step-body">${body}</div></li>`;
}

function step1(coupon, today) {
  const live = coupon ? `<li><span>現在有${esc(coupon.name)}（到 ${mdText(coupon.end, today)}）</span></li>` : "";
  return step(1, "先領平台券、免運券", `<p class="step-rule">結帳前，先把能領的券領起來。</p>
<ul class="step-list">${live}<li><span>券能不能一起用，以結帳頁顯示為準。</span></li></ul>`);
}

function step2() {
  const li = (t) => `<li><span>${t}</span>${src(SHOPEE_COIN_SOURCE)}</li>`;
  return step(2, "再用蝦幣折抵", `<p class="step-rule">蝦幣當折扣用，但有上限。</p>
<ul class="step-list">${li("單筆最多折訂單金額 25%")}${li("每 24 小時最多 2,000 蝦幣，七日無上限")}${li("3 個月到期、以月計，先扣最早拿到的")}<li><span>1 蝦幣折 1 元</span><em class="tag-unverified">未經官方確認</em></li></ul>`);
}

function step3(m, name, today) {
  const top = m.direct[0] || m.all[0];
  const more = btn(`/?q=${encodeURIComponent(name)}&amount=${m.amount}`, "看全部卡");
  if (!top) {
    return step(3, "剩下的刷這張卡", `<div class="pick"><p class="pick-text">目前沒有整理到${esc(name)}的刷卡回饋，到找卡頁用你的金額試算。</p>${more}</div>`);
  }
  const gated = top.group === "gated";
  const needs = gated ? [{ tag: "有條件", text: top.need }] : top.notes.filter((n) => n.tag === "必須");
  const list = needs.filter((n) => n.text).map((n) => `<li><span class="kind-tag" data-kind="required">${esc(n.tag)}</span><span>${esc(n.text)}</span></li>`).join("");
  const checked = top.checkedAt ? `<p class="pick-checked">這張卡資料核對：<span class="num">${mdText(top.checkedAt, today)}</span></p>` : "";
  // 條件清單放在按鈕前面：手機直排時，要先看到「必須」條件才看到「看全部卡」
  return step(3, "剩下的刷這張卡", `<div class="pick pick-answer">
<div class="pick-main">
<p class="pick-text">刷 <span class="num">NT$${fmt.format(m.amount)}</span> 用 <b>${esc(top.cardName)}</b></p>
${top.gain ? `<p class="pick-gain">${esc(top.gain).replace(/NT\$[\d,]+/, (n) => `<strong class="pick-gain-n num">${n}</strong>`)}</p>` : ""}${checked}
${list ? `<ul class="step-list">${list}</ul>` : ""}</div>${more}</div>`);
}

function step4() {
  return step(4, "拿到的點數怎麼花", `<div class="pick"><p class="pick-text">每種點數怎麼折、能不能換哩程、何時到期都不一樣。</p>${btn("/my-cards/#point-rules-section", "看我的卡的點數用法")}</div>`);
}

function daysBlock(s, today) {
  const items = s.list.map((d) => `<li><span class="day-name">${esc(d.name)}</span><span class="day-range num">${range(d, today)}</span>${src(d.sourceUrl)}</li>`);
  const body = items.length ? `<ul class="day-list">${items.join("")}</ul>` : `<p class="day-none">近期沒有整理到的活動。</p>`;
  const note = s.dataDate ? `<p class="day-note">活動資料：${esc(s.dataDate)} 查蝦皮官方部落格，過期自動拿掉</p>` : "";
  return `<section class="guide-days" aria-labelledby="days-h"><h2 class="days-title" id="days-h">近期省錢日</h2>${body}${note}</section>`;
}

/** <main> 裡面的全部。m：buildGuideModel 的結果；s：buildSavingsModel 的結果；name：短名稱（shortName）。 */
export function renderGuideMain(m, s, { name }) {
  return `<div class="guide-top">
<div class="guide-intro">
<h1 class="guide-title">在${esc(name)}怎麼省最多</h1>
<p class="guide-lead">照順序來：先領券、再用蝦幣、最後刷卡，拿到的點數再想怎麼花。</p>
</div>
${nextBlock(s.next, m.today)}
</div>
<ol class="steps">${step1(s.coupon, m.today)}${step2()}${step3(m, name, m.today)}${step4()}</ol>
${daysBlock(s, m.today)}
<p class="guide-foot">疊加順序依蝦皮結帳頁實際顯示為準；刷卡回饋以銀行公告為準</p>`;
}

/** 幣名跟點數規則走（id 慣例 <merchantId>-coin）；找不到就寫「點數」，不寫死在模板。 */
export const coinName = (pointRules, merchantId) => pointRules?.rules?.find((r) => r.id === `${merchantId}-coin`)?.unit ?? "點數";

/** 攻略頁 head 的 title、description、canonical；build-guides.mjs 與 Astro 頁共用這一份。 */
export function guideHead(m, { name, coin }) {
  const top = m.direct[0] || m.all[0];
  return {
    title: `${name}怎麼省最多？領券、${coin}、刷卡、點數四步｜刷哪張`,
    desc: `${name}怎麼省最多？照順序：先領平台券、免運券，再用${coin}折抵，剩下的刷${top ? ` ${top.cardName}` : "回饋高的卡"}，最後看點數怎麼花。附近期省錢日。`,
    canonical: `${SITE}/guide/${m.merchantId}/`,
  };
}

/** 整頁 HTML 文件（建置時寫成 /guide/<merchantId>/index.html）。 */
export function renderGuidePage(m, s, { name, coin }) {
  const { title, desc, canonical } = guideHead(m, { name, coin });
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
<div class="app guide" data-merchant="${esc(m.merchantId)}">
${renderSiteNav({ current: "guide", live: true })}
<main class="guide-main" id="guide-main">
${renderGuideMain(m, s, { name })}
</main>
</div>
</body>
</html>
`;
}
