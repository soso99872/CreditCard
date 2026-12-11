// 「我的卡」頁（sprint 014 T03；016 T02 改卡片牆）：我有哪些卡＝卡片牆，點卡開面板（手機抽屜、電腦彈窗）看回饋重點與這張卡的點數怎麼用。
// 上半是純函式（把 T02 的規則卡轉成畫面用的列，可單元測試），下半是 DOM 接線（只在瀏覽器跑）。
// 卡片讀寫一律走 src/data/user-store.mjs（cardpick:my-cards），不新增 localStorage 鍵；機票小算式只在畫面算、不存。
import { normalize } from "../engine/index.mjs";
import { configure, getCatalog, getPointRules, getCardImages, getCardBasics } from "../data/source.mjs";
import { userStore } from "../data/user-store.mjs";
import { localToday } from "../ui/date.mjs";
import { shortBankName } from "../ui/bank-name.mjs";
import { cardFace, cardHighlight, cardFaceEl } from "../ui/card-face.mjs";
import { bankColor, bankColorOrder } from "../ui/card-color.mjs";
import { isDraftMode } from "../ui/query-params.mjs";
import { pointRuleCards, costPerMile, mileWorth } from "./point-rules.mjs";
import { playIntro, playDraw, playSwap } from "./motion.mjs";
import { openCardSheet, closeCardSheet, cardSheetOpen, storeRows } from "../ui/card-sheet.mjs";
import { resolveHomeStores } from "../ui/quick-picks.mjs";
import { choiceOptions, facePatch, NETWORK_NAMES } from "../ui/card-choice.mjs";
import { loadCardChoices, saveCardChoice } from "../data/storage.mjs";
import { showToast } from "../ui/toast.mjs";

// 推測與否（inferred）只留在資料，畫面不標（老闆 2026-12-04：內部資訊，使用者不需要知道）
export const NO_SOURCE_TEXT = "以各銀行公告為準";

const fmtInt = new Intl.NumberFormat("zh-TW");
const fmtMoney = (n) => String(Number(n.toFixed(2))); // 0.38、1、0.79：最多兩位小數

/** 哩程方案已經過期（to 早於今天）就不顯示；還沒開始的（from 在未來）照樣顯示並標期間。 */
export function programExpired(program, today) {
  return Boolean(program.to) && program.to < today;
}

function period(p) {
  return p.from && p.to ? `${p.from}～${p.to}` : p.from ? `${p.from} 起` : p.to ? `到 ${p.to}` : "";
}

/**
 * T02 的一張規則卡 → 畫面用的資料。列：{ label, value, inferred, sourceUrl, note }。
 * @param {ReturnType<typeof pointRuleCards>[number]} entry
 * @param {string} today YYYY-MM-DD
 */
export function ruleCardView(entry, today) {
  const cards = entry.cardNames;
  if (entry.status !== "known") return { kind: "pending", title: entry.unit, cards, text: entry.text, rows: [], calc: null, source: null };
  const r = entry.rule;
  const rows = [];
  // 資料裡的 note 是組內研究筆記，不給使用者看；只有換哩程方案的期間說明（下面 note 參數）會顯示
  const row = (label, o, note = "") => rows.push({ label, value: o.text, inferred: o.evidence === "inferred", sourceUrl: o.sourceUrl || null, note });
  if (r.pointValue) row("1 點值", r.pointValue);
  for (const u of r.uses || []) row("能怎麼用", u);
  const programs = (r.miles?.programs || [])
    .filter((p) => !programExpired(p, today))
    .map((p) => {
      const derived = p.costPerMile == null;
      return { ...p, cost: derived ? costPerMile(r.pointValue?.twd ?? 1, p.points, p.miles) : p.costPerMile, derived };
    });
  for (const p of programs) {
    const text = `${fmtInt.format(p.points)} 點換 ${fmtInt.format(p.miles)} 哩・每哩成本 ${fmtMoney(p.cost)} 元${p.derived ? "（依 1 點 1 元換算）" : ""}`;
    row(`換哩程：${p.airline}`, { text, evidence: p.evidence, sourceUrl: p.sourceUrl }, [period(p), p.note].filter(Boolean).join("・"));
  }
  if ((r.miles?.programs || []).length > 0 && programs.length === 0) row("換哩程", { text: "目前沒有進行中的換哩程方案" });
  for (const it of r.miles?.items || []) row("換哩程", it);
  for (const it of r.expiry?.items || []) row("到期", it);
  return {
    kind: "known",
    title: r.name,
    cards,
    rows,
    calc: programs.length ? { programs: programs.map((p) => ({ label: `${p.airline}（每哩成本 ${fmtMoney(p.cost)} 元）`, cost: p.cost })) } : null,
    source: { url: r.sourceUrl || null, label: r.sourceLabel ? `官方來源（${r.sourceLabel}）` : "官方來源", checkedAt: r.checkedAt || "", noSourceText: r.sourceUrl ? "" : NO_SOURCE_TEXT },
  };
}

