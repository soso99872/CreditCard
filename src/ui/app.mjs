// 網頁介面的進入點：負責載入資料、綁定畫面事件、呼叫推薦引擎並重新渲染。
// 只從 src/engine/index.mjs 匯入引擎 API（見 src/engine/README.md），不直接 import 引擎內部模組。
// 結果版面照 sprint 012 方向 B（design-proposals/012/B.html）：第 1 名卡名大字當答案＋試算金額，
// 要注意在旁邊白框；其他選擇是比較表，每列是 <details>，點開看上限與要注意。
// 可測的純邏輯已抽到同目錄的 date.mjs、storage.mjs、query-params.mjs、view-state.mjs、footer.mjs、
// suggest.mjs、card-color.mjs、bank-name.mjs、result-list.mjs、condition-kind.mjs，本檔只處理 DOM，不另外寫測試
// （見 tasks.md T03、T12-2b）。

import { normalize, recommend, CATEGORY_PICK_QUERY } from "../engine/index.mjs";
import { configure, getCardImages, getCatalog, getSearchIndex } from "../data/source.mjs";
import { searchHub } from "../guide/hub.mjs";
import { GUIDE_TYPE } from "../guide/render.mjs";
import { localToday } from "./date.mjs";
import { resolveDataBaseUrl, isDraftMode, parseInitialQuery, parseInitialAmount, parseInitialScope } from "./query-params.mjs";
import {
  SCOPE,
  defaultScope,
  shouldPromptEmptyMyCards,
  effectiveScope,
  truncateTop,
  parseAmount,
  GENERAL_CATEGORY_ID,
  resolveSelectedCategoryId,
  visibleMyCardIds,
  hasHiddenMyCards,
} from "./view-state.mjs";
import { latestCheckedAt, checkedAtBadge } from "./footer.mjs";
import { rewardUnitOf, rateUnitText, gainText } from "./reward-text.mjs";
import { findSuggestions } from "./suggest.mjs";
import { userStore } from "../data/user-store.mjs";
import { resolveQuickPicks, resolveScenarios } from "./quick-picks.mjs";
import { showsCategoryFallback, typedQueryEntry } from "./entry.mjs";
import { bankColor, bankColorOrder } from "./card-color.mjs";
import { cardFace, cardFaceEl } from "./card-face.mjs";
import { shortBankName } from "./bank-name.mjs";
import { createNearbyPanel } from "./nearby-panel.mjs";
import { buildResultList, betterGatedCount, isPlanDup, needText, planItem, TAG_TEXT } from "./result-list.mjs";
import { conditionKind, visibleCondition } from "./condition-kind.mjs";

/** 直接依類別查詢時餵給引擎的查詢字串：不會對到任何商家或類別關鍵字，引擎就會走「使用者選類別」那條路。 */

const fmtAmount = new Intl.NumberFormat("zh-TW");

const REGION_IDS = ["japan", "korea", "thailand", "singapore", "americas", "europe"];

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
  onlyDirect: true, // 「只看無腦刷」開關；預設開，使用者切換後記在 localStorage（loadData 讀出）
  // 「我的卡片」存在 storage 的完整清單，含目前看不到的 id（例如未開 ?draft=1 時的
  // 草稿卡）；畫面顯示與查詢範圍一律用 currentVisibleMyCardIds() 篩出的子集，
  // 新增或移除時才操作這個完整清單，避免看不到的 id 被覆寫掉（tasks.md T17）。
  myCardIds: [],
  cardSearch: "",
  match: null,
  recommendations: [],
  images: { items: [] }, // 卡面圖清單（getCardImages）；讀不到就全是銀行色卡
  draftMode: false, // ?draft=1 時為 true：loadAllData／recommend 都帶 includeUnverified（tasks.md T17）
  checkingMode: false, // 資料載入成功，但目前沒有任何張 verified 卡（主管 T14 建議：不要顯示開發者文案）
};

let dealInObserver = null;
let nearbyPanel = null;
/** 上一次畫面上第 1 名是哪張（含查詢對象）；換了才播「從搜尋列抽出來」的動畫，輸入金額重算時不重播。 */
let lastTopKey = null;

/**
 * 目前資料中看得到的「我的卡片」id，見 state.myCardIds 的註解。
 * @returns {string[]}
 */
function currentVisibleMyCardIds() {
  return visibleMyCardIds(state.myCardIds, state.data?.cards);
}

