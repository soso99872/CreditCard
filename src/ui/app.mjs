// 網頁介面的進入點：負責載入資料、綁定畫面事件、呼叫推薦引擎並重新渲染。
// 只從 src/engine/index.mjs 匯入引擎 API（見 src/engine/README.md），不直接 import 引擎內部模組。
// 版面照 sprint 018 設計圖 v3（design-proposals/018-v3/）：首頁「熟門熟路」常去的店格子（1、1a）、
// 找卡結果大卡面＋大字回饋率（2）、「重點」條件四段式、其他選擇橫滑、條件彈窗（2a）、金額彈窗（2b）。
// 可測的純邏輯已抽到同目錄的 date.mjs、storage.mjs、query-params.mjs、view-state.mjs、condition-plain.mjs、
// suggest.mjs、card-color.mjs、bank-name.mjs、result-list.mjs、quick-picks.mjs，本檔只處理 DOM，不另外寫測試。

import { normalize, recommend, CATEGORY_PICK_QUERY, decodeGeo, nearbyFromGeo } from "../engine/index.mjs";
import { configure, getCardBasics, getCardImages, getCatalog, getGeo, getSearchIndex } from "../data/source.mjs";
import { openCardSheet, storeRows, yearWorth, worthText, notBirthdayLine, isBirthdayRule, withoutBirthday } from "./card-sheet.mjs";
import { applyLink } from "./apply-link.mjs";
import { knownPosition, locate, permissionState } from "./geo.mjs";
import { searchHub } from "../guide/hub.mjs";
import { GUIDE_TYPE } from "../guide/render.mjs";
import { localToday } from "./date.mjs";
import { resolveDataBaseUrl, isDraftMode, parseInitialQuery, parseInitialAmount, parseInitialScope } from "./query-params.mjs";
import {
  SCOPE,
  defaultScope,
  shouldPromptEmptyMyCards,
  effectiveScope,
  parseAmount,
  GENERAL_CATEGORY_ID,
  resolveSelectedCategoryId,
  visibleMyCardIds,
  hasHiddenMyCards,
} from "./view-state.mjs";
import { rewardUnitOf, rateUnitText, gainText } from "./reward-text.mjs";
import { findSuggestions, findMerchantSuggestions, withNearby } from "./suggest.mjs";
import { userStore } from "../data/user-store.mjs";
import {
  resolveQuickPicks,
  resolveScenarios,
  resolveHomeStores,
  addHomeStore,
  removeHomeStore,
  moveHomeStore,
  STORE_CHOICES,
  HOME_STORES_MAX,
} from "./quick-picks.mjs";
import { showsCategoryFallback, typedQueryEntry } from "./entry.mjs";
import { bankColor, bankColorOrder } from "./card-color.mjs";
import { cardFace, cardFaceEl } from "./card-face.mjs";
import { heldNetworkChoice } from "./card-choice.mjs";
import { loadCardChoices } from "../data/storage.mjs";
import { shortBankName } from "./bank-name.mjs";
import { createNearbyPanel } from "./nearby-panel.mjs";
import { distanceText } from "./nearby-view.mjs";
import { buildResultList, relaxedList, needText, planItem } from "./result-list.mjs";
import { plainConditions, whyText, mixText } from "./condition-plain.mjs";
import { storeContext, splitNotes, needLine } from "./result-notes.mjs";
import { showToast } from "./toast.mjs";
import { animateHeight } from "./expand.mjs";
import { enableDragSort, moveTo } from "./drag-sort.mjs";

const fmtAmount = new Intl.NumberFormat("zh-TW");

const REGION_IDS = ["japan", "korea", "thailand", "singapore", "americas", "europe"];

/** 結果頁直接列出的金額（設計圖 2），最後一顆「其他金額」開 2b 彈窗。 */
const AMOUNT_CHIPS = [300, 1000, 3000, 10000];

/** 開關預設值（沒記過使用者的選擇時用）。 */
const DEFAULT_ONLY_DIRECT = true;

const els = {};

const state = {
  data: null, // loadAllData() 的結果
  hubIndex: null, // 攻略與優惠索引（相關攻略區用；載不到就維持 null）
  loadError: null,
  query: "",
  selectedCategoryId: null,
  pickedCategory: null, // 從快捷、建議或最近查詢直接點類別：{ id, name }；打字會清掉
  via: null, // 從附近商家點進來、類別是系統推測的：{ store, how }（nearby-view.mjs entryForItem）；打字會清掉
  recent: [], // 最近查詢（最多 5 筆，見 recent.mjs）
  amount: undefined, // 使用者填的
  amountUsed: undefined, // 這次畫面實際用的：使用者填的，沒填用類別預設
  scope: defaultScope(),
  showAll: false,
  chosen: null, // 右欄點了哪張當主卡：{ key, cardId }；key 跟這次查詢不同就不算（換店自動回到第 1 名）
  onlyDirect: true, // 「只看不用做事就拿得到的」開關；預設開，使用者切換後記在 localStorage（loadData 讀出）
  // 「我的卡片」存在 storage 的完整清單，含目前看不到的 id（例如未開 ?draft=1 時的
  // 草稿卡）；畫面顯示與查詢範圍一律用 currentVisibleMyCardIds() 篩出的子集，
  // 新增或移除時才操作這個完整清單，避免看不到的 id 被覆寫掉（tasks.md T17）。
  myCardIds: [],
  homeStores: null, // 常去的店名陣列（null＝沒存過，用預設）
  findMode: false, // ?find=1 或按「換一間」：沒查詢時顯示最近查詢與常用，而不是首頁格子
  cardSearch: "",
  match: null,
  recommendations: [],
  allRecommendations: [], // 全部卡的推薦（不分我的卡），算黃色提示條排除幾張用
  top: null, // 畫面上的第 1 名（CTA、條件彈窗用）
  basics: { cards: [] }, // 熱門卡基本資料（getCardBasics，看卡彈窗用）；讀不到就沒有年費、權益段
  images: { items: [] }, // 卡面圖清單（getCardImages）；讀不到就全是銀行色卡
  draftMode: false, // ?draft=1 時為 true：loadAllData／recommend 都帶 includeUnverified（tasks.md T17）
  checkingMode: false, // 資料載入成功，但目前沒有任何張 verified 卡
};

let nearbyPanel = null;
/** 搜尋框下方的附近店家（nearbyFromGeo 的結果）；沒開定位就是 null，建議清單維持原樣。 */
let nearbyForSuggest = null;
let geoPlacesPromise = null;
const SUGGEST_NEARBY_M = 500;
/** 上一次畫面上第 1 名是哪張（含查詢對象）；換了才播進場動畫，換金額重算時不重播。 */
let lastTopKey = null;

/**
 * 目前資料中看得到的「我的卡片」id，見 state.myCardIds 的註解。
 * @returns {string[]}
 */
function currentVisibleMyCardIds() {
  return visibleMyCardIds(state.myCardIds, state.data?.cards);
}

function cacheEls() {
  const $ = (id) => document.getElementById(id);
  els.app = document.querySelector(".app");
  els.homeHead = $("home-head");
  els.homeTitle = $("home-title");
  els.homeSub = $("home-sub");
  els.queryTools = $("query-tools");
  els.queryClearBtn = $("query-clear-btn");
  els.quickSection = $("quick-section");
  els.recentGroup = $("recent-group");
  els.recentList = $("recent-list");
  els.recentClearBtn = $("recent-clear-btn");
  els.quickList = $("quick-list");
  els.scenarioList = $("scenario-list");
  els.nearbyBtn = $("nearby-btn");
  els.loadingHint = $("loading-hint");
  els.loadError = $("load-error");
  els.draftBanner = $("draft-banner");
  els.checkingBanner = $("checking-banner");

  els.queryForm = $("query-form");
  els.queryInput = $("query-input");
  els.merchantSuggestions = $("merchant-suggestions");
  els.amountChips = $("amount-chips");
  els.toolbarMyCardsCount = $("toolbar-my-cards-count");
  els.matchHint = $("match-hint");
  els.categoryQuickPicker = $("category-quick-picker");
  els.categoryQuickList = $("category-quick-list");

  els.homeStores = $("home-stores");
  els.homeStoreGrid = $("home-store-grid");
  els.homeStoresEdit = $("home-stores-edit");
  els.homeScope = $("home-scope");
  els.nearbyHomeBtn = $("nearby-home-btn");

  els.emptyMyCards = $("empty-my-cards");
  els.emptyMyCardsText = $("empty-my-cards-text");
  els.addCardShortcutBtn = $("add-card-shortcut-btn");

  els.results = $("results");
  els.top = $("top");
  els.answerBody = $("answer-body");
  els.topNotice = $("top-notice");
  els.gatedHint = $("gated-hint");
  els.gatedHintBtn = $("gated-hint-btn");
  els.gatedHintText = $("gated-hint-text");
  els.filterChips = $("filter-chips");
  els.resultsMore = $("results-more");
  els.answerNotice = $("answer-notice");
  els.answerWhy = $("answer-why");
  els.restSub = $("rest-sub");
  els.rest = $("rest");
  els.restCount = $("rest-count");
  els.stack = $("stack");
  els.showAllBtn = $("show-all-btn");
  els.resultCta = $("result-cta");
  els.ctaAddBtn = $("cta-add-btn");
  els.ctaHowBtn = $("cta-how-btn");
  els.resultsEmptyHint = $("results-empty-hint");

  els.condSheet = $("cond-sheet");
  els.condTitle = $("cond-title");
  els.condBody = $("cond-body");
  els.condAddBtn = $("cond-add-btn");
  els.condGuideLink = $("cond-guide-link");

  els.amountSheet = $("amount-sheet");
  els.amountInput = $("amount-input");
  els.amountKeys = $("amount-keys");
  els.amountDone = $("amount-done");

  els.storesSheet = $("stores-sheet");
  els.storesNote = $("stores-note");
  els.storesChips = $("stores-chips");
  els.storesList = $("stores-list");
  els.storesFind = $("stores-find");
  els.storesHits = $("stores-hits");
  els.storesMiss = $("stores-miss");
  els.storesDone = $("stores-done");

  els.myCardsDialog = $("my-cards-dialog");
  els.closeMyCardsBtn = $("close-my-cards-btn");
  els.myCardsCount = $("my-cards-count");
  els.myCardsList = $("my-cards-list");
  els.cardSearchInput = $("card-search-input");
  els.cardSearchResults = $("card-search-results");
}

