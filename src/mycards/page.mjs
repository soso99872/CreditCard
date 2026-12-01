// 「我的卡」頁（sprint 014 T03）：C1 我有哪些卡、C2 點數怎麼用（不用輸入任何數字就看得到）。
// 上半是純函式（把 T02 的規則卡轉成畫面用的列，可單元測試），下半是 DOM 接線（只在瀏覽器跑）。
// 卡片讀寫一律走 src/ui/storage.mjs（cardpick:my-cards），不新增 localStorage 鍵；機票小算式只在畫面算、不存。
import { loadAllData, normalize } from "../engine/index.mjs";
import { getSafeLocalStorage, loadMyCardIds, saveMyCardIds } from "../ui/storage.mjs";
import { localToday } from "../ui/date.mjs";
import { latestCheckedAt, checkedAtBadge } from "../ui/footer.mjs";
import { shortBankName } from "../ui/bank-name.mjs";
import { isDraftMode } from "../ui/query-params.mjs";
import { pointRuleCards, costPerMile, mileWorth } from "./point-rules.mjs";

export const INFERRED_TEXT = "未經官方確認";
export const NO_SOURCE_TEXT = "各銀行規定不同，未經官方確認";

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
    source: { url: r.sourceUrl || null, checkedAt: r.checkedAt || "", noSourceText: r.sourceUrl ? "" : NO_SOURCE_TEXT },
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

const state = { data: null, rules: null, ids: [], storage: null, storageBlocked: false, search: "", today: localToday() };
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

function setIds(next) {
  state.ids = next;
  if (!saveMyCardIds(state.storage, next)) state.storageBlocked = true;
  render();
}
const addCard = (id) => setIds(state.ids.includes(id) ? state.ids : [...state.ids, id]);
const removeCard = (id) => setIds(state.ids.filter((x) => x !== id));

// 從清單移除一張：焦點移到原位置的下一張卡的「移除」鈕（最後一張就到前一張），沒卡了回「加卡」鈕
function removeFromList(id) {
  const at = visibleIds().indexOf(id);
  removeCard(id);
  const btns = $("my-cards-list").querySelectorAll("button");
  (btns[Math.min(at, btns.length - 1)] || $("add-card-btn-empty")).focus();
}

function renderCards() {
  const ids = visibleIds();
  $("toolbar-my-cards-count").textContent = String(ids.length);
  $("toolbar-my-cards-count").hidden = ids.length === 0;
  $("my-cards-empty").hidden = ids.length > 0;
  $("my-cards-has").hidden = ids.length === 0;
  const list = $("my-cards-list");
  list.replaceChildren();
  for (const id of ids) {
    const card = state.data.cards.find((c) => c.id === id);
    const li = make("li", "chip-item");
    li.append(make("span", null, cardLabel(card)));
    const btn = make("button", "btn-small", "移除");
    btn.type = "button";
    btn.setAttribute("aria-label", `移除 ${card.name}`);
    btn.addEventListener("click", () => removeFromList(id));
    li.append(btn);
    list.append(li);
  }
}

function rowEl(row) {
  const li = make("li", "pr-row");
  li.append(make("span", "pr-label", row.label));
  const val = make("span", "pr-value num");
  val.append(row.value);
  if (row.inferred) val.append(" ", make("span", "pr-tag", INFERRED_TEXT));
  li.append(val);
  if (row.note || row.sourceUrl) {
    const note = make("span", "pr-note", row.note);
    if (row.sourceUrl) {
      if (row.note) note.append("・");
      note.append(linkEl("來源", row.sourceUrl));
    }
    li.append(note);
  }
  return li;
}