/** 機票小算式的結果文字；輸入不合理回 ""。純畫面文字，不存。 */
export function mileWorthText(savedTwd, miles, perMileCost) {
  const w = mileWorth(savedTwd, miles, perMileCost);
  if (!w) return "";
  const head = `每哩價值約 ${fmtMoney(w.perMile)} 元，每哩成本 ${fmtMoney(perMileCost)} 元：`;
  return head + (w.worthIt ? "換哩程比即時折抵划算。" : "沒有比即時折抵划算。");
}

/** 欄位文字轉數字：容許千分位逗號與全形數字；不是正數回 NaN。 */
export function parseAmount(text) {
  const s = String(text || "").replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/[,，\s]/g, "");
  const n = /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
  return n > 0 ? n : NaN;
}

// ---------- 以下是 DOM 接線 ----------

const state = { data: null, rules: null, images: null, openId: null, expandedId: null, focusId: null, calcN: 0, ids: [], storageBlocked: false, search: "", today: localToday(), choices: {}, pick: null, basics: { cards: [] }, stores: [] };
const $ = (id) => document.getElementById(id);

function make(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  return el;
}

const bankName = (bankId) => state.data.issuers.find((i) => i.id === bankId)?.name ?? bankId;
const cardLabel = (card) => `${shortBankName(bankName(card.bankId))}　${card.name}`;
// 畫面只認資料裡看得到的卡；storage 裡看不到的 id（草稿卡）原樣保留，不被覆寫掉
const visibleIds = () => state.ids.filter((id) => state.data.cards.some((c) => c.id === id));

async function setIds(next) {
  state.ids = next;
  render(); // 先畫（呼叫端接著要移焦點），存不進去再補提示
  if (!(await userStore.myCards.set(next)) && !state.storageBlocked) {
    state.storageBlocked = true;
    render();
  }
}
const addCard = (id) => setIds(state.ids.includes(id) ? state.ids : [...state.ids, id]);
// 移除不跳確認：底部「已移除 X　復原」，幾秒內點復原就插回原位置（卡面、卡組織選擇沒刪，跟著回來）
function removeCard(id) {
  const at = state.ids.indexOf(id);
  if (at < 0) return;
  setIds(state.ids.filter((x) => x !== id));
  showToast(`已移除 ${cardOf(id)?.name ?? "這張卡"}`, {
    action: "復原",
    onAction: () => {
      if (!state.ids.includes(id)) setIds([...state.ids.slice(0, at), id, ...state.ids.slice(at)]);
      $("my-cards-list").querySelector(`[data-card-id="${CSS.escape(id)}"]`)?.focus();
    },
  });
}

// 對話框按「加入」：關對話框，新卡從畫面中央翻面飛進牆（動畫在 motion.mjs；減少動態效果時直接出現）
function addFromDialog(id) {
  const opts = choiceOptions(cardOf(id), state.images);
  if (opts.faces || opts.networks) return openChoice(id, "add");
  finishAdd(id);
}
function finishAdd(id) {
  const list = $("my-cards-list");
  addCard(id); // 同步畫好牆（存檔在背景做）
  $("add-card-dialog").close();
  showToast(`已加入 ${cardOf(id)?.name ?? "這張卡"}`);
  const li = list.querySelector(`[data-card-id="${CSS.escape(id)}"]`)?.parentElement;
  if (!li) return; // 草稿卡之類畫面看不到的 id
  playDraw({ li, faceEl: cardFaceEl(faceOf(cardOf(id), colorOrder()), { size: "lg" }) });
}

const cardOf = (id) => state.data.cards.find((c) => c.id === id);
// 銀行色依「我的卡」清單裡銀行出現的順序分配（同一家同色）
const colorOrder = () => bankColorOrder(visibleIds().map((id) => ({ bankId: cardOf(id).bankId })));
const faceOf = (card, order) => cardFace(card, { bankName: bankName(card.bankId), images: state.images, color: bankColor(card.bankId, order), faceId: state.choices[card.id]?.face });
const highlightOf = (card) => cardHighlight(card, { today: state.today, categories: state.data.categories });