function cacheEls() {
  els.app = document.querySelector(".app");
  els.queryTools = document.getElementById("query-tools");
  els.queryClearBtn = document.getElementById("query-clear-btn");
  els.quickSection = document.getElementById("quick-section");
  els.recentGroup = document.getElementById("recent-group");
  els.recentList = document.getElementById("recent-list");
  els.recentClearBtn = document.getElementById("recent-clear-btn");
  els.quickList = document.getElementById("quick-list");
  els.scenarioList = document.getElementById("scenario-list");
  els.controls = document.getElementById("query-controls");
  els.nearbyBtn = document.getElementById("nearby-btn");
  els.checkedAt = document.getElementById("checked-at");
  els.loadingHint = document.getElementById("loading-hint");
  els.loadError = document.getElementById("load-error");
  els.draftBanner = document.getElementById("draft-banner");
  els.checkingBanner = document.getElementById("checking-banner");

  els.queryForm = document.getElementById("query-form");
  els.queryInput = document.getElementById("query-input");
  els.merchantSuggestions = document.getElementById("merchant-suggestions");
  els.amountInput = document.getElementById("amount-input");
  els.scopeRadios = Array.from(document.querySelectorAll('input[name="scope"]'));
  els.toolbarMyCardsCount = document.getElementById("toolbar-my-cards-count");
  els.matchHint = document.getElementById("match-hint");
  els.categoryQuickPicker = document.getElementById("category-quick-picker");
  els.categoryQuickList = document.getElementById("category-quick-list");

  els.emptyMyCards = document.getElementById("empty-my-cards");
  els.emptyMyCardsText = document.getElementById("empty-my-cards-text");
  els.addCardShortcutBtn = document.getElementById("add-card-shortcut-btn");

  els.results = document.getElementById("results");
  els.top = document.getElementById("top");
  els.resultTitle = document.getElementById("result-title");
  els.bestTag = document.getElementById("best-tag");
  els.answerBody = document.getElementById("answer-body");
  els.answerNotice = document.getElementById("answer-notice");
  els.gatedHint = document.getElementById("gated-hint");
  els.gatedHintBtn = document.getElementById("gated-hint-btn");
  els.restCount = document.getElementById("rest-count");
  els.restColAmount = document.getElementById("rest-col-amount");

  els.topNotice = document.getElementById("top-notice");
  els.rest = document.getElementById("rest");
  els.stack = document.getElementById("stack");
  els.onlyDirect = document.getElementById("only-direct");
  els.resultFoot = document.getElementById("result-foot");
  els.nearbyResultBtn = document.getElementById("nearby-result-btn");
  els.showAllBtn = document.getElementById("show-all-btn");

  els.resultsEmptyHint = document.getElementById("results-empty-hint");

  els.myCardsDialog = document.getElementById("my-cards-dialog");
  els.closeMyCardsBtn = document.getElementById("close-my-cards-btn");
  els.myCardsCount = document.getElementById("my-cards-count");
  els.myCardsList = document.getElementById("my-cards-list");
  els.cardSearchInput = document.getElementById("card-search-input");
  els.cardSearchResults = document.getElementById("card-search-results");
}

function bankNameById(bankId) {
  const issuer = state.data?.issuers.find((i) => i.id === bankId);
  return issuer ? issuer.name : bankId;
}

function matchHintText(match) {
  // 直接點類別（快捷、建議、最近查詢）不是「查不到」，標題已寫明類別，不再多一行提示
  if (!match || state.pickedCategory) return "";
  switch (match.type) {
    // category-guess、category-selected 不再另寫一行：結果標題已經說了（T08）
    case "need-category":
      // 理論上不會再出現：recompute() 一律帶保底類別呼叫 recommend()，
      // 保留這個分支只是避免引擎行為變動時畫面整個不顯示任何提示。
      return "找不到這家店，先選類別：";
    default:
      return "";
  }
}

/**
 * 結果標題「在 {商家}，刷這張」：照抄 d-wallet.html，但補上 D 的示範資料沒有涵蓋的
 * 比對結果（推測類別、使用者手動選類別、一般消費排行）。
 * @param {object} match recommend() 回傳的 match（已確定不是 empty／need-category）
 * @returns {Array<string | HTMLElement>}
 */
function resultTitleParts(match, hasTop = true) {
  const parts = titleParts(match);
  // 無腦刷組沒有卡時，不能再說「刷這張」，改成跟 #top-notice 一致（無腦刷組沒卡）的說法
  return hasTop ? parts : parts.map((t) => (t === "，刷這張" ? "，看這幾張" : t === "刷這張" ? "看這幾張" : t));
}

function titleParts(match) {
  const strong = (text) => {
    const node = document.createElement("strong");
    node.textContent = text;
    return node;
  };
  switch (match.type) {
    case "merchant":
      return ["在", strong(match.merchantName), "，刷這張"];
    case "category-guess":
      return ["看起來是", strong(match.categoryName), "，刷這張"];
    case "category-selected":
      // 從附近商家點進來：類別是依店家類型推測的，不是使用者選的，標題要寫出店名（T18b 主管退件①）
      if (state.via?.how === "osm-guess") return [strong(state.via.store), "看起來是", strong(match.categoryName), "，刷這張"];
      if (state.via?.how === "osm-none") return [strong(state.via.store), "對不到商家，以", strong("一般消費"), "排序"];
      return match.categoryId === GENERAL_CATEGORY_ID
        ? ["找不到符合的類別，以", strong("一般消費"), "排序"]
        : ["依你選的", strong(match.categoryName), "類別，刷這張"];
    default:
      return ["刷這張"];
  }
}

/**
 * 查無商家、也推測不出類別時，在結果上方顯示類別快選鈕（餐飲、咖啡…），
 * 點了就改依該類別推薦（PRD v2.2、AC-04）。「一般消費」本身不開放手動選擇，
 * 它是比對不到時的保底結果，不應該出現在快選鈕裡。
 * 目前共 21 顆：手機寬度排成一列橫向捲動（T24）。
 */
