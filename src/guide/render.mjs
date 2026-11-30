// 商家攻略頁畫面：純函式（不碰 DOM、fs），model（buildGuideModel 的結果）→ HTML 字串。
// 建置時（scripts/build-guides.mjs）與瀏覽器（guide.mjs 重算後重畫）共用同一份，所有資料都經 esc()。
// 元件沿用首頁 styles.css 的 class（答案、要注意、比較表、開關），版面在 guide.css。

export const SITE = "https://creditcardpick.pages.dev";
const KIND = { 可選: "optional", 會變少: "downgrade", 不含: "exclude" }; // 空心標籤；其餘＝必須（實心）
const fmt = new Intl.NumberFormat("en-US");

export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** 頁面上用的短名稱：「蝦皮購物」→ 別名第一個「蝦皮」（標題、按鈕的 ?q= 都用它）。 */
export const shortName = (merchant) => merchant.aliases?.[0] || merchant.name;

/** 「12/31」；跟 today 不同年寫「2027/7/31」；沒有結束日回傳 null。 */
function untilDate(validTo, today) {
  if (!validTo) return null;
  const [y, m, d] = validTo.split("-").map(Number);
  return `${y === Number(today.slice(0, 4)) ? "" : `${y}/`}${m}/${d}`;
}

/** 開關上方那一句：說明現在這份清單包含哪些卡。 */
export const leadText = (onlyDirect) =>
  onlyDirect ? "只列不用切換方案、不用達門檻，直接刷就有的回饋。" : "也列出要切換方案、達到消費或資產門檻的卡，依實拿排序。";

const dot = (r) => `<span class="card-dot" style="--c: ${esc(r.color)}" aria-hidden="true"></span>`;
const flag = (r) => (r.group === "gated" ? ` <em class="row-flag">有條件</em> <span class="row-need">${esc(r.need)}</span>` : "");
// 上限跟首頁同一句（capText）；「無上限」不寫，免得多一行沒用的字
const cap = (r) => (r.capText && r.capText !== "無上限" ? r.capText : "");
const gain = (r) => (r.gain ? esc(r.gain) + (r.capped ? ` <span class="gain-cap">已達上限</span>` : "") : "");

function notes(list) {
  if (!list.length) return `<p class="guide-none">沒有額外條件，直接刷就有。</p>`;
  const li = list.map((n) => `<li><span class="kind-tag" data-kind="${KIND[n.tag] || "required"}">${esc(n.tag)}</span><span>${esc(n.text)}</span></li>`);
  return `<ul class="notice-list">${li.join("")}</ul>`;
}

function answer(top, m) {
  const until = untilDate(top.validTo, m.today);
  return `<section class="answer" aria-label="最划算">
<div class="answer-main">
<p class="answer-kicker"><span class="best-tag">最划算</span></p>
<p class="answer-name">${dot(top)}<span>${esc(top.cardName)}</span></p>
<p class="guide-rate"><span class="guide-rate-num num">${esc(top.rateText)}</span>${top.unit ? `<span class="guide-unit">${esc(top.unit)}</span>` : ""}</p>
${top.gain ? `<p class="answer-gain num"><span>刷 NT$${fmt.format(m.amount)}</span> <span>${gain(top)}</span></p>` : ""}
<p class="answer-meta">${esc(top.bank)}・${until ? `活動到 ${until}` : "官方未寫結束日"}${cap(top) ? `・${esc(cap(top))}` : ""}${flag(top)}</p>
</div>
<aside class="answer-notice" aria-labelledby="notice-head"><h2 class="notice-head" id="notice-head">要注意</h2>${notes(top.notes)}</aside>
</section>`;
}

function row(r, rank, m) {
  const until = untilDate(r.validTo, m.today);
  return `<li style="--i: ${rank - 2}"><details><summary>
<span class="row-rank num">${rank}</span>
<span class="row-card">${dot(r)}<b>${esc(r.cardName)}</b><small>${esc(r.bank)}${flag(r)}</small></span>
<span class="row-rate num">${esc(r.rateText)}${r.unit ? ` <small class="row-unit">${esc(r.unit)}</small>` : ""}</span>
<span class="row-amt num">${r.gain ? `<span class="sr-only">刷 NT$${fmt.format(m.amount)} </span>${gain(r)}` : ""}</span>
<span class="row-until num">${until ? `<span class="until-label">活動到 </span>${until}` : "官方未寫結束日"}</span>
<svg class="row-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
</summary><div class="row-body"><p class="notice-title">要注意</p>${cap(r) ? `<p class="cap-line">${esc(cap(r))}</p>` : ""}${notes(r.notes)}</div></details></li>`;
}