function renderCards() {
  const ids = visibleIds();
  $("toolbar-my-cards-count").textContent = String(ids.length);
  $("toolbar-my-cards-count").hidden = ids.length === 0;
  $("my-cards-empty").hidden = ids.length > 0;
  $("my-cards-has").hidden = ids.length === 0;
  $("my-cards-sub").textContent = ids.length ? `${ids.length} 張・點一張，看它在哪裡最好用` : "加入你手上的卡，之後找卡就能只看自己的卡";
  const order = colorOrder();
  const list = $("my-cards-list");
  list.replaceChildren();
  for (const id of ids) {
    const card = cardOf(id);
    const li = make("li");
    const btn = make("button", "wall-card");
    btn.type = "button";
    btn.dataset.cardId = id; // 動畫（T03）與焦點都靠這個找回同一張卡
    btn.setAttribute("aria-haspopup", "dialog");
    // 錢包疊卡：畫面只露卡面，卡名與重點留給讀屏（樣式在 mycards.css .wall-text）
    const text = make("span", "wall-text");
    text.append(make("span", "wall-name", card.name), make("span", "wall-hl num", highlightOf(card)));
    btn.append(cardFaceEl(faceOf(card, order), { size: "lg" }), text);
    btn.addEventListener("click", () => onWallClick(id));
    li.append(btn);
    list.append(li);
  }
  expandCard(ids.includes(state.expandedId) ? state.expandedId : null); // 重畫（移除、加卡）後留住展開的那張
}

// 疊卡就地展開：一次只開一張（li.is-open，下一張讓位，樣式在 mycards.css）。
// 滑鼠滑過、Tab 到就展開，點了開面板；手指點第一下只展開，再點同一張才開面板。
let lastPointer = "";
function expandCard(id) {
  state.expandedId = id;
  for (const li of $("my-cards-list").children) li.classList.toggle("is-open", li.firstChild.dataset.cardId === id);
}
async function onWallClick(id) {
  const pointer = lastPointer;
  lastPointer = "";
  if (pointer !== "mouse" && pointer !== "" && state.expandedId !== id) return expandCard(id);
  await loadStores(); // 每次開都重讀常用的店，名單才是最新的
  openPanel(id);
}

async function loadStores() {
  state.stores = resolveHomeStores(state.data, await userStore.prefs.get("homeStores").catch(() => null)); // 看卡彈窗第三頁「常用的店」
}
function bindWall() {
  const list = $("my-cards-list");
  const btnOf = (e) => e.target.closest?.(".wall-card");
  list.addEventListener("pointerdown", (e) => (lastPointer = e.pointerType));
  list.addEventListener("pointerover", (e) => e.pointerType === "mouse" && btnOf(e) && expandCard(btnOf(e).dataset.cardId));
  list.addEventListener("pointerleave", (e) => e.pointerType === "mouse" && !list.querySelector(":focus-visible") && expandCard(null));
  list.addEventListener("focusin", (e) => btnOf(e)?.matches(":focus-visible") && expandCard(btnOf(e).dataset.cardId));
  list.addEventListener("focusout", (e) => !list.contains(e.relatedTarget) && !cardSheetOpen() && expandCard(null));
}

// ---------- 看卡彈窗（全站共用，src/ui/card-sheet.mjs；電腦置中、手機底部抽屜，樣式在 card-sheet.css） ----------
function sheetView(id) {
  const ids = visibleIds();
  const card = cardOf(id);
  const net = state.choices[id]?.network;
  const opts = choiceOptions(card, state.images);
  // 點數用法還沒整理的不畫（內部狀態不給使用者看；資料與 ruleCardView 照舊）
  const entries = pointRuleCards(state.data.cards, [id], state.rules).filter((e) => e.status === "known");
  return {
    card,
    today: state.today,
    categoryNames: Object.fromEntries(state.data.categories.map((c) => [c.id, c.name])),
    basics: state.basics.cards?.find((b) => b.cardId === id),
    faceEl: cardFaceEl(faceOf(card, colorOrder()), { size: "sm" }),
    bankLine: bankName(card.bankId) + (net ? `・${NETWORK_NAMES[net] ?? net}` : ""),
    stores: storeRows(state.data, state.stores, id, state.today),
    merchants: state.data.merchants,
    homeNames: state.stores.map((s) => s.name),
    extra: entries.map((e) => ruleCardEl(e, ++state.calcN)),
    owned: {
      index: ids.indexOf(id),
      total: ids.length,
      onStep: stepPanel,
      faces: Boolean(opts.faces),
      networks: Boolean(opts.networks),
      onFace: () => openChoice(id, "face"),
      onNetwork: () => openChoice(id, "network"),
      onRemove: removeFromPanel,
    },
    onClose: onPanelClose,
  };
}