function renderCategoryQuickPicker(match) {
  const show = showsCategoryFallback(match, state.pickedCategory);
  els.categoryQuickPicker.hidden = !show;
  els.categoryQuickList.replaceChildren();
  if (!show) return;

  const categories = (state.data.categories || []).filter((c) => c.id !== GENERAL_CATEGORY_ID);

  for (const category of categories) {
    // ui-lint-allow touch-action: 本檔建立的按鈕都吃 styles.css 開頭的全域 button 規則（已設好雙擊不放大），單獨檢查這支 JS 時看不到那份 CSS
    const button = document.createElement("button");
    button.type = "button";
    button.className = "category-quick-btn";
    button.textContent = category.name;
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

/** 停掉上一輪的「發牌」IntersectionObserver，避免捲動時觸發到已經不存在的卡堆。 */
function stopDealAnimation() {
  if (dealInObserver) {
    dealInObserver.disconnect();
    dealInObserver = null;
  }
}

/** 跟 styles.css 的 `min(var(--i, 0), 8)` 對應：延遲最多算到第 8 列，見那裡的註解。 */
const DEAL_STAGGER_CAP = 8;

/**
 * 比較表的進場動畫：捲到畫面內才一列列滑上來（說明「清單換了、順序重排了」），最後補一個兜底，
 * 時間到就拿掉動畫直接停在終點（電腦忙、掉幀時也不會卡在半路）。
 * prefers-reduced-motion 交給 CSS（styles.css 的對應 media query）。
 * @param {number} count 列數，用來算兜底的等待時間
 */
function startDealAnimation(count) {
  stopDealAnimation();
  dealInObserver = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        els.stack.classList.add("is-in");
        stopDealAnimation();
        const staggerCount = Math.min(count, DEAL_STAGGER_CAP);
        setTimeout(() => els.stack.classList.add("dealt"), staggerCount * 30 + 400);
      }
    },
    { threshold: 0.1 }
  );
  dealInObserver.observe(els.stack);
}

/** 排序用金額：使用者有填用使用者的，否則類別預設（同引擎的查找順序：類別→上位類別→海外地區→default）。 */
function sortAmountFor(match) {
  if (typeof state.amount === "number" && state.amount > 0) return state.amount;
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
  return rewardUnitOf(rec, state.data.cards.find((c) => c.id === rec.cardId));
}

/** 試算行兩段：「刷 NT$X」與「回饋約 …」。X 是畫面這次用的金額（使用者填的，沒填用類別預設），回饋是引擎並行公式算的等值新台幣，照單位寫（gainText）。 */
function rewardParts(rec) {
  if (typeof rec.estimatedAmount !== "number") return null;
  return [`刷 ${money(state.amountUsed)}`, gainText(rec.estimatedAmount, unitOf(rec))];
}

/** 回饋那句＋到上限時後面的小字標「已達上限」（不包進括號：窄欄不會只剩一個括號掉到第二行）。 */
function gainNodes(rec, text) {
  return rec.capped ? [text, " ", make("span", "gain-cap", "已達上限")] : [text];
}

function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

const NOTICE_SHOWN = 3; // 手機上要注意先露幾條，其餘收起（styles.css .notice-list.is-clamped）

/**
 * 要注意：要切換的方案與「必須／可選／會變少／不含」類條件，每條前面一個小標籤；沒有條目回傳 null（整塊不出現）。
 * 講來源、本站怎麼算的半句先拿掉（visibleCondition），說明類（info）不上畫面（老闆 2026-11-26：使用者不需要知道怎麼算）。
 * 超過 3 條時手機先收起，下面一顆「再看 N 條」。回傳要放進畫面的節點陣列。
 */
function buildNotice(rec) {
  const plan = planItem(rec);
  const items = [
    ...(plan?.kind === "required" ? [plan] : []),
    ...rec.conditions.filter((text) => !isPlanDup(rec, text)).map(visibleCondition).filter(Boolean).map((text) => ({ kind: conditionKind(text), text })).filter((x) => x.kind !== "info" && x.kind !== "source"),
  ];
  if (!items.length) return null;
  const ul = make("ul", "notice-list");
  for (const { kind, text } of items) {
    const li = document.createElement("li");
    const tag = make("span", "kind-tag", { optional: "可選", downgrade: "會變少", exclude: "不含" }[kind] || "必須");
    tag.dataset.kind = kind;
    li.append(tag, make("span", null, text));
    ul.appendChild(li);
  }
  if (items.length <= NOTICE_SHOWN) return [ul];
  ul.classList.add("is-clamped");
  const more = make("button", "link-button notice-more", `再看 ${items.length - NOTICE_SHOWN} 條`);
  more.type = "button";
  more.addEventListener("click", () => {
    ul.classList.remove("is-clamped");
    more.remove();
    const next = ul.children[NOTICE_SHOWN];
    next.tabIndex = -1;
    next.focus();
  });
  return [ul, more];
}