function bankNameById(bankId) {
  const issuer = state.data?.issuers.find((i) => i.id === bankId);
  return issuer ? issuer.name : bankId;
}

function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function makeButton(className, text) {
  // ui-lint-allow touch-action: 本檔建立的按鈕都吃 styles.css 開頭的全域 button 規則（已設好雙擊不放大），單獨檢查這支 JS 時看不到那份 CSS
  const button = make("button", className, text);
  button.type = "button";
  return button;
}

function matchHintText(match) {
  // 直接點類別（快捷、建議、最近查詢）不是「查不到」，結果那行已寫明類別，不再多一行提示
  if (!match || state.pickedCategory) return "";
  // 理論上不會再出現：recompute() 一律帶保底類別呼叫 recommend()，保留只是避免引擎行為變動時整個不顯示提示
  return match.type === "need-category" ? "找不到這家店，先選類別：" : "";
}

/**
 * 結果那行「在全聯刷 NT$1,000，最划算的是」（設計圖 2）：依比對結果寫出在哪裡刷。
 * @param {object} match recommend() 回傳的 match（已確定不是 empty／need-category）
 */
function whereText(match) {
  switch (match.type) {
    case "merchant":
      return `在${match.merchantName}`;
    case "category-guess":
      return `${match.categoryName}類`;
    case "category-selected":
      // 從附近商家點進來：類別是依店家類型推測的，要寫出店名（T18b 主管退件①）
      if (state.via?.how === "osm-guess") return `${state.via.store}（看起來是${match.categoryName}）`;
      if (state.via?.how === "osm-none") return `${state.via.store}（以一般消費來看）`;
      return match.categoryId === GENERAL_CATEGORY_ID ? "一般消費（找不到這家店）" : `${match.categoryName}類`;
    default:
      return "";
  }
}

/**
 * 查無商家、也推測不出類別時，在結果上方顯示類別快選鈕（餐飲、咖啡…），
 * 點了就改依該類別推薦（PRD v2.2、AC-04）。「一般消費」是保底結果，不放進快選鈕。
 */
function renderCategoryQuickPicker(match) {
  const show = showsCategoryFallback(match, state.pickedCategory);
  els.categoryQuickPicker.hidden = !show;
  els.categoryQuickList.replaceChildren();
  if (!show) return;

  const categories = (state.data.categories || []).filter((c) => c.id !== GENERAL_CATEGORY_ID);
  for (const category of categories) {
    const button = makeButton("category-quick-btn", category.name);
    const isActive = category.id === match.categoryId;
    button.setAttribute("aria-pressed", String(isActive));
    if (isActive) button.classList.add("is-active");
    button.addEventListener("click", () => {
      state.pickedCategory = null; // 不清掉的話 pickedCategory 優先，按鈕會變死按鈕
      state.via = null;
      state.selectedCategoryId = category.id;
      state.showAll = false;
      recompute();
    });
    els.categoryQuickList.appendChild(button);
  }
  // 手機單行橫滑：重畫後捲動位置會歸零，把選中的類別捲回看得到的地方
  els.categoryQuickList.querySelector(".is-active")?.scrollIntoView({ block: "nearest", inline: "center" });
}

/** 排序用金額：使用者有填用使用者的，否則類別預設（同引擎的查找順序：類別→上位類別→海外地區→default）。 */
function sortAmountFor(match, amount) {
  if (typeof amount === "number" && amount > 0) return amount;
  const table = state.data.categoryDefaults?.categories || {};
  const parentById = new Map((state.data.categories || []).map((c) => [c.id, c.parent]));
  const ids = [];
  for (let id = match.categoryId; id && ids.length < 6; id = parentById.get(id)) ids.push(id);
  for (const id of ids) if (table[id]) return table[id];
  if (REGION_IDS.includes(match.categoryId) && table.overseas) return table.overseas;
  return state.data.categoryDefaults?.default || 1000;
}

const money = (n) => `NT$${fmtAmount.format(n)}`;

/** 這筆推薦的回饋單位（規則層 rewardUnit 優先，其次卡層，見 reward-text.mjs）。 */
function unitOf(rec) {
  return rewardUnitOf(rec, cardById(rec.cardId));
}

function cardById(id) {
  return state.data.cards.find((c) => c.id === id);
}

// 使用者在「我的卡」選的卡面、卡組織（cardpick:card-choice）；每次用時現讀，跟我的卡頁同步。存取被擋就當沒選
function cardChoices() {
  try { return loadCardChoices(globalThis.localStorage); } catch { return {}; }
}

/** 卡面：有官方卡面圖用圖，沒圖是銀行色卡；我的卡裡的卡照使用者選的卡面。 */
function buildFace(rec, color, size = "sm") {
  const faceId = state.myCardIds.includes(rec.cardId) ? cardChoices()[rec.cardId]?.face : undefined;
  return cardFaceEl(cardFace({ id: rec.cardId, name: rec.cardName }, { bankName: bankNameById(rec.bankId), images: state.images, color, faceId }), { size });
}

/**
 * 這筆推薦對應的四段條件（condition-plain.mjs）。推薦紀錄沒有規則 id，用回饋原文＋回饋率找回規則；
 * 找不到就用推薦紀錄本身的欄位。需要切換方案時補成「要做的事」第一條。
 */
function conditionsOf(rec) {
  const card = cardById(rec.cardId);
  const rule = card?.rules?.find((r) => r.rawReward === rec.rawReward && r.rate === rec.rate) ?? {
    rate: rec.rate,
    baseRate: rec.baseRate,
    cap: rec.cap,
    conditions: rec.conditions,
    conditionTags: rec.conditionTags,
  };
  const plain = plainConditions(rule, card);
  const plan = planItem(rec);
  if (plan?.kind === "required" && !plain.todo.some((t) => t.includes(rec.plan))) plain.todo.unshift(`切換到「${rec.plan}」方案`);
  return plain;
}

/** 「重點」四段：dl.kv，沒有內容的段落不顯示；整塊都沒有回傳 null。 */
function buildKv(plain, { how = true, todo = true } = {}) {
  const rows = [];
  if (how && mixText(plain)) rows.push(["回饋怎麼來", [plain.how]]);
  if (todo && plain.todo.length) rows.push(["要做的事", plain.todo]);
  if (plain.cap.length) rows.push(["上限", plain.cap]);
  if (plain.exclude.length) rows.push(["不算回饋", plain.exclude, "no"]);
  if (!rows.length) return null;
  const dl = make("dl", "kv");
  for (const [term, lines, cls] of rows) {
    const row = make("div", cls);
    const dd = make("dd");
    lines.forEach((line, i) => dd.append(...(i ? [document.createElement("br"), line] : [line])));
    row.append(make("dt", null, term), dd);
    dl.append(row);
  }
  return dl;
}

/** 這筆回饋那句：「凱基・這筆回饋約 NT$23」，到上限加「已達上限」。 */
function subLine(rec) {
  const sub = make("p", "answer-sub");
  sub.append(shortBankName(bankNameById(rec.bankId)));
  if (typeof rec.estimatedAmount === "number") sub.append(`・這筆${gainText(rec.estimatedAmount, unitOf(rec))}`);
  if (rec.capped) sub.append(" ", make("span", "gain-cap", "已達上限"));
  return sub;
}

/** 「你的卡裡最好」：看全部卡、而且有加卡時才有；第 1 名就是自己的卡時直接說。 */
function buildMine(list, top) {
  const mine = new Set(currentVisibleMyCardIds());
  if (!mine.size || effectiveScope(state.scope, [...mine]) !== SCOPE.ALL) return null;
  const best = list.find((r) => mine.has(r.cardId)) ?? buildResultList(state.recommendations, false).find((r) => mine.has(r.cardId));
  const box = make("p", "mine");
  if (!best) box.append(make("span", null, "你的卡在這裡沒有回饋資料"));
  else if (best === top) box.append(make("span", null, "這張就在你的卡裡"), make("b", "num", best.rateText));
  else if (list.includes(best)) {
    // 在清單裡就能點，跟點右欄那列一樣換成這張
    const btn = makeButton("mine-btn");
    btn.append(make("span", null, `你的卡裡最好：${best.cardName}`), make("b", "num", best.rateText));
    btn.setAttribute("aria-label", `你的卡裡最好：${best.cardName} ${best.rateText}，換成看這張`);
    btn.addEventListener("click", () => chooseCard(best, list));
    box.classList.add("is-btn");
    box.append(btn);
  } else box.append(make("span", null, `你的卡裡最好：${best.cardName}`), make("b", "num", best.rateText));
  return box;
}

