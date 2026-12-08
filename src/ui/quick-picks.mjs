// 未輸入時的常用商家（T19）與情境入口（sprint 009 T07）。商家用名稱查，情境直接查類別。
// 資料裡找不到的項目（例如預覽資料沒有該商家）不顯示，避免點了沒結果。

import { normalize } from "../engine/index.mjs";

export const QUICK_PICKS = [
  { kind: "merchant", name: "全聯" },
  { kind: "merchant", name: "7-11" },
  { kind: "merchant", name: "全家" },
  { kind: "merchant", name: "星巴克" },
  { kind: "merchant", name: "蝦皮" },
  { kind: "merchant", name: "麥當勞" },
];

// 情境入口（sprint 009 T07）：第一屏 4 張等寬小卡，點了查該類別。label 是卡上的字，name 是類別在資料裡的名稱（查詢、最近查詢用）。
export const SCENARIOS = [
  { kind: "category", id: "convenience-store", name: "超商", label: "超商" },
  { kind: "category", id: "online-shopping", name: "網購", label: "網購" },
  { kind: "category", id: "gas", name: "加油", label: "加油" },
  { kind: "category", id: "overseas", name: "海外", label: "海外" },
];

/** 情境入口：類別 id 在資料裡才顯示。 */
export function resolveScenarios(data) {
  const categoryIds = new Set((data?.categories || []).map((c) => c.id));
  return SCENARIOS.filter((s) => categoryIds.has(s.id));
}

/**
 * @param {{merchants?: Array<{name: string, aliases?: string[]}>, categories?: Array<{id: string}>}} data
 * @returns {typeof QUICK_PICKS}
 */
export function resolveQuickPicks(data) {
  const merchantNames = new Set();
  for (const m of data?.merchants || []) {
    for (const n of [m.name, ...(m.aliases || [])]) merchantNames.add(normalize(n));
  }
  return QUICK_PICKS.filter((p) => merchantNames.has(normalize(p.name)));
}

// 首頁「熟門熟路」（sprint 018）：常去的店預設 8 間＋編輯時可挑的店。name 是查詢用的名稱，label 是格子上的短名。
export const HOME_STORES_MAX = 8;
export const STORE_CHOICES = [
  { name: "全聯", label: "全聯" },
  { name: "蝦皮", label: "蝦皮" },
  { name: "7-11", label: "7-ELEVEN" },
  { name: "星巴克", label: "星巴克" },
  { name: "Uber Eats", label: "Uber Eats" },
  { name: "momo", label: "momo" },
  { name: "家樂福", label: "家樂福" },
  { name: "中油", label: "中油" },
  { name: "全家", label: "全家" },
  { name: "麥當勞", label: "麥當勞" },
  { name: "foodpanda", label: "foodpanda" },
  { name: "好市多", label: "好市多" },
  { name: "寶雅", label: "寶雅" },
  { name: "屈臣氏", label: "屈臣氏" },
  { name: "康是美", label: "康是美" },
  { name: "PChome", label: "PChome" },
  { name: "酷澎", label: "酷澎" },
  { name: "IKEA", label: "IKEA" },
  { name: "Netflix", label: "Netflix" },
  { name: "Agoda", label: "Agoda" },
];
export const DEFAULT_HOME_STORES = STORE_CHOICES.slice(0, HOME_STORES_MAX).map((s) => s.name);

/** 存的常去店名單 → 資料裡查得到的店（順序照存的；沒存過用預設）。 */
export function resolveHomeStores(data, saved) {
  const names = new Set();
  for (const m of data?.merchants || []) for (const n of [m.name, ...(m.aliases || [])]) names.add(normalize(n));
  const byName = new Map(STORE_CHOICES.map((s) => [s.name, s]));
  return [...new Set(Array.isArray(saved) ? saved : DEFAULT_HOME_STORES)]
    .filter((n) => typeof n === "string" && names.has(normalize(n)))
    .slice(0, HOME_STORES_MAX)
    .map((n) => byName.get(n) ?? { name: n, label: n });
}

// 4c 編輯常去的店：名單是店名陣列，三個動作都回傳新陣列（不改原本的），做不到就原樣回傳。
/** 加到最後；已在名單或滿 8 間不加。 */
export function addHomeStore(list, name) {
  if (!name || list.includes(name) || list.length >= HOME_STORES_MAX) return list;
  return [...list, name];
}

/** 拿掉一間。 */
export function removeHomeStore(list, name) {
  return list.filter((n) => n !== name);
}

/** 第 i 間往前（delta -1）或往後（+1）移一格；超出頭尾不動。 */
export function moveHomeStore(list, i, delta) {
  const j = i + delta;
  if (i < 0 || i >= list.length || j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}