/** 「有條件」小標籤：清單裡取最高實拿的那列是有門檻的規則時才有。 */
function buildGatedTag() {
  return make("em", "row-flag", "有條件");
}

/** 小卡面：有官方卡面圖用圖，沒圖是銀行色卡（顏色只留給「卡」，DESIGN.md 第 2 節）。 */
function buildFace(rec, color) {
  return cardFaceEl(cardFace({ id: rec.cardId, name: rec.cardName }, { bankName: bankNameById(rec.bankId), images: state.images, color }), { size: "sm" });
}

/** 第 1 名答案：卡名大字、試算金額、銀行・回饋率＋單位・上限、條件標籤。 */
function buildAnswer(rec, color) {
  const box = make("div", "answer-main");

  const name = make("p", "answer-name");
  name.append(buildFace(rec, color), make("span", null, rec.cardName));
  box.append(name);

  const parts = rewardParts(rec);
  if (parts) {
    const gain = make("p", "answer-gain num");
    const reward = make("span", null);
    reward.append(...gainNodes(rec, parts[1]));
    gain.append(make("span", null, parts[0]), " ", reward);
    box.append(gain);
  }

  const meta = make("p", "answer-meta");
  const unit = rateUnitText(unitOf(rec));
  meta.append(shortBankName(bankNameById(rec.bankId)), "・", make("span", "answer-rate num", rec.rateText), unit ? ` ${unit}` : "", "・", rec.capText);
  if (rec.group === "gated") meta.append(" ", buildGatedTag(), ` ${needText(rec)}`);
  box.append(meta);

  if (rec.conditionTags.length) {
    const ul = make("ul", "tag-list");
    ul.setAttribute("aria-label", "回饋條件");
    for (const t of rec.conditionTags) ul.appendChild(make("li", null, TAG_TEXT[t] ?? t));
    box.appendChild(ul);
  }
  return box;
}

/**
 * 其他選擇：比較表的一列（<details>，點開看上限、要注意）。
 * 收合時一列＝名次、卡名（銀行、有條件、需要什麼）、回饋率、試算、上限。
 * @param {object} rec
 * @param {number} rank 0-based 總名次（這裡一定是 1 以上）
 * @param {string} color bankColor() 算好的顏色
 */
function buildStackItem(rec, rank, color) {
  const li = document.createElement("li");
  li.style.setProperty("--i", String(Math.max(0, rank - 1)));

  const card = make("span", "row-card");
  const sub = make("small", null, shortBankName(bankNameById(rec.bankId)));
  if (rec.group === "gated") sub.append(" ", buildGatedTag(), " ", make("span", "row-need", needText(rec)));
  card.append(buildFace(rec, color), make("b", null, rec.cardName), sub);

  // 電腦版欄名寫「刷 NT$X」，手機版標題列寫，每列只露「回饋約 NT$Y」；螢幕閱讀器每列都讀完整一句
  const amount = make("span", "row-amt num");
  const parts = rewardParts(rec);
  if (parts) amount.append(make("span", "sr-only", `${parts[0]} `), ...gainNodes(rec, parts[1]));

  const chevron = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  chevron.setAttribute("viewBox", "0 0 24 24");
  chevron.setAttribute("aria-hidden", "true");
  chevron.classList.add("row-chevron");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "m6 9 6 6 6-6");
  chevron.appendChild(path);

  const summary = document.createElement("summary");
  const rate = make("span", "row-rate num", rec.rateText);
  const unit = rateUnitText(unitOf(rec));
  if (unit) rate.append(" ", make("small", "row-unit", unit));
  summary.append(make("span", "row-rank num", String(rank + 1)), card, rate, amount, make("span", "row-cap", rec.capText), chevron);

  // 上限：手機收合列沒有上限欄，展開才看得到；≥ 960 收合列已有上限欄，展開不再重複（styles.css .row-body .cap-line）
  const body = make("div", "row-body");
  body.append(make("p", "cap-line", rec.capText));
  const notice = buildNotice(rec);
  if (notice) body.append(make("p", "notice-title", "要注意"), ...notice);

  const details = document.createElement("details");
  details.append(summary, body);
  li.appendChild(details);
  return li;
}