/** 第 1 名：大卡面＋「在全聯刷 NT$1,000，最划算的是」＋大字回饋率＋卡名＋銀行・這筆回饋＋你的卡裡最好。 */
function buildAnswer(rec, color, list, rank = 0) {
  const box = make("div", "hero");
  const faceWrap = makeButton("hero-face");
  faceWrap.setAttribute("aria-label", `看 ${rec.cardName} 的回饋與方案`);
  faceWrap.append(buildFace(rec, color, "lg"));
  faceWrap.addEventListener("click", () => openSheetFor(rec, color, faceWrap));
  const name = make("h2", "answer-name");
  const nameBtn = makeButton("answer-name-btn", rec.cardName);
  nameBtn.addEventListener("click", () => openSheetFor(rec, color, nameBtn));
  name.append(nameBtn);

  const text = make("div", "hero-text");
  const q = make("p", "answer-q", `${whereText(state.match)}刷 ${money(state.amountUsed)}，${rank ? `你選的第 ${rank + 1} 名` : "最划算的是"}`);
  if (rank) q.append(make("span", "answer-q-top", `（第 1 名是 ${list[0].cardName} ${list[0].rateText}，${gapText(list[0], rec)}）`));
  q.id = "result-title";
  q.tabIndex = -1;
  const big = make("p", "answer-big num", rec.rateText);
  const unit = rateUnitText(unitOf(rec));
  if (unit) big.append(make("small", null, unit));
  text.append(q, big);
  const alt = notBirthdayLine(rec.plan, nonBirthdayRec(rec));
  if (alt) text.append(make("p", "answer-alt", alt));
  text.append(name, subLine(rec));
  const mine = buildMine(list, rec);
  if (mine) text.append(mine);
  box.append(faceWrap, text);
  return box;
}

/** 這次店家的脈絡（認範圍句、挑「這家店要注意」用，見 result-notes.mjs）。 */
function storeCtx() {
  const { categories, categoryKeywords, merchants } = state.data;
  return storeContext({ match: state.match, categories, categoryKeywords, merchants });
}

/** 一個白底小框：小標＋一行一句；沒有句子回傳 null。 */
function buildNote(title, lines, className) {
  if (!lines.length) return null;
  const box = make("div", ["note", className].filter(Boolean).join(" "));
  const body = make("div", "note-body");
  for (const line of lines) body.append(make("p", null, line));
  box.append(make("p", "note-title", title), body);
  return box;
}

/** 主卡下面：要先符合（門檻或設定）、這家店要注意；右下：為什麼是 X%（回饋怎麼組成＋上限）。 */
function renderNotes(rec, ctx) {
  const plain = conditionsOf(rec);
  const { need, store } = splitNotes(plain, ctx);
  const gated = rec.group === "gated";
  const needLines = need.length ? need : gated ? [needText(rec)].filter(Boolean) : [];
  const notes = [buildNote(gated ? "要先符合" : "不用門檻，設好這些就有", needLines), buildNote("這家店要注意", store, "is-warn")].filter(Boolean);
  els.answerNotice.replaceChildren(...notes);
  els.answerNotice.hidden = notes.length === 0;
  const why = buildNote(`為什麼是 ${rec.rateText}`, [whyText(plain)].filter(Boolean));
  els.answerWhy.replaceChildren(...(why ? [why] : []));
  els.answerWhy.hidden = !why;
}

/**
 * 右欄點一張（或「你的卡裡最好」）：左邊整塊換成這張（老闆 2026-12-09）。換搜尋、金額就回第 1 名（queryKey）。
 * 手機清單在詳細下面，點了捲回詳細開頭，焦點放在「你選的第 N 名」那句。
 */
function chooseCard(rec, list) {
  state.chosen = { key: queryKey(), cardId: rec.cardId };
  renderMatchAndResults();
  const title = document.getElementById("result-title");
  if (!title) return;
  if (title.getBoundingClientRect().top < 0) els.top.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  title.focus({ preventScroll: true });
}

/** 選的不是第 1 名時，跟第 1 名差多少：比這筆約拿多少（點數、哩程已換成台幣），算不出就只比回饋率。 */
function gapText(first, rec) {
  const gap = first.estimatedAmount - rec.estimatedAmount;
  if (Number.isFinite(gap) && gap >= 1) return `這張約少拿 ${money(gap)}`;
  return first.effectiveRate > rec.effectiveRate ? "這張回饋比較低" : "這張回饋一樣";
}

/** 右欄一列：名次、卡面、卡名＋一行門檻、回饋率＋這筆約拿多少；點了左邊換成這張，選中的那列加底色。 */
function buildStackItem(rec, rank, color, ctx, list, current) {
  const li = document.createElement("li");
  const button = makeButton("alt");
  const { need } = splitNotes(conditionsOf(rec), ctx);
  const line = needLine(need, rec.group === "gated", needText(rec));
  const mid = make("span", "alt-mid");
  const bank = shortBankName(bankNameById(rec.bankId));
  // 卡名已含銀行名（中國信託 uniopen、滙豐Live+）就不重複；簡稱尾字跟卡名頭字同字（第一 一卡通）讀起來像打錯，補回「銀行」
  const label = rec.cardName.startsWith(bank) ? rec.cardName : `${bank}${rec.cardName[0] === bank.at(-1) ? "銀行" : ""} ${rec.cardName}`;
  mid.append(make("b", "alt-name", label), make("small", `alt-need${line.kind === "easy" ? " is-easy" : ""}`, line.text));
  const rate = make("span", "alt-rate");
  rate.append(make("strong", "num", rec.rateText));
  if (typeof rec.estimatedAmount === "number") rate.append(make("small", "num", `約 ${money(rec.estimatedAmount)}`));
  button.append(make("span", "alt-rank num", String(rank + 1)), buildFace(rec, color, "sm"), mid, rate);
  button.setAttribute("aria-label", `第 ${rank + 1} 名 ${rec.cardName} ${rec.rateText}，換成看這張`);
  if (current) {
    button.classList.add("is-current");
    button.setAttribute("aria-current", "true");
  }
  button.addEventListener("click", () => chooseCard(rec, list));
  li.append(button);
  return li;
}

/**
 * 點找卡結果的卡（大卡、第 2～6 名）開看卡彈窗（card-sheet.mjs）。找卡頁一律當沒持有開：
 * 換卡面等留在我的卡頁；已在我的卡裡的不放辦卡鈕、不算值多少。關掉焦點回到點的那顆。
 */
async function openSheetFor(rec, color, from) {
  const card = cardById(rec.cardId);
  if (!card) return;
  state.homeStores = await userStore.prefs.get("homeStores"); // 每次開都重讀，名單才是最新的
  const id = card.id;
  const mine = currentVisibleMyCardIds();
  const held = mine.includes(id);
  const stores = resolveHomeStores(state.data, state.homeStores);
  const today = localToday();
  openCardSheet({
    card,
    today,
    categoryNames: Object.fromEntries(state.data.categories.map((c) => [c.id, c.name])),
    basics: state.basics.cards?.find((b) => b.cardId === id),
    applyUrl: held ? null : applyLink(state.basics, id, "find"),
    faceEl: buildFace(rec, color, "sm"),
    bankLine: bankNameById(card.bankId),
    worth: held ? "" : worthText(yearWorth(state.data, stores, id, mine, today)),
    stores: storeRows(state.data, stores, id, today),
    merchants: state.data.merchants,
    homeNames: stores.map((s) => s.name),
    searched: state.match?.type === "merchant" ? state.match.merchantName : null,
    owned: null,
    onClose: () => from.isConnected && from.focus(),
  });
}

/** 這次查詢是哪家店、多少錢（換店或換金額時右欄選的主卡作廢，回到第 1 名）。 */
function queryKey() {
  const m = state.match;
  return m ? [m.type, m.merchantName || m.categoryId, state.amountUsed].join("|") : "";
}

function hideTopAndRest() {
  lastTopKey = null;
  state.top = null;
  els.results.hidden = true;
  els.top.hidden = true;
  els.resultsMore.hidden = true;
  els.resultCta.hidden = true;
  els.showAllBtn.hidden = true;
}

function showEmptyHint(text) {
  els.resultsEmptyHint.hidden = false;
  els.resultsEmptyHint.textContent = text;
}

function hideEmptyHint() {
  els.resultsEmptyHint.hidden = true;
}