function openPanel(id, keepTab) {
  state.openId = id;
  return openCardSheet(sheetView(id), keepTab);
}

// 換上一張／下一張：留在原頁籤；焦點留在同方向的鈕，走到頭停用了就換另一顆
function stepPanel(d) {
  const ids = visibleIds();
  const to = ids[ids.indexOf(state.openId) + d];
  if (!to) return;
  const dlg = openPanel(to, true);
  playSwap([".cs-face", ".cs-title", ".cs-panels"].map((q) => dlg.querySelector(q)), d);
  const [prev, next] = dlg.querySelectorAll(".cs-step");
  const b = d < 0 ? prev : next;
  (b.disabled ? (d < 0 ? next : prev) : b).focus();
}

// 移除目前這張：關面板，焦點落在原位置的下一張（最後一張就前一張），沒卡了回「加卡」
function removeFromPanel() {
  const ids = visibleIds();
  const at = ids.indexOf(state.openId);
  state.focusId = ids[at + 1] ?? ids[at - 1] ?? null;
  const id = state.openId;
  closeCardSheet(); // 先關面板，「已移除」提示才不會掛在關掉的面板裡
  removeCard(id);
}

// 關面板（按鈕、Esc、背景、移除都算）：焦點回那張卡；移除後那張不在了，改落在相鄰卡，沒卡回「加卡」
function onPanelClose() {
  const id = state.focusId ?? state.openId;
  state.focusId = state.openId = null;
  const btn = id && $("my-cards-list").querySelector(`[data-card-id="${CSS.escape(id)}"]`);
  (btn || (visibleIds().length ? $("add-card-btn") : $("add-card-btn-empty"))).focus();
}

function rowEl(row) {
  const li = make("li", "pr-row");
  li.append(make("span", "pr-label", row.label));
  const val = make("span", "pr-value num");
  val.append(row.value);
  li.append(val);
  // 來源網址與查核日留在資料（ruleCardView），不上畫面（018：內部資訊）
  if (row.note) li.append(make("span", "pr-note", row.note));
  return li;
}


function calcEl(calc, n) {
  const box = make("div", "pr-calc");
  box.append(make("h4", null, "填機票價值自己算"));
  box.append(make("p", "pr-help", "機票省下的錢（先自己扣掉稅金與燃油附加費）除以要用的哩數，比每哩成本高，換哩程才比即時折抵划算。只在這個畫面算，不會存。"));
  const field = (id, label, input) => {
    const f = make("div", "field");
    const l = make("label", null, label);
    l.htmlFor = id;
    input.id = id;
    f.append(l, input);
    return f;
  };
  const numInput = (placeholder) => {
    const el = make("input");
    el.type = "text";
    el.inputMode = "numeric";
    el.autocomplete = "off";
    el.placeholder = placeholder;
    return el;
  };
  const sel = make("select");
  calc.programs.forEach((p, i) => {
    const o = make("option", null, p.label);
    o.value = String(i);
    sel.append(o);
  });
  const saved = numInput("例：12000");
  const miles = numInput("例：30000");
  const out = make("p", "pr-result");
  out.setAttribute("aria-live", "polite");
  const update = () => {
    const text = mileWorthText(parseAmount(saved.value), parseAmount(miles.value), calc.programs[Number(sel.value)].cost);
    out.textContent = !saved.value && !miles.value ? "" : text || "請填大於 0 的數字。";
  };
  for (const el of [sel, saved, miles]) el.addEventListener("input", update);
  const grid = make("div", "pr-calc-grid");
  grid.append(field(`calc-prog-${n}`, "換哪一家", sel), field(`calc-saved-${n}`, "機票省下的錢（元）", saved), field(`calc-miles-${n}`, "要用的哩數", miles));
  box.append(grid, out);
  return box;
}