function hideTopAndRest() {
  lastTopKey = null;
  els.results.hidden = true;
  els.top.hidden = true;
  els.rest.hidden = true;
  els.resultFoot.hidden = true;
  els.showAllBtn.hidden = true;
  stopDealAnimation();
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
    // 未輸入時有常用快捷就是最好的引導，不再多放一行說明字
    if (noQueryYet && (resolveScenarios(state.data).length > 0 || resolveQuickPicks(state.data).length > 0)) hideEmptyHint();
    else showEmptyHint(noQueryYet ? "輸入商家或選類別，立刻看推薦。" : "請選擇類別查詢。");
    return;
  }

  // 一條清單：開關決定只留無腦刷，或每張卡取實拿最高那列；前 10 名，「顯示全部」展開
  const list = buildResultList(state.recommendations, state.onlyDirect);
  const { visible, hasMore } = truncateTop(list, state.showAll, 10);

  els.onlyDirect.checked = state.onlyDirect;

  if (state.recommendations.length === 0) {
    hideTopAndRest();
    showEmptyHint(
      state.checkingMode
        ? "卡片資料還在核對，先沒有推薦。"
        : "找不到符合的回饋，換個商家名稱或切換查詢範圍試試。"
    );
    return;
  }

  hideEmptyHint();

  const top = visible[0] ?? null;
  // 配色依據是「這次推薦結果」裡銀行第一次出現的順序，用完整清單（state.recommendations）
  // 而不是被「預設前 10 名」截斷後的 visible，這樣按「顯示全部」多展開幾張卡時，已經在
  // 畫面上的卡片顏色不會跟著變（tasks.md T12-2b，老闆 2026-10-15 決定）。
  const bankOrder = bankColorOrder(state.recommendations);

  // 開關開、而且有有條件的卡比第 1 名高：提示一句，點了直接關掉開關（主管第 1 輪問題 4）
  const better = state.onlyDirect ? betterGatedCount(state.recommendations, top) : 0;
  els.gatedHint.hidden = better === 0;
  els.gatedHintBtn.textContent = `關掉「只看無腦刷」可看 ${better} 張有條件、回饋更高的卡`;

  els.results.hidden = false;
  els.top.hidden = false;
  els.resultTitle.replaceChildren(...resultTitleParts(match, !!top));
  els.bestTag.hidden = !top;
  els.topNotice.hidden = !!top;
  stopDealAnimation();
  els.stack.classList.remove("is-in", "dealt");
  els.stack.replaceChildren();

  const notice = top && buildNotice(top);
  els.answerNotice.hidden = !notice;
  els.answerNotice.querySelectorAll(".notice-list, .notice-more").forEach((n) => n.remove());
  if (notice) els.answerNotice.append(...notice);

  if (top) {
    const answer = buildAnswer(top, bankColor(top.bankId, bankOrder));
    // 換了查詢或第 1 名才播進場（說明「答案換了」），輸入金額重算同一張卡不重播
    const topKey = [match.type, match.merchantName || match.categoryId, top.bankId, top.cardName].join("|");
    if (topKey !== lastTopKey) answer.classList.add("is-fresh");
    lastTopKey = topKey;
    els.answerBody.replaceChildren(answer);
  } else {
    lastTopKey = null;
    els.answerBody.replaceChildren();
  }

  const rest = visible.slice(1);
  els.rest.hidden = rest.length === 0;
  if (rest.length) {
    const spend = state.amountUsed ? `刷 ${money(state.amountUsed)}` : "";
    els.restCount.textContent = `${list.length - 1} 張・依${spend ? `${spend} ` : ""}實拿排序`;
    els.restColAmount.textContent = spend;
    rest.forEach((rec, i) => els.stack.appendChild(buildStackItem(rec, i + 1, bankColor(rec.bankId, bankOrder))));
    startDealAnimation(rest.length);
  }

  els.resultFoot.hidden = false;
  els.showAllBtn.hidden = !hasMore;
}

// 搜尋結果下方的「相關攻略與優惠」：最多 3 筆（攻略優先），沒有就整區不顯示；索引載不到也不報錯（sprint 015 T10）
function renderRelated() {
  const hits = state.hubIndex && searchHub(state.hubIndex, state.query, localToday());
  const items = hits ? [...hits.guides, ...hits.offers].slice(0, 3) : [];
  if (!els.related) {
    if (!items.length) return;
    els.related = document.createElement("section");
    els.related.className = "related";
    els.related.setAttribute("aria-labelledby", "related-title");
    els.resultsEmptyHint.after(els.related);
  }
  els.related.hidden = items.length === 0;
  const head = document.createElement("h3");
  head.id = "related-title";
  head.className = "related-title";
  head.textContent = "相關攻略與優惠";
  const list = document.createElement("ul");
  list.className = "related-list";
  for (const it of items) {
    const a = document.createElement("a");
    a.className = "related-link";
    const kind = document.createElement("span");
    kind.className = "related-kind";
    const title = document.createElement("span");
    title.className = "related-name";
    title.textContent = it.title;
    if (it.slug) {
      a.href = `/guide/${it.slug}/`;
      kind.textContent = GUIDE_TYPE[it.type];
    } else {
      a.href = it.sourceUrl;
      a.target = "_blank";
      a.rel = "noopener";
      kind.textContent = "優惠";
      a.setAttribute("aria-label", `${it.title}（官網，另開新分頁）`);
    }
    a.append(kind, title);
    if (!it.slug) {
      const ext = document.createElement("span");
      ext.className = "related-ext";
      ext.textContent = "官網 ↗";
      a.append(ext);
    }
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
    const li = document.createElement("li");
    li.className = "empty-hint";
    li.textContent = "找不到符合的銀行或卡名。";
    els.cardSearchResults.appendChild(li);
    return;
  }

  for (const card of matches) {
    const inMyCards = state.myCardIds.includes(card.id);
    const li = document.createElement("li");
    li.className = "card-search-item";

    const label = document.createElement("span");
    label.textContent = `${bankNameById(card.bankId)}　${card.name}`;
    li.appendChild(label);

    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn-small";
    button.textContent = inMyCards ? "移除" : "加入";
    button.addEventListener("click", async () => {
      state.myCardIds = await (inMyCards ? userStore.myCards.remove(card.id) : userStore.myCards.add(card.id));
      recompute();
    });
    li.appendChild(button);

    els.cardSearchResults.appendChild(li);
  }
}