function renderMatchAndResults() {
  const match = state.match;
  const hintText = matchHintText(match);
  els.matchHint.hidden = hintText === "";
  els.matchHint.textContent = hintText;

  renderCategoryQuickPicker(match);

  const noQueryYet = !match || match.type === "empty";
  if (noQueryYet || match.type === "need-category") {
    hideTopAndRest();
    if (noQueryYet) hideEmptyHint();
    else showEmptyHint("請選擇類別查詢。");
    return;
  }

  // 一條清單：開關決定只留不用做事的，或每張卡取實拿最高那列；篩完是空的自動放寬（不改偏好）；「顯示全部」展開
  const view = relaxedList(state.recommendations, state.onlyDirect, isMyScope() ? () => state.allRecommendations : null);
  const list = view.list;
  // 右欄從第 1 名列起，預設 6 張（手機 CSS 只露 4 張），「看全部」展開
  const chosenIdx = state.chosen?.key === queryKey() ? list.findIndex((r) => r.cardId === state.chosen.cardId) : -1;
  const topIdx = chosenIdx > 0 ? chosenIdx : 0;

  // 放寬到全部卡還是空的才算沒結果
  if (list.length === 0) {
    hideTopAndRest();
    showEmptyHint(state.checkingMode ? "目前還沒有可以推薦的卡，晚點再來看看。" : "找不到符合的回饋，換個店名，或在金額設定裡改看全部卡試試。");
    return;
  }

  hideEmptyHint();
  renderAmountChips();

  const top = list[topIdx] ?? null;
  state.top = top;
  // 配色依據是「這次推薦結果」裡銀行第一次出現的順序，用完整清單，按「顯示全部」時已在畫面上的卡顏色不變
  const bankOrder = bankColorOrder(view.mine ? state.recommendations : state.allRecommendations);

  renderFilters(list, view);

  els.results.hidden = false;
  els.top.hidden = false;
  els.resultsMore.hidden = false;
  els.topNotice.hidden = !!top;

  const ctx = storeCtx();
  if (top) renderNotes(top, ctx);
  else els.answerNotice.hidden = els.answerWhy.hidden = true;

  if (top) {
    const answer = buildAnswer(top, bankColor(top.bankId, bankOrder), list, topIdx);
    // 換了查詢或主卡才播進場（說明「答案換了」），換金額重算同一張卡不重播
    const topKey = [match.type, match.merchantName || match.categoryId, top.bankId, top.cardName].join("|");
    if (topKey !== lastTopKey) answer.classList.add("is-fresh");
    lastTopKey = topKey;
    els.answerBody.replaceChildren(answer);
    els.ctaHowBtn.textContent = `怎麼拿到 ${top.rateText}`;
    renderCtaAdd();
  } else {
    lastTopKey = null;
    els.answerBody.replaceChildren();
  }
  els.resultCta.hidden = !top;

  const rows = list.map((rec, rank) => ({ rec, rank }));
  // 選中的在收合範圍外（手機露 4 張、電腦 6 張）就維持展開，選中那列才看得到
  const open = state.showAll || topIdx >= 4;
  const rest = open ? rows : rows.slice(0, 6);
  els.rest.hidden = list.length < 2;
  els.rest.classList.toggle("is-all", open);
  els.restSub.textContent = `由高到低，點一張看它的條件；金額是這筆 ${money(state.amountUsed)} 約拿多少`;
  els.stack.replaceChildren(...rest.map(({ rec, rank }) => buildStackItem(rec, rank, bankColor(rec.bankId, bankOrder), ctx, list, rank === topIdx)));
  els.restCount.textContent = `${list.length} 張`;
  els.showAllBtn.hidden = open || list.length <= 4;
  els.showAllBtn.classList.toggle("is-desk-hidden", list.length <= 6);
}

/** 「加到我的卡」：第 1 名已經在我的卡就改成不能按的「已在我的卡」。 */
function renderCtaAdd() {
  for (const btn of [els.ctaAddBtn, els.condAddBtn]) {
    const id = btn === els.condAddBtn ? els.condSheet.dataset.cardId : state.top?.cardId;
    const has = Boolean(id) && state.myCardIds.includes(id);
    btn.textContent = has ? "已在我的卡" : "加到我的卡";
    btn.disabled = has;
  }
}

async function addToMyCards(cardId) {
  if (!cardId || state.myCardIds.includes(cardId)) return;
  state.myCardIds = await userStore.myCards.add(cardId);
  recompute();
  showToast(`已加入 ${cardById(cardId)?.name ?? "這張卡"}`);
}

/** 2a 條件彈窗：怎麼拿到 X%、卡名、銀行・回饋怎麼來、編號步驟、上限與不算回饋、相關攻略。 */
function openCondSheet(rec, color) {
  const plain = conditionsOf(rec);
  els.condSheet.dataset.cardId = rec.cardId;
  els.condTitle.textContent = `怎麼拿到 ${rec.rateText}`;
  const head = make("div", "cond-card");
  const name = make("div");
  name.append(make("p", "cond-name", rec.cardName), make("p", "cond-how", [shortBankName(bankNameById(rec.bankId)), plain.how].filter(Boolean).join("・")));
  head.append(buildFace(rec, color ?? bankColor(rec.bankId, bankColorOrder(state.recommendations)), "sm"), name);
  const steps = make("ol", "steps");
  for (const t of [...plain.todo, "結帳時直接刷這張卡"]) steps.append(make("li", null, t));
  const kv = buildKv(plain, { how: false, todo: false });
  els.condBody.replaceChildren(head, make("p", "steps-title", "要做的事"), steps, ...(kv ? [kv] : []));

  const guide = state.hubIndex && searchHub(state.hubIndex, state.query, localToday())?.guides?.[0];
  els.condGuideLink.hidden = !guide;
  if (guide) {
    els.condGuideLink.href = `/guide/${guide.slug}/`;
    els.condGuideLink.textContent = state.match?.merchantName ? `看${state.match.merchantName}攻略` : "看相關攻略";
  }
  renderCtaAdd();
  els.condSheet.showModal();
}

/** 結果頁的金額膠囊：$300／$1,000／$3,000／$10,000／其他金額；不在清單的金額顯示在「其他金額」那顆上。 */
function renderAmountChips() {
  const used = state.amountUsed;
  const chips = AMOUNT_CHIPS.map((n) => {
    const b = makeButton("chip num", `$${fmtAmount.format(n)}`);
    b.setAttribute("aria-pressed", String(used === n));
    b.addEventListener("click", () => {
      state.amount = n;
      els.amountInput.value = fmtAmount.format(n);
      recompute();
    });
    return b;
  });
  const custom = typeof used === "number" && !AMOUNT_CHIPS.includes(used);
  const other = makeButton("chip", custom ? `自訂 $${fmtAmount.format(used)}` : "其他金額");
  other.setAttribute("aria-pressed", String(custom));
  other.setAttribute("aria-haspopup", "dialog");
  other.setAttribute("aria-label", custom ? `這筆 ${money(used)}，改金額` : "其他金額");
  other.addEventListener("click", openAmountSheet);
  els.amountChips.replaceChildren(...chips, other);
}

/**
 * 結果頁篩選（sprint 018 方向 2B）：兩顆膠囊「只看無腦刷」「只看我的卡」，開著的打勾變綠；
 * 有卡被篩掉時下面一條黃色提示，寫出排除幾張、為什麼，按「一起看」兩個篩選一起關掉。
 * @param {Array} list 目前畫面上的清單（已套篩選）
 */
function renderFilters(list, view) {
  const n = currentVisibleMyCardIds().length;
  // 膠囊照這次實際的篩選顯示：被自動放寬的那顆是未勾
  const mine = n > 0 && view.mine;
  const onlyDirect = view.onlyDirect;
  const chip = (label, on, onClick) => {
    const b = makeButton("chip filter-chip", `${on ? "✓" : "＋"} ${label}`);
    b.setAttribute("aria-pressed", String(on));
    b.addEventListener("click", onClick);
    return b;
  };
  const direct = chip("只看無腦刷", onlyDirect, () => setFilters({ onlyDirect: !onlyDirect }));
  const my = chip(n ? `只看我的卡 ${n} 張` : "只看我的卡", mine, () => setFilters({ scope: mine ? SCOPE.ALL : SCOPE.MY }));
  my.disabled = n === 0;
  if (!n) my.title = "還沒加卡";
  els.filterChips.replaceChildren(direct, my);

  // 一張卡只算一列（取最高的那種回饋）；「比第 1 名高」那句拿掉了：右欄能點選第 N 名後跟「第 1 名」打架（Soso 2026-12-09）
  const all = buildResultList(state.allRecommendations, false);
  const shown = new Set(list.map((r) => r.cardId));
  const hidden = all.filter((r) => !shown.has(r.cardId)).length;
  const why = [onlyDirect && "要做事才有回饋", mine && "不在我的卡"].filter(Boolean).join("、");
  const parts = [relaxText(view.relaxed, n), hidden && `已先排除 ${hidden} 張卡（${why}）`].filter(Boolean);
  els.gatedHint.hidden = parts.length === 0;
  els.gatedHintText.textContent = parts.join("，");
}

/** 自動放寬了什麼，一句話講給使用者聽；沒放寬回傳空字串。 */
function relaxText(relaxed, n) {
  const m = state.match;
  const place = m?.type === "merchant" ? m.merchantName : m?.categoryName ? `${m.categoryName}類` : "這裡";
  const noDirect = relaxed.includes("direct");
  if (relaxed.includes("mine")) return `你的 ${n} 張卡在${place}沒有回饋，${noDirect ? "也沒有無腦刷的卡，先列全部要做事才拿得到的" : "先列全部的卡"}`;
  return noDirect ? `${place}沒有無腦刷的卡，先列要做事才拿得到的` : "";
}

/** 目前是不是「只看我的卡」（有卡才算）。 */
function isMyScope() {
  return effectiveScope(state.scope, currentVisibleMyCardIds()) === SCOPE.MY;
}

function setFilters({ onlyDirect = state.onlyDirect, scope = state.scope }) {
  if (state.onlyDirect !== onlyDirect) {
    state.onlyDirect = onlyDirect;
    userStore.prefs.set("onlyDirect", onlyDirect);
  }
  state.scope = scope;
  state.showAll = false;
  recompute();
}

function openAmountSheet() {
  els.amountInput.value = state.amountUsed ? fmtAmount.format(state.amountUsed) : "";
  els.amountSheet.showModal();
}

function applyAmountSheet() {
  state.amount = parseAmount(els.amountInput.value);
  state.showAll = false;
  els.amountSheet.close();
  recompute();
}

