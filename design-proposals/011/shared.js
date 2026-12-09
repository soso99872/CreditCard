// sprint 011 T01 方向圖共用：資料來自 data.js（gen-data.mjs 跑正式 recommend() 產生），這裡只建小元件，版面各頁自己排。
import { GUIDE } from "./data.js";

export { GUIDE };

export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

/** 「活動到 12/31」；跨年寫「活動到 2027/7/31」；沒有結束日回傳空字串（不寫）。 */
export function untilText(validTo) {
  if (!validTo) return "";
  const [y, m, d] = validTo.split("-").map(Number);
  const thisYear = Number(GUIDE.today.slice(0, 4));
  return `活動到 ${y === thisYear ? "" : `${y}/`}${m}/${d}`;
}

/** 回饋率＋單位：「4.88% 現金積點」 */
export const rateLine = (r) => `${r.rateText}${r.unit ? ` ${r.unit}` : ""}`;

export const dot = (r) => {
  const s = el("span", "card-dot");
  s.style.background = r.color;
  s.setAttribute("aria-hidden", "true");
  return s;
};

/** 頁首：品牌＋資料更新日（超過 30 天提醒色，PRD 第 6 節） */
export function siteHead() {
  const head = el("header", "site-head");
  const brand = el("a", "brand-name", "刷哪張");
  brand.href = "../../index.html";
  const days = Math.round((Date.parse(GUIDE.today) - Date.parse(GUIDE.updated)) / 86400000);
  const up = el("span", "updated num", `資料更新：${GUIDE.updated}${days > 30 ? "・資料可能已過時" : ""}`);
  if (days > 30) up.dataset.level = "old";
  head.append(brand, up);
  return head;
}

/** 一句結論：無腦刷第 1 名卡名＋回饋率 */
export function leadText() {
  const top = GUIDE.direct[0];
  const p = el("p", "lead");
  p.append("不用切換方案、不用門檻，", el("b", null, top.cardName), ` ${rateLine(top)} 最划算。`);
  return p;
}

export function noticeList(notes) {
  const ul = el("ul", "notice-list");
  for (const n of notes) {
    const li = document.createElement("li");
    const tag = el("span", "kind-tag", n.tag);
    if (n.tag !== "必須") tag.dataset.kind = "soft";
    li.append(tag, el("span", null, n.text));
    ul.append(li);
  }
  return ul;
}

/** 只看無腦刷開關；onChange(checked) */
export function onlyDirectSwitch(onChange) {
  const label = el("label", "switch");
  const input = el("input");
  input.type = "checkbox";
  input.checked = true;
  input.setAttribute("role", "switch");
  input.addEventListener("change", () => onChange(input.checked));
  label.append(input, el("span", "switch-track"), el("span", null, "只看無腦刷"));
  return label;
}

export function ctaButton() {
  const a = el("a", "btn", "在刷哪張試算我的金額");
  a.href = `../../index.html?q=${encodeURIComponent("蝦皮")}`;
  return a;
}

export function siteFoot() {
  return el("footer", "site-foot", "實際回饋以銀行公告為準。");
}