function renderMyCards() {
  const visibleIds = currentVisibleMyCardIds();
  els.myCardsCount.textContent = String(visibleIds.length);
  els.toolbarMyCardsCount.textContent = String(visibleIds.length);
  els.toolbarMyCardsCount.hidden = visibleIds.length === 0; // 導覽「我的卡」旁的張數徽章，沒卡就不顯示
  els.myCardsList.replaceChildren();

  for (const cardId of visibleIds) {
    const card = state.data.cards.find((c) => c.id === cardId);
    if (!card) continue; // 理論上不會發生（visibleIds 已篩過 data.cards），防呆用

    const li = document.createElement("li");
    li.className = "chip-item";
    const label = document.createElement("span");
    label.textContent = `${bankNameById(card.bankId)}　${card.name}`;
    li.appendChild(label);

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "btn-small";
    removeBtn.textContent = "移除";
    removeBtn.addEventListener("click", async () => {
      state.myCardIds = await userStore.myCards.remove(cardId);
      recompute();
    });
    li.appendChild(removeBtn);

    els.myCardsList.appendChild(li);
  }

  renderCardSearchResults();
}

/**
 * 加卡提示的文案要跟使用者記憶一致（主管 T17 建議）：真的沒加過卡，跟已經加過卡但
 * 目前全部看不到（例如存的是草稿卡 id、沒開 ?draft=1），要用不同句子。
 */
function emptyMyCardsText() {
  return hasHiddenMyCards(state.myCardIds, currentVisibleMyCardIds())
    ? "你加入的卡還在核對，核對完會出現。"
    : "「我的卡片」還沒加卡。";
}

function renderCheckedAt() {
  const badge = checkedAtBadge(latestCheckedAt(state.data.cards, localToday()), localToday());
  els.checkedAt.hidden = !badge;
  els.checkedAt.textContent = badge ? badge.text : "";
  els.checkedAt.dataset.level = badge ? badge.level : "";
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
  els.emptyMyCards.hidden = true;
  els.categoryQuickPicker.hidden = true;
  hideTopAndRest();
  hideEmptyHint();
  hideSuggestions();
  els.checkedAt.hidden = true;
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

  // 零張 verified 卡時（例如 preview 資料還在逐批核對），不要顯示開發者用的錯誤文案，
  // 改成「資料核對中」狀態；查詢功能仍可用，只是暫時沒有結果（主管 T14 建議）。
  // ?draft=1 時已經把草稿卡納入計算，不算在這個狀態裡。
  state.checkingMode = state.data.cards.length === 0 && !state.draftMode;
  els.checkingBanner.hidden = !state.checkingMode;

  renderMyCards();

  // 「我的卡片」是空的時候，查詢已經自動改用全部卡別計算（見 recompute()），這裡只負責
  // 顯示／隱藏上方那一行加卡提示，不影響下面推薦清單的顯示（PRD v2.2、AC-11b）。
  // 空狀態（還沒查）不放加卡提示，查詢後才以一行小字出現在結果區（sprint 009 T07）
  els.emptyMyCards.hidden =
    !state.match || state.match.type === "empty" || !shouldPromptEmptyMyCards(state.scope, currentVisibleMyCardIds());
  els.emptyMyCardsText.textContent = emptyMyCardsText();

  renderMatchAndResults();
  renderQuickAndRecent();
  els.queryClearBtn.hidden = els.queryInput.value === "";
  // 有結果時手機上搜尋列固定在頂端（styles.css 的 .has-result .query）
  els.app.classList.toggle("has-result", !els.top.hidden);
  renderCheckedAt();
  renderRelated();
}

function recompute() {
  if (!state.data) return;

  // 「我的卡片」是空的時候，自動改用全部卡別計算，不用使用者自己手動切換範圍
  // （PRD v2.2、AC-11b）；一旦加入至少 1 張卡，就照使用者選的範圍走（預設「我的卡片」，AC-11a）。
  // 這裡只看目前看得到的卡（currentVisibleMyCardIds()），存在 storage 裡但看不到的
  // 草稿卡 id 不計入「有沒有加卡」的判斷，也不會被拿去篩推薦清單（tasks.md T17）。
  const visibleIds = currentVisibleMyCardIds();
  const useScope = effectiveScope(state.scope, visibleIds);

  const args = {
    query: state.pickedCategory ? CATEGORY_PICK_QUERY : state.query,
    // 查無商家、也推測不出類別時，一律帶保底的「一般消費」類別，直接顯示一般消費排行，
    // 不用等使用者先選類別（AC-04）；「merchant」「category-guess」兩種比對結果本來就
    // 不理會這個參數，傳了也沒有影響。
    selectedCategoryId: resolveSelectedCategoryId(state.pickedCategory?.id ?? state.selectedCategoryId),
    cards: state.data.cards,
    merchants: state.data.merchants,
    categoryKeywords: state.data.categoryKeywords,
    categories: state.data.categories,
    categoryDefaults: state.data.categoryDefaults,
    cardIds: useScope === SCOPE.MY ? visibleIds : null,
    today: localToday(),
    amount: state.amount,
    includeUnverified: state.draftMode, // ?draft=1 時納入草稿卡（tasks.md T17）
  };
  let result = recommend(args);

  // 沒填金額時，用排序同一個類別預設金額再算一次，讓每張卡都有試算行（排序不變，引擎排序本來就用這個金額）
  if (!(typeof state.amount === "number" && state.amount > 0) && result.recommendations.length) {
    state.amountUsed = sortAmountFor(result.match);
    result = recommend({ ...args, amount: state.amountUsed });
  } else {
    state.amountUsed = state.amount;
  }

  state.match = result.match;
  state.recommendations = result.recommendations;
  render();
}