function buildKeypad() {
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "000", "0", "⌫"];
  els.amountKeys.replaceChildren(
    ...keys.map((k) => {
      const b = makeButton("key num", k);
      if (k === "⌫") b.setAttribute("aria-label", "刪掉一位");
      b.addEventListener("click", () => {
        const digits = els.amountInput.value.replace(/\D/g, "");
        const next = k === "⌫" ? digits.slice(0, -1) : (digits + k).replace(/^0+/, "").slice(0, 7);
        els.amountInput.value = next ? fmtAmount.format(Number(next)) : "";
      });
      return b;
    })
  );
}

/**
 * 一次查詢的第 1 名，跟結果頁同一套（runRecommend＋relaxedList）：首頁格子、附近的店清單共用。
 * entry 格式同 runEntry（商家用名稱查、類別直接查類別）；scope 預設跟結果頁一樣（有加卡看我的卡，沒加卡看全部）。
 */
function bestForEntry(entry, scope = state.scope) {
  const cat = entry.kind === "category";
  const args = { query: cat ? CATEGORY_PICK_QUERY : entry.name, selectedCategoryId: resolveSelectedCategoryId(cat ? entry.id : null), amount: state.amount, scope };
  const { result, amountUsed } = runRecommend(args);
  const mine = effectiveScope(scope, currentVisibleMyCardIds()) === SCOPE.MY;
  const all = () => runRecommend({ ...args, amount: amountUsed, scope: SCOPE.ALL }).result.recommendations;
  return relaxedList(result.recommendations, state.onlyDirect, mine ? all : null).list[0] ?? null;
}

