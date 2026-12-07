// 卡面：有官方卡面圖就用圖，沒圖用銀行色底＋銀行簡稱；另有「回饋重點一行」（sprint 016 T01）。
// 尺寸全靠 CSS class（card-face card-face--<size>），這裡不寫樣式。
import { isRuleActive } from "../engine/rules.mjs";
import { formatRate } from "../engine/format.mjs";
import { shortBankName } from "./bank-name.mjs";

// 卡面圖統一寬 320（card-images.test.mjs 把關），照信用卡比例 1.586:1 取整數高
const IMG_W = 320;
const IMG_H = 202;

/**
 * @param {{id: string, name: string}} card
 * @param {{bankName: string, images?: {items?: Array<{cardId: string, file: string, sourceUrl: string}>}, color?: string}} opts bankName 為銀行全名或簡稱皆可；faceId＝使用者選的卡面（有多款卡面的卡，見 card-choice.mjs），沒選或找不到用預設款
 * @returns {{kind: "img", src: string, width: number, height: number, alt: string, sourceUrl: string} | {kind: "color", color?: string, label: string, alt: string}}
 */
export function cardFace(card, { bankName, images, color, faceId }) {
  const label = shortBankName(bankName);
  const alt = `${label} ${card.name} 卡面`;
  const item = (images?.items || []).find((i) => i.cardId === card.id);
  const file = (faceId && item?.faces?.find((f) => f.id === faceId)?.file) || item?.file;
  if (item) return { kind: "img", src: `/data/card-images/${file}`, width: IMG_W, height: IMG_H, alt, sourceUrl: item.sourceUrl };
  return { kind: "color", color, label, alt };
}

const ruleName = (rule, names) =>
  rule.scope.type === "merchant" ? (rule.scope.merchants || []).slice(0, 2).join("、") : (rule.scope.categories || []).slice(0, 2).map((id) => names.get(id) ?? id).join("、");

/**
 * 回饋重點一行：今天有效規則中非一般消費最高的「<名稱> X%」＋「一般 Y%」，用「・」接。
 * 加碼不比一般高就只寫一般；沒有一般就只寫加碼；沒有有效規則回 ""。
 * @param {{rules?: object[]}} card
 * @param {{today: string, categories: Array<{id: string, name: string}>}} opts
 */
export function cardHighlight(card, { today, categories }) {
  const active = (card.rules || []).filter((r) => isRuleActive(r, today));
  const names = new Map((categories || []).map((c) => [c.id, c.name]));
  const base = Math.max(-Infinity, ...active.filter((r) => r.scope?.type === "general").map((r) => r.rate));
  const top = active.filter((r) => r.scope?.type === "merchant" || r.scope?.type === "category").reduce((a, r) => (!a || r.rate > a.rate ? r : a), null);
  const parts = [];
  if (top && top.rate > base) parts.push(`${ruleName(top, names)} ${formatRate(top.rate)}`);
  if (base > -Infinity) parts.push(`一般 ${formatRate(base)}`);
  return parts.join("・");
}

/** DOM 版：有圖回 <img>，沒圖回銀行色 <span>。 */
export function cardFaceEl(face, { size = "md" } = {}) {
  const cls = `card-face card-face--${size}`;
  if (face.kind === "img") {
    const img = document.createElement("img");
    img.className = cls;
    img.src = face.src;
    img.width = face.width;
    img.height = face.height;
    img.loading = "lazy";
    img.decoding = "async";
    img.alt = face.alt;
    return img;
  }
  const span = document.createElement("span");
  span.className = `${cls} card-face--color`;
  if (face.color) span.style.background = face.color;
  span.setAttribute("role", "img");
  span.setAttribute("aria-label", face.alt);
  span.textContent = face.label;
  return span;
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** 字串版（靜態頁）：同 cardFaceEl，所有值跳脫。 */
export function cardFaceHtml(face, { size = "md" } = {}) {
  const cls = `card-face card-face--${size}`;
  if (face.kind === "img") return `<img class="${cls}" src="${esc(face.src)}" width="${face.width}" height="${face.height}" loading="lazy" decoding="async" alt="${esc(face.alt)}">`;
  const bg = face.color ? ` style="background:${esc(face.color)}"` : "";
  return `<span class="${cls} card-face--color"${bg} role="img" aria-label="${esc(face.alt)}">${esc(face.label)}</span>`;
}