/**
 * 一次查詢：商家用名稱查，類別直接查類別。建議、快捷、最近查詢三處共用，
 * 讓「點一下就出結果」只有一條路徑（T19）。
 * @param {{kind: "merchant" | "category", id?: string, name: string}} entry
 */
async function runEntry(entry) {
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

function buildScenario(entry) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "scenario-card";
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  for (const d of SCENARIO_ICONS[entry.id] || []) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    svg.appendChild(path);
  }
  const label = document.createElement("span");
  label.textContent = entry.label;
  button.append(svg, label);
  button.addEventListener("click", () => runEntry(entry));
  return button;
}

function buildChip(entry, className) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = entry.name;
  button.addEventListener("click", () => runEntry(entry));
  return button;
}

/** 未輸入時的「最近查詢」與「常用」；有查詢（或有結果）時整塊收起，把第一屏留給結果。 */
function renderQuickAndRecent() {
  const noQueryYet = !state.match || state.match.type === "empty";
  els.quickSection.hidden = !noQueryYet;
  els.app.classList.toggle("is-home", noQueryYet); // 手機首頁把頁尾推到第一屏下面（styles.css .is-home）
  els.app.classList.toggle("is-searching", !noQueryYet); // 查詢後大標與地圖連結讓位（styles.css .is-searching）
  els.controls.hidden = noQueryYet; // 範圍切換與金額欄：空狀態不放，查詢後才出現在結果上方（T07）
  if (!noQueryYet) return;

  els.scenarioList.replaceChildren(...resolveScenarios(state.data).map(buildScenario));

  const categoryIds = new Set((state.data.categories || []).map((c) => c.id));
  const recent = state.recent.filter((r) => r.kind === "merchant" || categoryIds.has(r.id));
  els.recentGroup.hidden = recent.length === 0;
  els.recentList.replaceChildren(...recent.map((r) => buildChip(r, "quick-chip quick-chip--recent")));

  els.quickList.replaceChildren(...resolveQuickPicks(state.data).map((p) => buildChip(p, "quick-chip")));
}

/** 輸入時即時建議：商家與類別一起列（類別有「類別」標籤），點選就直接查詢（AC-17）。 */
function renderSuggestions() {
  const suggestions = findSuggestions(state.query, state.data.merchants, state.data.categories, 8);
  els.merchantSuggestions.replaceChildren();
  const show = suggestions.length > 0;
  els.merchantSuggestions.hidden = !show;
  els.queryInput.setAttribute("aria-expanded", String(show));
  if (!show) return;

  for (const item of suggestions) {
    const li = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "suggestion-item";
    if (item.kind === "category") {
      const tag = document.createElement("span");
      tag.className = "suggestion-kind";
      tag.textContent = "類別";
      button.appendChild(tag);
    }
    const label = document.createElement("span");
    label.textContent = item.name;
    button.appendChild(label);
    button.addEventListener("click", () => runEntry(item));
    li.appendChild(button);
    els.merchantSuggestions.appendChild(li);
  }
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

  // 點輸入框或建議清單以外的地方，收起建議清單（不綁在 input 的 blur，避免點建議項目時
  // blur 先觸發、建議清單先被收起來，導致點擊事件沒有機會送到按鈕上）。
  document.addEventListener("click", (event) => {
    if (els.merchantSuggestions.hidden) return;
    if (els.queryInput.contains(event.target) || els.merchantSuggestions.contains(event.target)) return;
    hideSuggestions();
  });

  // 沒按 Enter、直接點空白處或按清除離開輸入框，也算一次查詢（T19 主管退件③）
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

  els.queryClearBtn.addEventListener("click", () => {
    els.queryInput.value = "";
    state.query = "";
    state.pickedCategory = null;
    state.via = null;
    state.selectedCategoryId = null;
    state.showAll = false;
    hideSuggestions();
    recompute();
    els.queryInput.focus();
  });

  els.recentClearBtn.addEventListener("click", async () => {
    state.recent = await userStore.recent.clear();
    renderQuickAndRecent();
    els.queryInput.focus(); // 清除鈕隨最近查詢消失，焦點移回輸入框，不要掉到頁面頂端
  });

  els.nearbyBtn.addEventListener("click", () => nearbyPanel.open());
  els.nearbyResultBtn.addEventListener("click", () => nearbyPanel.open());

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

  els.amountInput.addEventListener("input", (event) => {
    state.amount = parseAmount(event.target.value);
    recompute();
  });

  // 離開欄位後補上千分位（1000／1,500 不一致的問題一併解決），讓使用者看得出
  // 剛剛打的「1500」已經被正確解析（主管 2026-10-16 退件第 1 項）。
  els.amountInput.addEventListener("blur", () => {
    els.amountInput.value = state.amount === undefined ? "" : fmtAmount.format(state.amount);
  });

  for (const radio of els.scopeRadios) {
    radio.addEventListener("change", (event) => {
      if (!event.target.checked) return;
      state.scope = event.target.value;
      state.showAll = false;
      recompute();
    });
  }

  els.onlyDirect.addEventListener("change", (event) => {
    state.onlyDirect = event.target.checked;
    userStore.prefs.set("onlyDirect", state.onlyDirect);
    state.showAll = false;
    renderMatchAndResults(); // 第 1 名跟著清單重算
  });

  // 按鈕點完會被藏起來，焦點交給新的結果標題，鍵盤與螢幕閱讀器才知道清單換了（主管 T08 建議③）
  els.gatedHintBtn.addEventListener("click", () => {
    els.onlyDirect.checked = false;
    els.onlyDirect.dispatchEvent(new Event("change"));
    els.resultTitle.focus();
  });

  els.showAllBtn.addEventListener("click", () => {
    state.showAll = true;
    renderMatchAndResults();
  });

  // 加卡入口：查詢範圍已經自動改用全部卡別顯示結果了（見 recompute()），這個按鈕
  // 只負責開啟「我的卡片管理」對話框並把焦點帶到搜尋欄（AC-11b；PRD 6.1 改成對話框後，
  // 搜尋欄不再是畫面上常駐可見的元素，一定要先開對話框才能聚焦）。
  els.addCardShortcutBtn.addEventListener("click", () => {
    els.myCardsDialog.showModal();
    els.cardSearchInput.focus();
  });

  els.closeMyCardsBtn.addEventListener("click", () => {
    els.myCardsDialog.close();
  });

  els.cardSearchInput.addEventListener("input", (event) => {
    state.cardSearch = event.target.value;
    renderMyCards();
  });
}