/** 會隨開關變的部分：第 1 名答案＋其他選擇比較表；這組沒卡時改成一句說明，不留空白。 */
export function renderResult(m, onlyDirect) {
  const list = onlyDirect ? m.direct : m.all;
  if (!list.length) {
    const why = onlyDirect && !m.allEmpty
      ? "目前沒有直接刷就有的回饋，關掉「只看無腦刷」看要先達成條件的卡。"
      : "目前沒有進行中的加碼，到刷哪張用你的金額試算一般消費回饋最高的卡。";
    return `<p class="guide-empty">${why}</p>`;
  }
  const rest = list.slice(1);
  if (!rest.length) return answer(list[0], m);
  const amount = `NT$${fmt.format(m.amount)}`;
  return `${answer(list[0], m)}
<section class="rest" aria-labelledby="rest-title">
<h2 class="rest-title" id="rest-title">其他選擇<span class="num">${rest.length} 張・依刷 ${amount} 實拿排序</span></h2>
<div class="rest-cols" aria-hidden="true"><span></span><span>卡片</span><span>回饋率</span><span class="num">刷 ${amount}</span><span>活動到</span></div>
<ul class="stack is-in dealt">${rest.map((r, i) => row(r, i + 2, m)).join("")}</ul>
</section>`;
}

/** 頁面主體（<body> 裡面的全部）。name：短名稱（shortName）。開關先停用，guide.mjs 用當天資料重算成功才打開。 */
export function renderGuideBody(m, { name, onlyDirect = true }) {
  return `<div class="guide" data-merchant="${esc(m.merchantId)}">
<header class="guide-head">
<a class="brand-name" href="/">刷哪張</a>
<span class="guide-updated num" id="guide-updated">資料更新：${esc(m.updated ?? m.today)}</span>
</header>
<main class="guide-main">
<div class="guide-intro">
<h1 class="guide-title">${esc(name)}刷哪張？</h1>
<p class="guide-lead" id="guide-lead" aria-live="polite">${leadText(onlyDirect)}</p>
<label class="switch"><input type="checkbox" role="switch" id="only-direct"${onlyDirect ? " checked" : ""} disabled><span class="switch-track"></span><span>只看無腦刷</span></label>
</div>
<div class="guide-result" id="guide-result">
${renderResult(m, onlyDirect)}
</div>
<section class="guide-cta" aria-label="試算">
<p>金額不是 NT$${fmt.format(m.amount)}？輸入你這筆要刷的金額，馬上重排。</p>
<a class="btn" href="/?q=${encodeURIComponent(name)}&amp;amount=${m.amount}">在刷哪張試算我的金額</a>
</section>
</main>
<footer class="guide-foot">實際回饋以銀行公告為準。</footer>
</div>`;
}

/** 整頁 HTML 文件（建置時寫成 /guide/<merchantId>/index.html）。 */
export function renderGuidePage(m, { name }) {
  const top = m.direct[0] || m.all[0];
  const title = `${name}刷哪張信用卡？${m.today.slice(0, 4)} 回饋整理｜刷哪張`;
  const desc = top
    ? `${name}刷哪張信用卡最划算？${top.cardName} ${top.rateText}${top.unit ? ` ${top.unit}` : ""}，整理前 ${m.direct.length} 張卡的回饋率、試算金額、活動到期日與要注意的條件。`
    : `${name}刷哪張信用卡？整理各卡回饋率、活動到期日與要注意的條件。`;
  return `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${SITE}/guide/${esc(m.merchantId)}/">
<link rel="icon" href="data:,">
<meta name="theme-color" content="#f2f1ee">
<link rel="stylesheet" href="/styles.css">
<link rel="stylesheet" href="/guide.css">
<script type="module" src="/src/guide/guide.mjs"></script>
</head>
<body>
${renderGuideBody(m, { name })}
</body>
</html>
`;
}