function ruleCardEl(entry, n) {
  const v = ruleCardView(entry, state.today);
  const art = make("article", "pr-card");
  art.append(make("h3", null, v.title));
  if (v.kind === "pending") {
    art.append(make("p", "pr-pending", v.text));
    return art;
  }
  const ul = make("ul", "pr-rows");
  for (const row of v.rows) ul.append(rowEl(row));
  art.append(ul);
  if (v.calc) art.append(calcEl(v.calc, n));
  return art;
}

// ---------- 選卡面／卡組織（方向 B：大圖挑卡面；卡面綁卡組織就只問一次） ----------
// mode：add＝加卡時（選完才加進牆）、face／network＝面板裡換
function openChoice(id, mode) {
  const opts = choiceOptions(cardOf(id), state.images);
  const steps = mode === "add" ? ["faces", "networks"].filter((k) => opts[k]) : [mode === "face" ? "faces" : "networks"];
  state.pick = { id, mode, steps, at: 0, patch: {} };
  renderChoice();
  const dlg = $("choice-dialog");
  if (!dlg.open) dlg.showModal();
  dlg.querySelector(".choice-option")?.focus();
}

function renderChoice() {
  const { id, mode, steps, at } = state.pick;
  const card = cardOf(id);
  const opts = choiceOptions(card, state.images);
  const step = steps[at];
  const cur = { ...state.choices[id], ...state.pick.patch };
  const list = $("choice-options");
  list.replaceChildren();
  list.classList.toggle("choice-grid--net", step === "networks");
  if (step === "faces") {
    const bound = opts.faces.every((f) => f.network);
    $("choice-title").textContent = `你的 ${card.name}是哪一張？`;
    $("choice-sub").textContent = `${shortBankName(bankName(card.bankId))} ${card.name}有 ${opts.faces.length} 種卡面。選你手上那張，各頁就顯示它${bound ? "，有限卡組織的回饋也照它算" : ""}。`;
    for (const face of opts.faces) {
      const btn = choiceBtn(cur.face === face.id, () => pickNext(facePatch(face)));
      btn.append(cardFaceEl(cardFace(card, { bankName: bankName(card.bankId), images: state.images, faceId: face.id }), { size: "lg" }), make("span", "choice-name", face.name));
      list.append(btn);
    }
  } else {
    $("choice-title").textContent = `你的 ${card.name}是哪個卡組織？`;
    $("choice-sub").textContent = "看卡片右下角的標誌。有些活動只限某個卡組織，選了回饋就照它算。";
    for (const n of opts.networks) {
      const btn = choiceBtn(cur.network === n, () => pickNext({ network: n }));
      btn.append(make("span", "choice-name", NETWORK_NAMES[n] ?? n));
      list.append(btn);
    }
  }
  $("choice-skip").textContent = mode === "add" ? (step === "faces" ? "不確定，先用預設卡面" : "不確定，先不選") : step === "faces" ? "改回預設卡面" : "不確定，不分卡組織";
  $("choice-note").hidden = mode !== "add";
  $("choice-note").textContent = `之後在卡片裡按「${step === "faces" ? "換卡面" : "換卡組織"}」可以改`;
}

function choiceBtn(selected, onPick) {
  const btn = make("button", "choice-option");
  btn.type = "button";
  btn.setAttribute("aria-pressed", String(selected));
  btn.addEventListener("click", onPick);
  return btn;
}

function pickNext(patch) {
  Object.assign(state.pick.patch, patch);
  if (++state.pick.at < state.pick.steps.length) {
    renderChoice();
    $("choice-options").querySelector(".choice-option")?.focus();
  } else endChoice(true);
}

// 跳過：加卡時照樣加（不存這一步）；面板裡換時清掉這一項（卡面綁卡組織的連卡組織一起清）
function skipChoice() {
  const { id, mode } = state.pick;
  if (mode === "face") state.pick.patch = choiceOptions(cardOf(id), state.images).faces.some((f) => f.network) ? { face: null, network: null } : { face: null };
  if (mode === "network") state.pick.patch = { network: null };
  if (mode === "add" && ++state.pick.at < state.pick.steps.length) return renderChoice();
  endChoice(true);
}

function endChoice(apply) {
  const { id, mode, patch } = state.pick;
  state.pick = null;
  $("choice-dialog").close();
  if (!apply) return;
  if (Object.keys(patch).length) state.choices = saveCardChoice(globalThis.localStorage, state.choices, id, patch);
  if (mode === "add") return finishAdd(id);
  render();
  openPanel(id, true);
}