function linkEl(text, url) {
  const a = make("a", "pr-link", text);
  a.href = url;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  return a;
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
  art.append(make("h3", null, v.title), make("p", "pr-for", `用到的卡：${v.cards.join("、")}`));
  if (v.kind === "pending") {
    art.append(make("p", "pr-pending", v.text));
    return art;
  }
  const ul = make("ul", "pr-rows");
  for (const row of v.rows) ul.append(rowEl(row));
  art.append(ul);
  if (v.calc) art.append(calcEl(v.calc, n));
  const src = make("p", "pr-src");
  src.append(v.source.url ? linkEl("官方來源", v.source.url) : v.source.noSourceText);
  if (v.source.checkedAt) src.append(`・查核 ${v.source.checkedAt}`);
  art.append(src);
  return art;
}

function renderRules() {
  const ids = visibleIds();
  const entries = pointRuleCards(state.data.cards, ids, state.rules);
  $("point-rules-section").hidden = ids.length === 0;
  const box = $("point-rules");
  // 機票小算式填到一半時，加／移除別張卡不要把欄位清掉：規則卡清單沒變就不重畫
  const key = JSON.stringify(entries.map((e) => [e.unit, e.cardIds]));
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  box.replaceChildren(...entries.map(ruleCardEl));
}

function renderSearch() {
  const list = $("card-search-results");
  list.replaceChildren();
  const term = normalize(state.search.trim());
  if (!term) return;
  const matches = state.data.cards.filter((c) => normalize(c.name).includes(term) || normalize(bankName(c.bankId)).includes(term)).slice(0, 20);
  if (matches.length === 0) {
    list.append(make("li", "empty-hint", "找不到符合的銀行或卡名。"));
    return;
  }
  for (const card of matches) {
    const has = state.ids.includes(card.id);
    const li = make("li", "card-search-item");
    li.append(make("span", null, cardLabel(card)));
    const btn = make("button", "btn-small", has ? "移除" : "加入");
    btn.type = "button";
    btn.setAttribute("aria-label", `${has ? "移除" : "加入"} ${card.name}`);
    btn.addEventListener("click", () => (has ? removeCard(card.id) : addCard(card.id)));
    li.append(btn);
    list.append(li);
  }
}

function render() {
  renderCards();
  renderRules();
  renderSearch();
  $("storage-warn").hidden = !state.storageBlocked;
}

async function main() {
  try {
    const fetchJson = async (url) => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      return res.json();
    };
    [state.data, state.rules] = await Promise.all([
      loadAllData({ baseUrl: "/data/", includeUnverified: isDraftMode(window.location.search) }),
      fetchJson("/data/point-rules.json"),
    ]);
  } catch (err) {
    console.error("資料載入失敗", err); // 細節留給開發者看，畫面不放內部路徑
    $("loading-hint").hidden = true;
    $("load-error").textContent = "資料載入失敗，請重新整理。";
    $("load-error").hidden = false;
    return;
  }
  state.storage = getSafeLocalStorage();
  state.storageBlocked = !state.storage;
  state.ids = loadMyCardIds(state.storage);
  $("loading-hint").hidden = true;
  $("page-body").hidden = false;
  const badge = checkedAtBadge(latestCheckedAt(state.data.cards), state.today);
  $("checked-at").hidden = !badge;
  $("checked-at").textContent = badge ? badge.text : "";
  $("checked-at").dataset.level = badge ? badge.level : "";

  const dlg = $("add-card-dialog");
  const openAdd = () => {
    dlg.showModal();
    $("card-search-input").focus();
  };
  $("add-card-btn").addEventListener("click", openAdd);
  $("add-card-btn-empty").addEventListener("click", openAdd);
  $("close-add-card-btn").addEventListener("click", () => dlg.close());
  // 關對話框（按鈕、Esc 都算）：焦點回「加卡」鈕；沒卡時畫面上看得到的是空狀態那顆
  dlg.addEventListener("close", () => (visibleIds().length ? $("add-card-btn") : $("add-card-btn-empty")).focus());
  $("card-search-input").addEventListener("input", (e) => {
    state.search = e.target.value;
    renderSearch();
  });
  render();
}

if (typeof document !== "undefined") main();
