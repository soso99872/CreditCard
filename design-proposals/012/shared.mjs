// sprint 012 T04 版面方向提案（A／B／C 三頁共用）：只負責拿真實結果與建小元件，版面各頁自己排。
// 資料與排序全部來自正式引擎（src/engine）與正式清單規則（src/ui/result-list.mjs），不寫死任何卡名、金額。
// 查詢情境固定為「蝦皮、全部卡別、NT$30,000」，是送進引擎的輸入，不是結果。
import { loadAllData, recommend } from "../../src/engine/index.mjs";
import { buildResultList } from "../../src/ui/result-list.mjs";
import { conditionKind } from "../../src/ui/condition-kind.mjs";
import { bankColor, bankColorOrder } from "../../src/ui/card-color.mjs";
import { shortBankName } from "../../src/ui/bank-name.mjs";
import { localToday } from "../../src/ui/date.mjs";

export const QUERY = "蝦皮";
export const AMOUNT = 30000;

const fmt = new Intl.NumberFormat("zh-TW");
export const money = (n) => `NT$${fmt.format(n)}`;

const GATED_TEXT = { asset: "資產門檻", plan: "切換方案", quota: "限量", spend: "消費門檻", newcard: "新戶" };

export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

/** 載入正式資料、跑一次引擎，回傳畫面要用的東西。 */
export async function loadResult() {
  const data = await loadAllData({ baseUrl: "../../data/" });
  const { match, recommendations } = recommend({
    query: QUERY,
    cards: data.cards,
    merchants: data.merchants,
    categoryKeywords: data.categoryKeywords,
    categories: data.categories,
    categoryDefaults: data.categoryDefaults,
    cardIds: null,
    today: localToday(),
    amount: AMOUNT,
  });
  const order = bankColorOrder(recommendations);
  const bankName = (id) => shortBankName(data.issuers.find((i) => i.id === id)?.name ?? id);
  return {
    match,
    list: (onlyDirect) => buildResultList(recommendations, onlyDirect),
    bankName,
    color: (rec) => bankColor(rec.bankId, order),
  };
}

/** 試算行拆兩段（窄螢幕只在中間換行）。 */
export function rewardParts(rec) {
  return {
    spend: `刷 ${money(AMOUNT)}`,
    gain: `回饋約 ${money(rec.estimatedAmount)}${rec.capped ? "（已達上限）" : ""}`,
  };
}

/** 有門檻的規則需要哪些門檻；沒有回傳空字串。 */
export function needText(rec) {
  const names = rec.conditionTags.filter((t) => GATED_TEXT[t]).map((t) => GATED_TEXT[t]);
  return names.length ? `需要：${names.join("、")}` : "";
}

/** 要注意（同正式頁 buildNotice：方案＋必須／可選條件，說明類不列）。 */
export function noticeItems(rec) {
  return [
    ...(rec.plan ? [{ kind: "required", text: `方案：${rec.plan}` }] : []),
    ...rec.conditions.map((text) => ({ kind: conditionKind(text), text })).filter((x) => x.kind !== "info"),
  ];
}

export function noticeList(rec, max = Infinity) {
  const ul = el("ul", "notice-list p-notice");
  const items = noticeItems(rec);
  for (const { kind, text } of items.slice(0, max)) {
    const li = el("li");
    const tag = el("span", "kind-tag", { optional: "可選", downgrade: "會變少" }[kind] || "必須");
    tag.dataset.kind = kind;
    li.append(tag, el("span", null, text));
    ul.appendChild(li);
  }
  if (items.length > max) ul.appendChild(el("li", "p-more", `還有 ${items.length - max} 條`));
  return ul;
}

/** 實體卡面（同正式頁 .card）。 */
export function cardFace(rec, color, bank) {
  const face = el("div", "card");
  face.style.setProperty("--c", color);
  face.setAttribute("role", "img");
  face.setAttribute("aria-label", `${bank} ${rec.cardName}`);
  const chip = el("span", "chip");
  chip.setAttribute("aria-hidden", "true");
  face.append(el("span", "card-bank", bank), chip, el("span", "card-name", rec.cardName));
  return face;
}

export function sourceLink(rec) {
  const a = el("a", "p-source", "看原文");
  a.href = rec.sourceUrl;
  a.target = "_blank";
  a.rel = "noopener";
  return a;
}

/** 查詢欄位（提案只示意長相，不接查詢）：搜尋框、金額、範圍。 */
export function searchField() {
  const label = el("label", "p-search");
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "2", "aria-hidden": "true" })) svg.setAttribute(k, v);
  for (const [tag, attrs] of [["circle", { cx: 11, cy: 11, r: 7 }], ["path", { d: "m20 20-3.5-3.5", "stroke-linecap": "round" }]]) {
    const shape = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) shape.setAttribute(k, v);
    svg.appendChild(shape);
  }
  label.appendChild(svg);
  const input = el("input");
  input.type = "search";
  input.value = QUERY;
  input.setAttribute("aria-label", "在哪裡消費");
  label.appendChild(input);
  return label;
}

export function amountField() {
  const label = el("label", "p-amount");
  const input = el("input", "num");
  input.inputMode = "numeric";
  input.value = fmt.format(AMOUNT);
  input.setAttribute("aria-label", "金額");
  label.append(el("span", null, "NT$"), input);
  return label;
}

export function scopeField() {
  const fs = el("fieldset", "segmented p-scope");
  fs.appendChild(el("legend", null, "查詢範圍"));
  for (const [value, text] of [["my", "我的卡片"], ["all", "全部卡別"]]) {
    const input = el("input");
    input.type = "radio";
    input.name = "scope";
    input.id = `scope-${value}`;
    input.checked = value === "all";
    const label = el("label", null, text);
    label.htmlFor = input.id;
    fs.append(input, label);
  }
  return fs;
}

/** 「只看無腦刷」開關（同正式頁 .switch）。 */
export function buildSwitch(checked, onChange) {
  const label = el("label", "switch");
  const input = el("input");
  input.type = "checkbox";
  input.setAttribute("role", "switch");
  input.checked = checked;
  input.addEventListener("change", () => onChange(input.checked));
  const track = el("span", "switch-track");
  track.setAttribute("aria-hidden", "true");
  label.append(input, track, el("span", null, "只看無腦刷"));
  return label;
}

/** 開頁：載入→畫；開關切換時用同一份引擎結果重排再畫。 */
export async function boot(render) {
  const root = document.getElementById("root");
  try {
    const result = await loadResult();
    let onlyDirect = true;
    const draw = (refocus) => {
      root.replaceChildren(render(result, onlyDirect, (v) => ((onlyDirect = v), draw(true))));
      // 整頁重畫後把焦點放回開關，鍵盤使用者不會掉回頁首
      if (refocus) root.querySelector('[role="switch"]')?.focus({ preventScroll: true });
    };
    draw(false);
  } catch (err) {
    console.error(err);
    root.replaceChildren(el("p", "banner banner-error", "資料載入失敗，請重新整理。"));
  }
}