async function loadData() {
  const baseUrl = resolveDataBaseUrl(window.location.search);
  try {
    configure({ baseUrl, includeUnverified: state.draftMode });
    const [data, images] = await Promise.all([getCatalog(), getCardImages()]);
    state.data = data;
    state.images = images;
    state.loadError = null;
  } catch (err) {
    console.error("資料載入失敗", baseUrl, err); // 細節留給開發者看，畫面不放內部路徑（product-pitfalls 第 7 條）
    state.loadError = "資料載入失敗，請重新整理。";
  }
  render(); // 先用預設狀態畫出來，使用者資料到了再補（首屏不等它）
  if (state.data) {
    // 讀出完整清單即可，不在這裡篩掉看不到的 id——篩選交給 currentVisibleMyCardIds()，
    // 否則新增或移除卡片時會把看不到的 id 一起覆寫掉，永久從 storage 消失（tasks.md T17）。
    [state.myCardIds, state.recent, state.onlyDirect] = await Promise.all([
      userStore.myCards.list(),
      userStore.recent.list(),
      userStore.prefs.get("onlyDirect").then((v) => v ?? DEFAULT_ONLY_DIRECT),
    ]);
    render();
    getSearchIndex().then((idx) => { state.hubIndex = idx; renderRelated(); }, () => {}); // 攻略索引晚到、失敗都不影響推薦
  }
  // ?q=<商家名>：帶進查詢框並走一般打字查詢的路徑
  const q = state.data && parseInitialQuery(window.location.search);
  // ?amount=：攻略頁的試算金額一起帶過來，回首頁數字才對得上
  const amount = q && parseInitialAmount(window.location.search);
  // ?scope=：攻略頁「看全部卡」要看全部卡，不是預設的我的卡
  const scope = q && parseInitialScope(window.location.search);
  if (scope) {
    state.scope = scope;
    for (const radio of els.scopeRadios) radio.checked = radio.value === scope;
  }
  if (amount) {
    els.amountInput.value = fmtAmount.format(amount);
    state.amount = amount;
  }
  if (q) {
    els.queryInput.value = q;
    els.queryInput.dispatchEvent(new Event("input"));
  }
}

function bootstrap() {
  cacheEls();
  nearbyPanel = createNearbyPanel({
    getData: () => state.data,
    generalId: GENERAL_CATEGORY_ID,
    onPick: async (entry) => {
      await runEntry(entry);
      els.resultTitle.focus(); // 面板關閉後焦點落在結果標題，螢幕閱讀器直接讀到結果
    },
    onSearchByName: () => els.queryInput.focus(), // 地圖查不到時的退路：回搜尋框
  });
  // 是否開啟草稿資料預覽模式（?draft=1），在最前面就決定好，loadData() 載入資料與
  // 之後每次 recompute() 都要用同一個值（tasks.md T17）。
  state.draftMode = isDraftMode(window.location.search);
  wireEvents();
  loadData();
}

bootstrap();