const bestFor = (name) => bestForEntry({ kind: "merchant", name });

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** 回饋率進場時從 0 滾到目標值（只處理「2.3%」這種純數字＋%，其他寫法直接顯示）；結束一定停在原字串。 */
function rollRate(el, text, delay) {
  const m = /^(\d+(?:\.(\d+))?)%$/.exec(text);
  if (!m || reducedMotion()) return;
  const to = Number(m[1]);
  const digits = m[2]?.length ?? 0;
  const dur = 700;
  let start = null;
  el.textContent = (0).toFixed(digits) + "%";
  const step = (now) => {
    start ??= now + delay;
    const t = Math.min(1, Math.max(0, (now - start) / dur));
    el.textContent = t < 1 ? (to * (1 - (1 - t) ** 3)).toFixed(digits) + "%" : text;
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

let homeEntered = false; // 進場動態只在第一次畫首頁時跑，之後改名單、換金額重畫不再跳

/** 首頁「常去的店」格子：店名 ›、第 1 名卡面、回饋率、卡名；點了直接看那間店的結果。 */
function renderHomeStores() {
  const stores = resolveHomeStores(state.data, state.homeStores);
  renderHomeScope(stores.length > 0);
  if (!stores.length) {
    // 全刪光：照 gemini-12-10/10，米色虛線框裡放貓＋標題＋一句說明＋實心加店鈕
    const li = make("li", "store-grid-empty");
    const cat = make("img", "store-grid-empty-cat");
    Object.assign(cat, { src: "/illustrations/cat-calculator.webp", width: 512, height: 512, alt: "", decoding: "async" });
    const add = makeButton("btn", "＋ 新增常用店家");
    add.setAttribute("aria-haspopup", "dialog");
    add.addEventListener("click", openStoresSheet);
    li.append(cat, make("p", "store-grid-empty-title", "你還沒有常用的店喔！"), make("p", null, "新增常用店家，一秒幫你算出哪張卡回饋最高"), add);
    els.homeStoreGrid.replaceChildren(li);
    return;
  }
  const recs = stores.map((s) => bestFor(s.name));
  const bankOrder = bankColorOrder(recs.filter(Boolean));
  const enter = !homeEntered;
  homeEntered = true;
  els.homeStoreGrid.replaceChildren(
    ...stores.map((s, i) => {
      const rec = recs[i];
      const li = document.createElement("li");
      const button = makeButton("tile");
      const label = make("span", "tile-store");
      label.append(s.label, make("span", "tile-go", "›"));
      button.append(label);
      if (enter) {
        li.className = "rise";
        li.style.setProperty("--i", i);
      }
      if (rec) {
        const rate = make("span", "tile-rate");
        const num = make("b", "num", rec.rateText);
        if (enter) rollRate(num, rec.rateText, i * 50);
        rate.append(num, make("small", null, rec.cardName));
        button.append(buildFace(rec, bankColor(rec.bankId, bankOrder), "md"), rate);
        button.setAttribute("aria-label", `${s.label}，最划算 ${rec.cardName} ${rec.rateText}`);
      } else {
        button.append(make("span", "tile-empty", "還沒有回饋資料"));
      }
      button.addEventListener("click", () => runEntry({ kind: "merchant", name: s.name }, { push: true }));
      li.append(button);
      return li;
    })
  );
}

/**
 * 常用的店的範圍切換：跟結果頁同一顆「只看我的卡」膠囊、同一個 state.scope／setFilters，
 * 關掉就看全部的卡（想辦新卡時比）；沒加卡時膠囊不能按，旁邊引導去加卡。
 */
function renderHomeScope(show) {
  const n = currentVisibleMyCardIds().length;
  const mine = n > 0 && isMyScope();
  const chip = makeButton("chip filter-chip", `${mine ? "✓" : "＋"} ${n ? `只看我的卡 ${n} 張` : "只看我的卡"}`);
  chip.setAttribute("aria-pressed", String(mine));
  chip.addEventListener("click", () => {
    setFilters({ scope: mine ? SCOPE.ALL : SCOPE.MY });
    els.homeScope.querySelector("button")?.focus(); // 重畫後焦點留在膠囊上
  });
  chip.disabled = n === 0;
  const parts = [chip];
  if (!n) {
    const add = make("a", "home-scope-add", "先加卡");
    add.href = "/my-cards/";
    parts.push(add);
  }
  els.homeScope.hidden = !show;
  els.homeScope.replaceChildren(...parts);
}

/** 編輯中的名單（存在面板上，按「完成」才寫進瀏覽器）。 */
function storesDraft() {
  return JSON.parse(els.storesSheet.dataset.selected || "[]");
}

/** 改名單後重畫，焦點放回原本那顆按鈕（focusSel 是重畫後要找的選擇器），鍵盤使用者不會掉到頂端。 */
function setStoresDraft(next, focusSel) {
  els.storesSheet.dataset.selected = JSON.stringify(next);
  renderStoresSheet(next);
  if (focusSel) (els.storesSheet.querySelector(focusSel) || els.storesFind).focus();
}

const storeLabel = (name) => STORE_CHOICES.find((s) => s.name === name)?.label ?? name;

/** 4c 編輯常去的店：上面是自己的名單（上移、下移、刪除），下面搜尋加店與熱門快選，最多 8 間。 */
function renderStoresSheet(selected) {
  const full = selected.length >= HOME_STORES_MAX;
  els.storesNote.textContent = full
    ? `已滿 ${HOME_STORES_MAX} 間，先刪掉一間才能再加。`
    : `已選 ${selected.length} 間，最多 ${HOME_STORES_MAX} 間。按住左邊把手拖曳或用上下鍵調順序，首頁照這個順序排。`;
  els.storesList.replaceChildren(
    ...selected.map((name, i) => {
      const label = storeLabel(name);
      const li = make("li", "stores-row");
      li.dataset.name = name;
      const up = makeButton("stores-move", "↑");
      up.dataset.act = "up";
      up.setAttribute("aria-label", `${label}往前移`);
      up.disabled = i === 0;
      up.addEventListener("click", () => setStoresDraft(moveHomeStore(selected, i, -1), `[data-name="${CSS.escape(name)}"] [data-act="up"]:not(:disabled), [data-name="${CSS.escape(name)}"] [data-act="down"]`));
      const down = makeButton("stores-move", "↓");
      down.dataset.act = "down";
      down.setAttribute("aria-label", `${label}往後移`);
      down.disabled = i === selected.length - 1;
      down.addEventListener("click", () => setStoresDraft(moveHomeStore(selected, i, 1), `[data-name="${CSS.escape(name)}"] [data-act="down"]:not(:disabled), [data-name="${CSS.escape(name)}"] [data-act="up"]`));
      const del = makeButton("stores-del", "刪除");
      del.setAttribute("aria-label", `刪除${label}`);
      const nextName = selected[i + 1] ?? selected[i - 1];
      del.addEventListener("click", () => setStoresDraft(removeHomeStore(selected, name), nextName ? `[data-name="${CSS.escape(nextName)}"] .stores-del` : null));
      const grip = make("span", "stores-grip", "⠿");
      grip.title = "按住拖曳換順序";
      grip.setAttribute("aria-hidden", "true"); // 鍵盤與報讀用 ↑↓ 鈕
      li.append(grip, make("span", "stores-num num", String(i + 1)), make("span", "stores-name", label), up, down, del);
      return li;
    })
  );
  if (!selected.length) els.storesList.replaceChildren(make("li", "stores-none", "名單是空的，從下面搜尋或點熱門的店加進來。"));
  renderStoresHits(selected);
  els.storesChips.replaceChildren(
    ...resolveHomeStoresAll().map((s) => {
      const on = selected.includes(s.name);
      const b = makeButton("chip", `${on ? "✓ " : "＋ "}${s.label}`);
      b.dataset.name = s.name;
      b.setAttribute("aria-pressed", String(on));
      b.disabled = !on && full;
      b.addEventListener("click", () =>
        setStoresDraft(on ? removeHomeStore(selected, s.name) : addHomeStore(selected, s.name), `.store-chips [data-name="${CSS.escape(s.name)}"]`)
      );
      return b;
    })
  );
}

/** 搜尋加店：沿用找卡的商家比對（名稱＋別名）；資料裡沒有的店算不出回饋，不能加。 */
function renderStoresHits(selected) {
  const q = els.storesFind.value.trim();
  const hits = q ? findMerchantSuggestions(q, state.data?.merchants, 6) : [];
  els.storesMiss.hidden = !q || hits.length > 0;
  els.storesMiss.textContent = q && !hits.length ? `找不到「${q}」。這間店還沒有回饋資料，算不出刷哪張，所以暫時不能加；可以換個寫法試試（英文名、簡稱）。` : "";
  els.storesHits.replaceChildren(
    ...hits.map((m) => {
      const keys = [m.name, ...(m.aliases || [])].map(normalize);
      const have = selected.some((n) => keys.includes(normalize(n))); // 熱門清單用的名稱可能是別名（7-11），同一間店不重複加
      const b = makeButton("stores-hit", have ? `✓ ${m.name}（已在名單）` : `＋ ${m.name}`);
      b.disabled = have || selected.length >= HOME_STORES_MAX;
      b.addEventListener("click", () => {
        els.storesFind.value = "";
        setStoresDraft(addHomeStore(selected, m.name), `[data-name="${CSS.escape(m.name)}"] .stores-del`);
      });
      const li = make("li");
      li.append(b);
      return li;
    })
  );
}

/** 資料裡查得到的全部候選店（不截 8 間）。 */
function resolveHomeStoresAll() {
  const out = [];
  for (let i = 0; i < STORE_CHOICES.length; i += HOME_STORES_MAX) {
    out.push(...resolveHomeStores(state.data, STORE_CHOICES.slice(i, i + HOME_STORES_MAX).map((s) => s.name)));
  }
  return out;
}

function openStoresSheet() {
  const selected = resolveHomeStores(state.data, state.homeStores).map((s) => s.name);
  els.storesSheet.dataset.selected = JSON.stringify(selected);
  els.storesFind.value = "";
  renderStoresSheet(selected);
  els.storesSheet.showModal();
}

// 搜尋結果下方的「相關攻略與優惠」：最多 3 筆（攻略優先），沒有就整區不顯示；索引載不到也不報錯（sprint 015 T10）
function renderRelated() {
  const hits = state.hubIndex && state.match && state.match.type !== "empty" && searchHub(state.hubIndex, state.query, localToday());
  const items = hits ? [...hits.guides, ...hits.offers].slice(0, 3) : [];
  if (!els.related) {
    if (!items.length) return;
    els.related = document.createElement("section");
    els.related.className = "related";
    els.related.setAttribute("aria-labelledby", "related-title");
    els.resultsMore.append(els.related);
  }
  els.related.hidden = items.length === 0;
  const head = make("h3", "sec-title", "相關攻略與優惠");
  head.id = "related-title";
  const list = make("ul", "related-list");
  for (const it of items) {
    const a = make("a", "related-link");
    const kind = make("span", "related-kind");
    const title = make("span", "related-name", it.title);
    if (it.slug) {
      a.href = `/guide/${it.slug}/`;
      kind.textContent = GUIDE_TYPE[it.type];
    } else {
      a.href = it.sourceUrl;
      a.target = "_blank";
      a.rel = "noopener";
      kind.textContent = "優惠";
      a.setAttribute("aria-label", `${it.title}（銀行官網，另開新分頁）`);
    }
    a.append(kind, title);
    if (!it.slug) a.append(make("span", "related-ext", "官網 ↗"));
    const li = document.createElement("li");
    li.append(a);
    list.append(li);
  }
  els.related.replaceChildren(head, list);
}

function renderCardSearchResults() {
  els.cardSearchResults.replaceChildren();
  const term = state.cardSearch.trim();
  if (term === "") return;

  const normalizedTerm = normalize(term);
  const matches = state.data.cards
    .filter((card) => {
      const bankName = bankNameById(card.bankId);
      return normalize(card.name).includes(normalizedTerm) || normalize(bankName).includes(normalizedTerm);
    })
    .slice(0, 20);

  if (matches.length === 0) {
    els.cardSearchResults.appendChild(make("li", "empty-hint", "找不到符合的銀行或卡名。"));
    return;
  }

  for (const card of matches) {
    const inMyCards = state.myCardIds.includes(card.id);
    const li = make("li", "card-search-item");
    li.appendChild(make("span", null, `${bankNameById(card.bankId)}　${card.name}`));
    const button = makeButton("btn-small", inMyCards ? "移除" : "加入");
    button.addEventListener("click", async () => {
      if (inMyCards) return removeMyCard(card);
      state.myCardIds = await userStore.myCards.add(card.id);
      recompute();
      showToast(`已加入 ${card.name}`);
    });
    li.appendChild(button);
    els.cardSearchResults.appendChild(li);
  }
}

/** 移除不跳確認：底部「已移除 X　復原」，幾秒內點復原就插回原位置。 */
async function removeMyCard(card) {
  const before = state.myCardIds;
  state.myCardIds = await userStore.myCards.remove(card.id);
  recompute();
  showToast(`已移除 ${card.name}`, {
    action: "復原",
    onAction: async () => {
      if (state.myCardIds.includes(card.id)) return;
      await userStore.myCards.set(before);
      state.myCardIds = before;
      recompute();
    },
  });
}

function renderMyCards() {
  const visibleIds = currentVisibleMyCardIds();
  els.myCardsCount.textContent = String(visibleIds.length);
  els.toolbarMyCardsCount.textContent = String(visibleIds.length);
  els.toolbarMyCardsCount.hidden = visibleIds.length === 0; // 導覽「我的卡」旁的張數徽章，沒卡就不顯示
  els.myCardsList.replaceChildren();

  for (const cardId of visibleIds) {
    const card = cardById(cardId);
    if (!card) continue; // 理論上不會發生（visibleIds 已篩過 data.cards），防呆用
    const li = make("li", "chip-item");
    li.appendChild(make("span", null, `${bankNameById(card.bankId)}　${card.name}`));
    const removeBtn = makeButton("btn-small", "移除");
    removeBtn.addEventListener("click", () => removeMyCard(card));
    li.appendChild(removeBtn);
    els.myCardsList.appendChild(li);
  }

  renderCardSearchResults();
}

/** 加卡提示：真的沒加過卡，跟加過卡但目前全部看不到（例如存的是草稿卡 id），用不同句子。 */
function emptyMyCardsText() {
  return hasHiddenMyCards(state.myCardIds, currentVisibleMyCardIds()) ? "你加入的卡暫時看不到，晚點再來看看。" : "還沒加你的卡，先看全部卡的排名。";
}

function hideSuggestions() {
  els.merchantSuggestions.hidden = true;
  els.merchantSuggestions.replaceChildren();
  els.queryInput.setAttribute("aria-expanded", "false");
}

function showLoadError(message) {
  els.loadingHint.hidden = true;
  els.loadError.textContent = message;
  els.loadError.hidden = false;
  els.draftBanner.hidden = true;
  els.checkingBanner.hidden = true;
  els.queryForm.hidden = true;
  els.queryTools.hidden = true;
  els.homeStores.hidden = true;
  els.amountChips.hidden = true;
  els.emptyMyCards.hidden = true;
  els.categoryQuickPicker.hidden = true;
  hideTopAndRest();
  hideEmptyHint();
  hideSuggestions();
}

/** 導覽目前在哪一頁：沒查詢、不是找卡模式＝熟門熟路，其餘＝找卡。 */
function setNavCurrent(tab) {
  for (const a of document.querySelectorAll(".site-nav-tabs a[data-tab]")) {
    if (a.dataset.tab === tab) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
}

function render() {
  if (state.loadError) {
    showLoadError(state.loadError);
    return;
  }

  els.loadingHint.hidden = true;
  els.loadError.hidden = true;
  els.queryForm.hidden = false;
  els.queryTools.hidden = false;
  els.draftBanner.hidden = !state.draftMode;

  // 零張 verified 卡時（例如資料還在逐批更新），不顯示開發者用的錯誤文案；查詢仍可用，只是暫時沒有結果
  state.checkingMode = state.data.cards.length === 0 && !state.draftMode;
  els.checkingBanner.hidden = !state.checkingMode;

  renderMyCards();

  const searching = Boolean(state.match && state.match.type !== "empty");
  // 「我的卡片」是空的時候查詢自動改用全部卡別（見 recompute()），這裡只顯示一行加卡提示（AC-11b）
  els.emptyMyCards.hidden = !searching || !shouldPromptEmptyMyCards(state.scope, currentVisibleMyCardIds());
  els.emptyMyCardsText.textContent = emptyMyCardsText();

  renderMatchAndResults();
  renderQuickAndRecent();
  els.amountChips.hidden = els.filterChips.hidden = !searching || els.top.hidden;
  if (els.amountChips.hidden) els.gatedHint.hidden = true;
  els.queryClearBtn.hidden = els.queryInput.value === "";
  els.app.classList.toggle("has-result", !els.top.hidden);
  renderRelated();
}

/** 主卡是慶生月方案時，同一張卡拿掉生日月規則、在這次搜的店再算一次：其他月份用哪個權益、拿多少。 */
function nonBirthdayRec(rec) {
  const card = cardById(rec.cardId);
  if (!card || !card.rules?.some(isBirthdayRule)) return null;
  const { result } = runRecommend({
    query: state.pickedCategory ? CATEGORY_PICK_QUERY : state.query,
    selectedCategoryId: resolveSelectedCategoryId(state.pickedCategory?.id ?? state.selectedCategoryId),
    amount: state.amountUsed,
    onlyCard: withoutBirthday(card),
  });
  return result.recommendations.reduce((a, b) => (!a || b.effectiveRate > a.effectiveRate ? b : a), null);
}

/** 呼叫推薦引擎：沒填金額時用類別預設金額再算一次，讓每張卡都有這筆回饋（排序不變，引擎排序本來就用這個金額）。 */
function runRecommend({ query, selectedCategoryId, amount, scope = state.scope, onlyCard = null }) {
  const visibleIds = currentVisibleMyCardIds();
  const useScope = effectiveScope(scope, visibleIds);
  const args = {
    query,
    selectedCategoryId,
    cards: onlyCard ? [onlyCard] : state.data.cards,
    merchants: state.data.merchants,
    categoryKeywords: state.data.categoryKeywords,
    categories: state.data.categories,
    categoryDefaults: state.data.categoryDefaults,
    cardIds: onlyCard ? [onlyCard.id] : useScope === SCOPE.MY ? visibleIds : null,
    today: localToday(),
    amount,
    includeUnverified: state.draftMode, // ?draft=1 時納入草稿卡（tasks.md T17）
    networkChoice: heldNetworkChoice(cardChoices(), state.myCardIds), // 我的卡裡選了卡組織的，限其他卡組織的規則不算；沒選照現狀
  };
  let result = recommend(args);
  let amountUsed = amount;
  if (!(typeof amount === "number" && amount > 0) && result.recommendations.length) {
    amountUsed = sortAmountFor(result.match, amount);
    result = recommend({ ...args, amount: amountUsed });
  }
  return { result, amountUsed };
}

function recompute() {
  if (!state.data) return;
  // 查無商家、也推測不出類別時，一律帶保底的「一般消費」類別，直接顯示一般消費排行（AC-04）
  const args = {
    query: state.pickedCategory ? CATEGORY_PICK_QUERY : state.query,
    selectedCategoryId: resolveSelectedCategoryId(state.pickedCategory?.id ?? state.selectedCategoryId),
    amount: state.amount,
  };
  const { result, amountUsed } = runRecommend(args);
  // 黃色提示條要數「全部卡」裡被篩掉幾張、我的卡都沒回饋時要放寬到全部卡；只看我的卡時多算一次全部卡（同一個金額）
  const all = isMyScope() ? runRecommend({ ...args, amount: amountUsed, scope: SCOPE.ALL }) : { result, amountUsed };
  // 我的卡在這裡都沒回饋時算不出排序金額，改用全部卡那次的
  state.amountUsed = amountUsed > 0 ? amountUsed : all.amountUsed;
  state.match = result.match;
  state.recommendations = result.recommendations;
  state.allRecommendations = all.result.recommendations;
  render();
}

/**
 * 一次查詢：商家用名稱查，類別直接查類別。建議、快捷、最近查詢、首頁格子共用，
 * 讓「點一下就出結果」只有一條路徑（T19）。push＝從首頁點進來，記一筆瀏覽紀錄，按返回回到首頁。
 * @param {{kind: "merchant" | "category", id?: string, name: string}} entry
 */
async function runEntry(entry, { push = false } = {}) {
  if (push) history.pushState({ q: entry.name }, "", `/?q=${encodeURIComponent(entry.name)}`);
  state.query = entry.name;
  state.pickedCategory = entry.kind === "category" ? { id: entry.id, name: entry.name } : null;
  state.via = entry.via ?? null;
  state.selectedCategoryId = null;
  state.showAll = false;
  els.queryInput.value = entry.via?.store ?? entry.name; // 附近商家點進來時輸入框放店名，最近查詢仍記類別
  els.queryInput.blur(); // 收起手機鍵盤，結果才看得到
  hideSuggestions();
  state.recent = await userStore.recent.push({
    kind: entry.kind,
    name: entry.name,
    ...(entry.kind === "category" ? { id: entry.id } : {}),
  });
  recompute();
  if (window.scrollY > 0) window.scrollTo(0, 0);
}

/** 打字查詢（按 Enter 或離開輸入框）：把已經比對到商家（或推測出類別）的查詢記進最近查詢。 */
function rememberTypedQuery() {
  if (state.pickedCategory) return;
  const entry = typedQueryEntry(state.match);
  if (entry) userStore.recent.push(entry).then((list) => (state.recent = list));
}

/** 情境入口小卡（超商、網購…）：線條圖示＋字，點了查該類別，跟點常用 chip 同一條路徑。 */
const SCENARIO_ICONS = {
  "convenience-store": ["M3 9.5 4.5 4h15L21 9.5", "M3 9.5a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0", "M5 12.5V20h14v-7.5"],
  "online-shopping": ["M5 8h14l-1 12H6L5 8z", "M9 8V7a3 3 0 0 1 6 0v1"],
  gas: ["M5 20V5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v15", "M4 20h11", "M7 8h5", "M14 9h2.5a1.5 1.5 0 0 1 1.5 1.5v6a1.5 1.5 0 0 0 3 0V8l-3-3"],
  overseas: ["M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0", "M3 12h18", "M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18"],
};

/** public/icons/categories/ 有去背圖示的類別（換皮 32-3）；沒有的（超商）照舊用線條圖示 */
const CATEGORY_ICON_IDS = new Set(["cinema", "coffee", "department-store", "dining", "entertainment", "gas", "mobile-payment", "online-shopping", "overseas", "pharmacy", "supermarket", "transport", "travel"]);

function buildScenario(entry) {
  const button = makeButton("scenario-card");
  if (CATEGORY_ICON_IDS.has(entry.id)) {
    const img = make("img", "scenario-icon");
    Object.assign(img, { src: `/icons/categories/${entry.id}.webp`, alt: "", width: 256, height: 256, decoding: "async" });
    button.append(img, make("span", null, entry.label));
    button.addEventListener("click", () => runEntry(entry));
    return button;
  }
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  for (const d of SCENARIO_ICONS[entry.id] || []) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    svg.appendChild(path);
  }
  button.append(svg, make("span", null, entry.label));
  button.addEventListener("click", () => runEntry(entry));
  return button;
}

function buildChip(entry, className) {
  const button = makeButton(className, entry.name);
  button.addEventListener("click", () => runEntry(entry));
  return button;
}

/**
 * 沒查詢時：首頁顯示「熟門熟路」大標與常去的店格子；找卡模式（?find=1、按「換一間」）顯示最近查詢與常用。
 * 有查詢時兩者都收起，把第一屏留給結果。
 */
function renderQuickAndRecent() {
  const noQueryYet = !state.match || state.match.type === "empty";
  const home = noQueryYet && !state.findMode;
  els.quickSection.hidden = !noQueryYet || home;
  els.homeStores.hidden = !home;
  els.homeHead.hidden = !noQueryYet;
  els.homeTitle.textContent = home ? "熟門熟路" : "找卡";
  els.homeSub.textContent = home ? "你常用的店，最划算的卡先排好了" : "輸入店名，或點下面常用的店";
  els.app.classList.toggle("is-home", noQueryYet);
  els.app.classList.toggle("is-front", home); // 只有熟門熟路（不含找卡）：標題置中、旁邊放貓
  els.app.classList.toggle("is-searching", !noQueryYet);
  setNavCurrent(home ? "home" : "find");
  if (home) renderHomeStores();
  if (!noQueryYet || home) return;

  els.scenarioList.replaceChildren(...resolveScenarios(state.data).map(buildScenario));

  const categoryIds = new Set((state.data.categories || []).map((c) => c.id));
  const recent = state.recent.filter((r) => r.kind === "merchant" || categoryIds.has(r.id));
  els.recentGroup.hidden = recent.length === 0;
  els.recentList.replaceChildren(...recent.map((r) => buildChip(r, "quick-chip quick-chip--recent")));

  els.quickList.replaceChildren(...resolveQuickPicks(state.data).map((p) => buildChip(p, "quick-chip")));
}

/** 輸入時即時建議：商家與類別一起列（類別有「類別」標籤），點選就直接查詢（AC-17）。 */
function renderSuggestions() {
  const suggestions = withNearby(state.query, findSuggestions(state.query, state.data.merchants, state.data.categories, 8), nearbyForSuggest, 8);
  els.merchantSuggestions.replaceChildren();
  const show = suggestions.length > 0;
  els.merchantSuggestions.hidden = !show;
  els.queryInput.setAttribute("aria-expanded", String(show));
  if (!show) return;

  for (const item of suggestions) {
    const li = document.createElement("li");
    const button = makeButton("suggestion-item");
    if (item.kind === "category") button.appendChild(make("span", "suggestion-kind", "類別"));
    button.appendChild(make("span", null, item.name));
    if (item.distanceM != null) button.appendChild(make("span", "suggestion-dist num", distanceText(item.distanceM)));
    button.addEventListener("click", () => runEntry(item));
    li.appendChild(button);
    els.merchantSuggestions.appendChild(li);
  }
}

/**
 * 點搜尋框時帶出附近店家：只用已經開過的定位（這次拿過位置，或權限已是「允許」），
 * 不會為了這個主動跳權限詢問；拿不到就什麼都不做，建議清單維持原樣。
 */
async function refreshNearbySuggestions() {
  let here = knownPosition();
  if (!here) {
    if ((await permissionState()) !== "granted") return;
    here = (await locate()).here;
    if (!here) return;
  }
  geoPlacesPromise ??= getGeo().then(decodeGeo).catch(() => (geoPlacesPromise = null));
  const places = await geoPlacesPromise;
  if (!places) return;
  nearbyForSuggest = nearbyFromGeo(places, here, SUGGEST_NEARBY_M, new Map(state.data.merchants.map((m) => [m.id, m])));
  if (document.activeElement === els.queryInput) renderSuggestions();
}

function clearQuery() {
  els.queryInput.value = "";
  state.query = "";
  state.pickedCategory = null;
  state.via = null;
  state.selectedCategoryId = null;
  state.showAll = false;
  hideSuggestions();
  recompute();
}

function wireEvents() {
  els.queryForm.addEventListener("submit", (event) => event.preventDefault());

  els.queryInput.addEventListener("input", (event) => {
    state.query = event.target.value;
    state.pickedCategory = null;
    state.via = null;
    state.selectedCategoryId = null;
    state.showAll = false;
    renderSuggestions();
    recompute();
  });

  els.queryInput.addEventListener("focus", refreshNearbySuggestions);

  // 點輸入框或建議清單以外的地方，收起建議清單（不綁在 input 的 blur，避免點建議項目時清單先被收起來）
  document.addEventListener("click", (event) => {
    if (els.merchantSuggestions.hidden) return;
    if (els.queryInput.contains(event.target) || els.merchantSuggestions.contains(event.target)) return;
    hideSuggestions();
  });

  // 沒按 Enter、直接點空白處離開輸入框，也算一次查詢（T19 主管退件③）
  els.queryInput.addEventListener("change", rememberTypedQuery);

  els.queryInput.addEventListener("keydown", (event) => {
    if (event.key === "Escape") hideSuggestions();
    if (event.key === "Enter") {
      rememberTypedQuery();
      hideSuggestions();
      els.queryInput.blur();
      renderQuickAndRecent();
      if (window.scrollY > 0) window.scrollTo(0, 0);
    }
  });

  // 「換一間」：清掉查詢、回到找卡（最近查詢與常用），游標放回搜尋框
  els.queryClearBtn.addEventListener("click", () => {
    state.findMode = true;
    clearQuery();
    els.queryInput.focus();
  });

  els.recentClearBtn.addEventListener("click", async () => {
    state.recent = await userStore.recent.clear();
    renderQuickAndRecent();
    els.queryInput.focus(); // 清除鈕隨最近查詢消失，焦點移回輸入框，不要掉到頁面頂端
  });

  els.nearbyBtn.addEventListener("click", () => nearbyPanel.open());
  els.nearbyHomeBtn.addEventListener("click", () => nearbyPanel.open());
  els.homeStoresEdit.addEventListener("click", openStoresSheet);

  els.storesDone.addEventListener("click", async () => {
    const selected = JSON.parse(els.storesSheet.dataset.selected || "[]");
    state.homeStores = selected;
    await userStore.prefs.set("homeStores", selected);
    els.storesSheet.close();
    renderQuickAndRecent();
    showToast("已存常用的店");
  });
  els.storesFind.addEventListener("input", () => renderStoresHits(storesDraft()));
  enableDragSort(els.storesList, { handle: ".stores-grip", onDrop: (from, to) => setStoresDraft(moveTo(storesDraft(), from, to)) });

  // 首頁格子點進結果後按返回：回到首頁（沒有 ?q）或那次查詢
  window.addEventListener("popstate", () => {
    const q = parseInitialQuery(window.location.search);
    if (q) runEntry({ kind: "merchant", name: q });
    else {
      state.findMode = false;
      clearQuery();
    }
  });

  // 搜尋列固定在頂端時多一條底線，跟下面捲動的內容分得開；只讀一次捲動位置，用 rAF 節流。
  let scrollTick = false;
  window.addEventListener(
    "scroll",
    () => {
      if (scrollTick) return;
      scrollTick = true;
      requestAnimationFrame(() => {
        scrollTick = false;
        els.queryForm.classList.toggle("is-stuck", window.scrollY > 24);
      });
    },
    { passive: true }
  );

  // 2b 金額彈窗：手機上用數字鍵，電腦可以直接打字；Enter 或「看結果」套用
  buildKeypad();
  els.amountInput.addEventListener("input", () => {
    const digits = els.amountInput.value.replace(/\D/g, "").slice(0, 7);
    els.amountInput.value = digits ? fmtAmount.format(Number(digits)) : "";
  });
  els.amountInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") applyAmountSheet();
  });
  els.amountDone.addEventListener("click", applyAmountSheet);

  // 按鈕點完會被藏起來，焦點交給結果那行，鍵盤與螢幕閱讀器才知道清單換了（主管 T08 建議③）
  els.gatedHintBtn.addEventListener("click", () => {
    setFilters({ onlyDirect: false, scope: SCOPE.ALL });
    document.getElementById("result-title")?.focus();
  });

  els.showAllBtn.addEventListener("click", () => {
    state.showAll = true;
    animateHeight(els.stack, renderMatchAndResults);
  });

  els.ctaHowBtn.addEventListener("click", () => state.top && openCondSheet(state.top));
  els.ctaAddBtn.addEventListener("click", () => addToMyCards(state.top?.cardId));
  els.condAddBtn.addEventListener("click", () => addToMyCards(els.condSheet.dataset.cardId));

  // 所有彈窗：關閉鈕（data-close）與點遮罩關閉
  for (const dialog of document.querySelectorAll("dialog.sheet")) {
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog || event.target.closest("[data-close]")) dialog.close();
    });
  }

  // 加卡入口：查詢範圍已經自動改用全部卡別顯示結果（見 recompute()），這個按鈕只開對話框並把焦點帶到搜尋欄（AC-11b）
  els.addCardShortcutBtn.addEventListener("click", () => {
    els.myCardsDialog.showModal();
    els.cardSearchInput.focus();
  });

  els.closeMyCardsBtn.addEventListener("click", () => els.myCardsDialog.close());

  els.cardSearchInput.addEventListener("input", (event) => {
    state.cardSearch = event.target.value;
    renderMyCards();
  });
}

