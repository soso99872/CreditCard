// 攻略中心首頁 /guide/（sprint 015 T09）：純函式（不碰 DOM、fs），建置時（index.astro）與瀏覽器（hub-page.mjs）共用同一份。
// 日期一律 YYYY-MM-DD 字串比較；「今天」由呼叫端傳入（建置＝台灣日期、瀏覽器＝台灣今天）。所有資料欄位輸出前都經 esc()。
import { normalize } from "../engine/normalize.mjs";
import { GUIDE_TYPE, esc, mdText } from "./render.mjs";

const WEEK = "日一二三四五六";
const dayNum = (s) => Date.UTC(...s.split("-").map((n, i) => (i === 1 ? n - 1 : Number(n))));

/** 種類篩選鈕的順序（G1 固定四種）。 */
export const TYPE_ORDER = ["points", "channel", "card-change", "news"];
export const NO_ARTICLE_TEXT = "這類還沒有文章";
/** 無結果時的建議詞候選（畫面上做成按鈕，點了就搜該詞）；實際顯示哪些由 suggestWords() 依目前種類篩。 */
export const NO_RESULT_SUGGESTIONS = ["LINE Points", "蝦皮", "換卡"];
export const NO_ONGOING_TEXT = "沒有進行中";

/** 優惠狀態：ended（結束日已過，結束日當天仍算進行中）、upcoming（顯示「X 月 X 日開始」）、ongoing（進行中）。 */
export function offerState(o, today) {
  if (o.endDate < today) return { state: "ended", text: "" };
  if (o.startDate > today) {
    const [, m, d] = o.startDate.split("-").map(Number);
    return { state: "upcoming", text: `${m} 月 ${d} 日開始` };
  }
  return { state: "ongoing", text: "進行中" };
}

/** 還沒結束的優惠，依結束日由近到遠（同日照開始日、id）。 */
export const visibleOffers = (offers, today) =>
  offers.filter((o) => o.endDate >= today).sort((a, b) => a.endDate.localeCompare(b.endDate) || a.startDate.localeCompare(b.startDate) || a.id.localeCompare(b.id));

/** 日期條的格子：今天＋接下來最多 limit 個有開始或結束的日子（同一天合併成一格）。 */
export function upcomingDays(offers, today, limit = 4) {
  const by = new Map();
  const add = (date, key) => by.set(date, { ...(by.get(date) ?? { start: 0, end: 0 }), [key]: (by.get(date)?.[key] ?? 0) + 1 });
  for (const o of offers) {
    if (o.startDate > today) add(o.startDate, "start");
    if (o.endDate > today) add(o.endDate, "end");
  }
  const days = [...by.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(0, limit).map(([date, c]) => ({
    date,
    text: [c.start && `${c.start} 項開始`, c.end && `${c.end} 項結束`].filter(Boolean).join("、"),
  }));
  const ongoing = offers.filter((o) => offerState(o, today).state === "ongoing").length;
  return [{ date: today, text: ongoing ? `進行中 ${ongoing} 項` : NO_ONGOING_TEXT, today: true }, ...days];
}

export const weekdayText = (date) => `週${WEEK[new Date(dayNum(date)).getUTCDay()]}`;
export const mdShort = (date) => `${+date.slice(5, 7)}/${+date.slice(8, 10)}`;

export function renderDayStrip(days, today) {
  const cells = days.map((d) => `<li class="hub-day"${d.today ? ' data-today="true"' : ` data-date="${esc(d.date)}"`}><span class="hub-day-week">${d.today ? "今天" : weekdayText(d.date)}</span><b class="num">${mdShort(d.date)}</b><em>${esc(d.text)}</em></li>`);
  return `<ol class="hub-days" aria-label="接下來的日子">${cells.join("")}</ol>`;
}

export function renderOffer(o, today) {
  const { state, text } = offerState(o, today);
  return `<li class="hub-offer" data-start="${esc(o.startDate)}" data-end="${esc(o.endDate)}">
<p class="hub-offer-when"><span class="hub-state" data-state="${state}">${esc(text)}</span><span class="num hub-offer-end">到 ${mdText(o.endDate, today)}</span></p>
<h3 class="hub-offer-title"><a href="${esc(o.sourceUrl)}" target="_blank" rel="noopener">${esc(o.title)}<span class="hub-src"> 看活動頁</span></a></h3>
</li>`;
}

/** 標題輸出：品牌名「刷哪張卡」包 nowrap，換行時不拆開（先 esc 再包，資料不會進 HTML）。 */
export const titleHtml = (title) => esc(title).replaceAll("刷哪張卡", '<span class="nw">刷哪張卡</span>');

export function renderArticle(g, today, { eager = false } = {}) {
  return `<li class="hub-article" data-type="${esc(g.type)}"><a class="hub-article-link" href="/guide/${esc(g.slug)}/">
<img class="hub-thumb" src="/guide/${esc(g.slug)}/cover.svg" alt="" width="1200" height="300"${eager ? "" : ' loading="lazy"'}>
<span class="hub-article-text"><span class="hub-kind">${esc(GUIDE_TYPE[g.type])}</span><span class="hub-article-title">${titleHtml(g.title)}</span><span class="hub-article-sum">${esc(g.summary)}</span><span class="hub-meta"><time class="num" datetime="${esc(g.checkedAt)}">${Number(g.checkedAt.slice(5, 7))} 月</time>更新</span></span>
</a></li>`;
}

/** 搜尋：比對用引擎 normalize()（全形半形、大小寫、空白連字號不影響）。normalize 後為空（空白、只有標點）回 null；優惠只收還沒結束的。
 *  type 是目前選的種類：不是 "all" 時攻略只留該種類，優惠沒有種類所以不給（空陣列）。 */
export function searchHub(index, query, today, type = "all") {
  const key = (str) => normalize(str).replace(/[\p{P}\p{S}\s]/gu, ""); // 標點符號也不算（normalize 不處理全形標點）
  const q = key(query ?? "");
  if (!q) return null;
  const hit = (...parts) => parts.flat().some((p) => key(p ?? "").includes(q)); // 逐欄比對，不跨欄湊字
  return {
    guides: index.guides.filter((g) => (type === "all" || g.type === type) && hit(g.title, g.summary, g.tags, g.keywords, GUIDE_TYPE[g.type])),
    offers: type !== "all" ? [] : visibleOffers(index.offers, today).filter((o) => hit(o.title, o.keywords, o.merchants)),
  };
}

/** 建議詞：只列「在目前種類下真的搜得到結果」的，點了不會又是死路。 */
export const suggestWords = (index, today, type) =>
  NO_RESULT_SUGGESTIONS.filter((w) => {
    const r = searchHub(index, w, today, type);
    return r.guides.length || r.offers.length;
  });
