// 攻略中心首頁瀏覽器端（sprint 015 T09）：建置時已產出文章清單、優惠與日期條（關 JS 也看得到），這裡只做三件事：
// ①用台灣今天再濾一次過期優惠（O2）②種類篩選 ③搜尋（search-index.json，結果分「攻略」「優惠」兩組）。
import { configure, getCatalog, getSearchIndex } from "../data/source.mjs";
import { taiwanToday } from "../ui/date.mjs";
import { updateNav } from "./nav-live.mjs";
import { NO_ONGOING_TEXT, NO_RESULT_SUGGESTIONS, offerState, searchHub, mdShort } from "./hub.mjs";
import { GUIDE_TYPE, mdText } from "./render.mjs";
import { dropIn } from "./drop-in.mjs";

const $ = (sel) => document.querySelector(sel);
const today = taiwanToday();

/** 建立元素：文字一律 textContent。 */
function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

// ---- ① 過期再濾一次：offers 與日期條（結束日當天仍算） ----
function refilter() {
  const items = [...document.querySelectorAll(".hub-offer")];
  for (const li of items) {
    const { state, text } = offerState({ startDate: li.dataset.start, endDate: li.dataset.end }, today);
    li.hidden = state === "ended";
    const badge = li.querySelector(".hub-state");
    badge.dataset.state = state;
    badge.textContent = text;
  }
  $("#hub-offers-empty").hidden = items.some((li) => !li.hidden);
  for (const cell of document.querySelectorAll(".hub-day[data-date]")) cell.hidden = cell.dataset.date <= today;
  $(".hub-day[data-today] b").textContent = mdShort(today);
  const ongoing = items.filter((li) => !li.hidden && li.querySelector(".hub-state").dataset.state === "ongoing").length;
  $(".hub-day[data-today] em").textContent = ongoing ? `進行中 ${ongoing} 項` : NO_ONGOING_TEXT;
}

// ---- ② 種類篩選 ----
let currentType = "all";
let rerunSearch = () => {};

function setupChips() {
  const chips = [...document.querySelectorAll(".hub-chip")];
  const articles = [...document.querySelectorAll(".hub-article")];
  const empty = $("#hub-type-empty");
  for (const chip of chips) {
    chip.addEventListener("click", () => {
      const type = chip.dataset.type;
      currentType = type;
      for (const c of chips) c.setAttribute("aria-pressed", String(c === chip));
      let shown = 0;
      for (const li of articles) {
        li.hidden = type !== "all" && li.dataset.type !== type;
        if (!li.hidden) shown++;
      }
      empty.hidden = shown > 0;
      dropIn($(".hub-list"));
      rerunSearch(); // 搜尋中換種類，結果跟著套用
    });
  }
}

// ---- ③ 搜尋 ----
function resultGroup(title, items) {
  const sec = el("section", "hub-group");
  sec.append(el("h3", "hub-group-title", `${title}（${items.length}）`));
  const ul = el("ul", "hub-result-list");
  for (const it of items) ul.append(it);
  sec.append(items.length ? ul : el("p", "hub-empty", "沒有符合的" + title));
  return sec;
}

function guideResult(g) {
  const a = el("a", "hub-result-link");
  a.href = `/guide/${g.slug}/`;
  a.append(el("span", "hub-kind", GUIDE_TYPE[g.type]), el("span", "hub-result-title", g.title));
  const li = el("li");
  li.append(a);
  return li;
}

function offerResult(o) {
  const a = el("a", "hub-result-link");
  a.href = o.sourceUrl;
  a.target = "_blank";
  a.rel = "noopener";
  const { state, text } = offerState(o, today);
  const when = el("span", "hub-offer-when");
  const badge = el("span", "hub-state", text);
  badge.dataset.state = state;
  when.append(badge, el("span", "num hub-offer-end", `到 ${mdText(o.endDate, today)}`));
  a.append(when, el("span", "hub-result-title", o.title));
  const li = el("li");
  li.append(a);
  return li;
}

function setupSearch(loadIndex) {
  const form = $("#hub-search");
  const input = $("#hub-q");
  const results = $("#hub-results");
  const browse = $("#hub-browse");
  let index = null;
  const run = async () => {
    const showList = () => {
      results.hidden = true;
      browse.hidden = false;
      results.replaceChildren();
    };
    if (!input.value.trim()) return showList();
    try {
      index ??= await loadIndex();
    } catch (err) {
      console.warn("搜尋索引載入失敗", err);
      results.replaceChildren(el("p", "hub-empty", "搜尋暫時用不了，下面的清單還是可以看。"));
      results.hidden = false;
      return;
    }
    const hits = searchHub(index, input.value, today, currentType);
    if (!hits) return showList(); // 只輸入標點等，normalize 後是空的：回到清單
    results.replaceChildren();
    if (!hits.guides.length && !hits.offers.length) {
      const p = el("p", "hub-empty", `找不到「${input.value.trim()}」。試試：`);
      NO_RESULT_SUGGESTIONS.forEach((word, i) => {
        const b = el("button", "link-button hub-suggest", word);
        b.type = "button";
        b.addEventListener("click", () => {
          input.value = word;
          run();
          input.focus();
        });
        p.append(i ? "、" : "", b);
      });
      results.append(p);
    } else {
      results.append(resultGroup("攻略", hits.guides.map(guideResult)));
      if (currentType === "all") results.append(resultGroup("優惠", hits.offers.map(offerResult)));
    }
    results.hidden = false;
    browse.hidden = true;
    dropIn(results);
  };
  rerunSearch = () => {
    if (input.value.trim()) run();
  };
  input.addEventListener("input", run);
  form.addEventListener("submit", (e) => { e.preventDefault(); run(); });
}

async function start() {
  configure({ baseUrl: "/data/" });
  for (const id of ["hub-search", "hub-chips"]) $("#" + id).hidden = false; // 沒有 JS 時這兩個用不了，所以建置時是藏的
  refilter();
  setupChips();
  setupSearch(getSearchIndex);
  try {
    await updateNav(await getCatalog(), today);
  } catch (err) {
    console.warn("頁首資料載入失敗", err);
  }
}

start();