function renderSearch() {
  const list = $("card-search-results");
  list.replaceChildren();
  const term = normalize(state.search.trim());
  $("card-search-start").hidden = Boolean(term);
  if (!term) return;
  const matches = state.data.cards.filter((c) => normalize(c.name).includes(term) || normalize(bankName(c.bankId)).includes(term)).slice(0, 20);
  if (matches.length === 0) {
    // 查無（gemini-12-10/16）：拿計算機的貓＋換個說法；產品沒有回報新卡的功能，不放回報鈕
    const li = make("li", "search-none");
    const cat = make("img", "search-none-cat");
    Object.assign(cat, { src: "/illustrations/cat-calculator.webp", width: 96, height: 96, alt: "" });
    li.append(cat, make("strong", "search-none-title", "找不到這張卡嗎？"), make("span", "search-none-text", `搜尋「${state.search.trim()}」查無結果。試試銀行簡稱或卡名的一段，例如「國泰」「CUBE」。`));
    list.append(li);
    return;
  }
  for (const card of matches) {
    const has = state.ids.includes(card.id);
    const li = make("li", "card-search-item");
    li.append(cardFaceEl(faceOf(card, colorOrder()), { size: "sm" }), make("span", "card-search-name", cardLabel(card)));
    const btn = make("button", "btn-small", has ? "移除" : "加入");
    btn.type = "button";
    btn.setAttribute("aria-label", `${has ? "移除" : "加入"} ${card.name}`);
    btn.addEventListener("click", () => (has ? removeCard(card.id) : addFromDialog(card.id)));
    li.append(btn);
    list.append(li);
  }
}

// 空搜尋時的「常見銀行」：資料裡卡最多的 6 家，點了直接帶進搜尋框（gemini-12-10/16 的熱門銀行；沒有熱門資料，改用卡數排）
function renderBankChips() {
  const count = new Map();
  for (const c of state.data.cards) count.set(c.bankId, (count.get(c.bankId) ?? 0) + 1);
  const top = [...count].sort((a, b) => b[1] - a[1]).slice(0, 6);
  $("bank-chips").replaceChildren(...top.map(([id]) => {
    const name = shortBankName(bankName(id));
    const btn = make("button", "bank-chip", name);
    btn.type = "button";
    btn.addEventListener("click", () => {
      const input = $("card-search-input");
      input.value = state.search = name;
      renderSearch();
      input.focus();
    });
    return btn;
  }));
}

function render() {
  renderCards();
  renderSearch();
  $("storage-warn").hidden = !state.storageBlocked;
}

async function main() {
  try {
    configure({ baseUrl: "/data/", includeUnverified: isDraftMode(window.location.search) });
    [state.data, state.rules, state.images, state.basics] = await Promise.all([getCatalog(), getPointRules(), getCardImages(), getCardBasics()]);
  } catch (err) {
    console.error("資料載入失敗", err); // 細節留給開發者看，畫面不放內部路徑
    $("loading-hint").hidden = true;
    $("load-error").textContent = "資料載入失敗，請重新整理。";
    $("load-error").hidden = false;
    return;
  }
  state.storageBlocked = !(await userStore.available());
  state.ids = await userStore.myCards.list();
  await loadStores();
  try { state.choices = loadCardChoices(globalThis.localStorage); } catch { state.choices = {}; } // 存取被擋時當沒選
  $("loading-hint").hidden = true;
  $("page-body").hidden = false;

  const dlg = $("add-card-dialog");
  const openAdd = () => {
    dlg.showModal();
    $("card-search-input").focus();
  };
  $("add-card-btn").addEventListener("click", openAdd);
  $("add-card-btn-empty").addEventListener("click", openAdd);
  $("close-add-card-btn").addEventListener("click", () => dlg.close());
  // 關對話框（按鈕、Esc 都算）：焦點回「加卡」鈕；沒卡時畫面上看得到的是空狀態那顆
  dlg.addEventListener("close", () => (visibleIds().length ? $("add-card-btn") : $("add-card-btn-empty")).focus({ preventScroll: true }));

  $("choice-skip").addEventListener("click", skipChoice);
  $("close-choice-btn").addEventListener("click", () => endChoice(false));
  $("choice-dialog").addEventListener("cancel", (e) => (e.preventDefault(), endChoice(false)));
  $("card-search-input").addEventListener("input", (e) => {
    state.search = e.target.value;
    renderSearch();
  });
  bindWall();
  renderBankChips();
  render();
  playIntro([...$("my-cards-list").children]); // 同分頁第一次進頁、有卡才播
}

if (typeof document !== "undefined") main();