async function loadData() {
  const baseUrl = resolveDataBaseUrl(window.location.search);
  try {
    configure({ baseUrl, includeUnverified: state.draftMode });
    const [data, images, basics] = await Promise.all([getCatalog(), getCardImages(), getCardBasics().catch(() => ({ cards: [] }))]);
    state.data = data;
    state.images = images;
    state.basics = basics;
    state.loadError = null;
  } catch (err) {
    console.error("資料載入失敗", baseUrl, err); // 細節留給開發者看，畫面不放內部路徑（product-pitfalls 第 7 條）
    state.loadError = "資料載入失敗，請重新整理。";
  }
  if (state.loadError) return render();
  // 讀出完整清單即可，不在這裡篩掉看不到的 id——篩選交給 currentVisibleMyCardIds()（tasks.md T17）
  [state.myCardIds, state.recent, state.onlyDirect, state.homeStores] = await Promise.all([
    userStore.myCards.list(),
    userStore.recent.list(),
    userStore.prefs.get("onlyDirect").then((v) => v ?? DEFAULT_ONLY_DIRECT),
    userStore.prefs.get("homeStores"),
  ]);
  // 按上一頁從快取還原時，常用的店可能在別頁或別的分頁改過：重讀再畫首頁格子
  window.addEventListener("pageshow", async (e) => {
    if (!e.persisted) return;
    state.homeStores = await userStore.prefs.get("homeStores");
    render();
  });
  // ?q=<商家名>：帶進查詢框並走一般打字查詢的路徑；?amount=、?scope= 從攻略頁帶過來，數字才對得上
  const q = parseInitialQuery(window.location.search);
  const amount = q && parseInitialAmount(window.location.search);
  const scope = q && parseInitialScope(window.location.search);
  if (scope) state.scope = scope;
  if (amount) state.amount = amount;
  if (q) {
    els.queryInput.value = q;
    state.query = q;
  }
  recompute();
  if (state.findMode && !q) els.queryInput.focus();
  getSearchIndex().then((idx) => { state.hubIndex = idx; renderRelated(); }, () => {}); // 攻略索引晚到、失敗都不影響推薦
}

function bootstrap() {
  cacheEls();
  nearbyPanel = createNearbyPanel({
    getData: () => state.data,
    generalId: GENERAL_CATEGORY_ID,
    // 清單每間店直接列第 1 名
    // 「只看我的卡」跟結果頁、首頁同一個 state.scope：清單上的第 1 名跟點進去的結果對得上
    bestFor: (entry) => bestForEntry(entry),
    myCardCount: () => currentVisibleMyCardIds().length,
    isMine: isMyScope,
    setMine: (on) => setFilters({ scope: on ? SCOPE.MY : SCOPE.ALL }),
    buildFace: (rec) => buildFace(rec, bankColor(rec.bankId, bankColorOrder([rec])), "md"),
    onPick: async (entry) => {
      await runEntry(entry);
      document.getElementById("result-title")?.focus(); // 面板關閉後焦點落在結果那行，螢幕閱讀器直接讀到結果
    },
    onSearchByName: () => els.queryInput.focus(), // 地圖查不到時的退路：回搜尋框
  });
  // 是否開啟草稿資料預覽模式（?draft=1），在最前面就決定好，載入資料與之後每次 recompute() 都要用同一個值（tasks.md T17）
  state.draftMode = isDraftMode(window.location.search);
  state.findMode = new URLSearchParams(window.location.search).has("find");
  wireEvents();
  loadData();
}

bootstrap();
