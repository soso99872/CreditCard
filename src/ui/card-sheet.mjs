// 看卡彈窗（sprint 018 第 23 段，老闆 2026-12-08：A 的置中對話框＋B 的三個頁籤，第一頁就看到回饋、怎麼拿、限制）。
// 全站點卡都開這一個：我的卡、找卡結果、攻略。純函式在上（測試用），DOM 在下。
// 資料只取規則結構欄位與 plainConditions 濾過的句子；算不出、拿不準的段落整段不出現，不猜。

import { isRuleActive, normalize, recommend } from "../engine/index.mjs";
import { plainConditions, spendFor } from "./condition-plain.mjs";
import { TAG_TEXT, needText } from "./result-list.mjs";
import { animateHeight } from "./expand.mjs";
import { cardFlipEls } from "../mycards/card-flip.mjs";

const pct = (n) => `${Math.round(n * 1000) / 1000}%`;
const BIRTHDAY = /慶生|生日當月/;
const planBase = (plan) => (plan || "").replace(/\s*level\s*\d+$/i, "").trim();

/** 回饋率顯示：範圍寫「2%～3.3%」，同值只寫一個。 */
export function rateRange(min, max) {
  return min === max ? pct(max) : `${pct(min)}～${pct(max)}`;
}

function scopeNames(rules, categoryNames) {
  const names = [];
  for (const r of rules) {
    const list = r.scope?.type === "merchant" ? r.scope.merchants : r.scope?.type === "category" ? (r.scope.categories || []).map((id) => categoryNames?.[id]) : [];
    for (const n of list || []) if (n && !names.includes(n)) names.push(n);
  }
  return names;
}

/** 「ChatGPT、Canva 等 23 家」；一個都沒有回空字串。 */
function whereText(rules, categoryNames) {
  if (rules.every((r) => r.scope?.type === "general")) return "一般消費";
  const names = scopeNames(rules, categoryNames);
  if (!names.length) return "";
  const unit = rules.some((r) => r.scope?.type === "merchant") ? "家" : "處"; // 類別不是店，不寫「家」
  return names.length > 2 ? `${names.slice(0, 2).join("、")} 等 ${names.length} ${unit}` : names.join("、");
}

/** 指定店家規則裡每家店的最高回饋率（店名 → rate），依規則順序。 */
function shopRates(rules) {
  const m = new Map();
  for (const r of rules) {
    if (r.scope?.type !== "merchant") continue;
    for (const n of r.scope.merchants || []) m.set(n, Math.max(m.get(n) ?? 0, r.rate));
  }
  return m;
}

/**
 * 長店家清單（老闆 2026-12-08：不要只寫「等 49 處」）：先講常去的店有哪些在裡面，
 * 再依回饋率、商家分類（merchants.json 的 category，對不到的放「其他」，不猜）分組。
 * @param {Map<string,number>} shops 店名 → 回饋率
 * @param {Array} merchants data.merchants
 * @param {Record<string,string>} [categoryNames]
 * @param {string[]} [homeNames] 常去的店名
 * @param {string|null} [searched] 這次搜的店（找卡結果打開時），名單裡有就回 hit
 * @returns {{total:number, mine:string[], hit:string|null, hitRate:number|null, summary:Array<{cat:string,n:number}>, sections:Array<{rate:number, n:number, groups:Array<{cat:string,names:string[]}>}>}}
 */
export function shopList(shops, merchants, categoryNames, homeNames, searched) {
  const byName = new Map();
  for (const m of merchants || []) for (const n of [m.name, ...(m.aliases || [])]) if (!byName.has(normalize(n))) byName.set(normalize(n), m);
  const catOf = (n) => categoryNames?.[byName.get(normalize(n))?.category] || "其他";
  const homeIds = new Set((homeNames || []).map((n) => byName.get(normalize(n))?.id ?? normalize(n)));
  const mine = [...shops.keys()].filter((n) => homeIds.has(byName.get(normalize(n))?.id ?? normalize(n)));
  // 這次搜的店（從找卡結果打開時）：名單裡有就先標出來
  const hitId = searched ? byName.get(normalize(searched))?.id ?? normalize(searched) : null;
  const hit = hitId ? [...shops.keys()].find((n) => (byName.get(normalize(n))?.id ?? normalize(n)) === hitId) ?? null : null;
  const count = (names) => {
    const g = new Map();
    for (const n of names) {
      const c = catOf(n);
      if (!g.has(c)) g.set(c, []);
      g.get(c).push(n);
    }
    // 多的在前，「其他」最後
    return [...g].map(([cat, list]) => ({ cat, names: list })).sort((a, b) => (a.cat === "其他") - (b.cat === "其他") || b.names.length - a.names.length);
  };
  const rates = [...new Set(shops.values())].sort((a, b) => b - a);
  const sections = rates.map((rate) => {
    const names = [...shops].filter(([, r]) => r === rate).map(([n]) => n);
    return { rate, n: names.length, groups: count(names) };
  });
  return { total: shops.size, mine, hit, hitRate: hit ? shops.get(hit) : null, summary: count([...shops.keys()]).map((g) => ({ cat: g.cat, n: g.names.length })), sections };
}

function groupKey(rule) {
  const base = planBase(rule.plan);
  if (base) return base;
  if (rule.scope?.type === "general") return "一般消費";
  return `${rule.scope?.type}:${(rule.scope?.merchants || rule.scope?.categories || []).slice(0, 2).join("、")}`;
}

/**
 * 今天有效的規則依方案分組（Level 1～3 合成一組），每組取最高那條說明怎麼拿。
 * @param {object} card 卡片（rules、pointValue）
 * @param {string} today YYYY-MM-DD
 * @param {Record<string,string>} [categoryNames] 類別 id → 名稱
 * @returns {Array<{label:string, where:string, min:number, max:number, need:string[], todo:string[], cap:string[], exclude:string[], validTo:string|null, birthday:boolean, general:boolean}>} 依 max 由高到低
 */
export function rewardTiers(card, today, categoryNames) {
  const groups = new Map();
  for (const r of card?.rules || []) {
    if (!isRuleActive(r, today) || !(r.rate > 0)) continue;
    const k = groupKey(r);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  const tiers = [];
  for (const [key, rules] of groups) {
    const top = rules.reduce((a, b) => (b.rate > a.rate ? b : a));
    const plain = plainConditions(top, card);
    const general = key === "一般消費";
    const ends = rules.map((r) => r.validTo).filter(Boolean).sort();
    tiers.push({
      label: general ? "一般消費" : planBase(top.plan) || whereText(rules, categoryNames) || "指定通路",
      where: general ? "" : whereText(rules, categoryNames),
      shops: shopRates(rules),
      min: Math.min(...rules.map((r) => r.rate)),
      max: top.rate,
      need: (top.conditionTags || []).map((t) => TAG_TEXT[t]).filter(Boolean),
      todo: plain.todo.slice(0, 2),
      cap: plain.cap,
      exclude: general && top.scope?.excludeMerchants?.length ? top.scope.excludeMerchants : plain.exclude,
      validTo: ends[0] ?? null,
      birthday: rules.some(isBirthdayRule),
      general,
    });
  }
  return tiers.sort((a, b) => b.max - a.max);
}

/**
 * 第一頁「回饋怎麼拿」要放的東西。慶生月照實列在原本的位置、標「只限生日當月」，不佔前 3 名額，
 * 並給「不是生日月：最高 X%」（老闆 2026-12-08）。
 * @returns {{highlights:string[], rows:Array, notBirthday:object|null, general:object|null, limits:string[]}}
 */
export function firstPage(tiers, basics, today) {
  const highlights = basics && !(basics.rewardsUntil && basics.rewardsUntil < today) ? basics.highlights || [] : [];
  const general = tiers.find((t) => t.general) ?? null;
  const rest = tiers.filter((t) => !t.general);
  const normal = rest.filter((t) => !t.birthday);
  const top = new Set(normal.slice(0, 3));
  const rows = rest.filter((t) => t.birthday || top.has(t));
  const notBirthday = rows.some((t) => t.birthday) ? normal[0] ?? general : null;
  // 限制最多 3 行：第一條上限、一般消費不含哪些、活動到哪天，空位再補其他上限
  const caps = [...new Set(rows.flatMap((t) => t.cap.map((c) => `${t.label}：${c}`)))];
  const end = rows.map((t) => t.validTo).filter(Boolean).sort()[0];
  const exclude = general?.exclude.length ? `一般消費不含：${general.exclude.slice(0, 5).join("、")}${general.exclude.length > 5 ? " 等" : ""}` : "";
  const limits = [caps[0], exclude, end && `活動回饋到 ${end.replaceAll("-", "/")}`, ...caps.slice(1)].filter(Boolean).slice(0, 3);
  return { highlights, rows, notBirthday, general, limits };
}

/** 只限生日當月的規則（方案名或條件寫慶生、生日當月）。 */
export const isBirthdayRule = (r) => BIRTHDAY.test(r.plan || "") || (r.conditions || []).some((c) => BIRTHDAY.test(c));

/** 同一張卡拿掉生日月規則（結果頁算「其他月份在這裡用哪個方案」用）。 */
export const withoutBirthday = (card) => ({ ...card, rules: (card.rules || []).filter((r) => !isBirthdayRule(r)) });

/**
 * 找卡結果主卡是慶生月方案時，大字下面那一行：其他月份在這裡該用哪個權益、拿多少（老闆 2026-12-09：
 * 「應該要附上不是生日月的話用甚麼權益」）。alt 是同卡拿掉生日月規則後、在這次搜的店算出的推薦。
 * @param {string} plan 主卡推薦紀錄的方案名
 * @param {object|null} alt 同卡非生日月的推薦紀錄（plan、rateText）
 * @returns {string} 不是慶生月方案、或其他月份這裡沒回饋時回空字串
 */
export function notBirthdayLine(plan, alt) {
  if (!BIRTHDAY.test(plan || "") || !alt) return "";
  const name = planBase(alt.plan);
  return name ? `其他月份改用「${name}」權益：這裡 ${alt.rateText}` : `其他月份：這裡只有一般回饋 ${alt.rateText}`;
}

/**
 * 怎麼拿（一行）：用規則的條件標籤，要切方案的寫出方案名（「要：切換「UP選」方案、自動扣繳、電子帳單、消費門檻」）。
 * 標籤比原文句子完整（原文常只剩一句「申請帳單e化」）；沒有標籤回空字串（原文句子留給第二頁，第一頁不猜）。
 */
export function howLine(tier) {
  // 方案排第一個（先切方案，其他條件才有意義）；一般消費沒有方案名，「切換方案」不寫
  const plan = tier.need.includes(TAG_TEXT.plan) && !tier.general ? [`切換「${tier.label}」方案`] : [];
  const need = [...plan, ...tier.need.filter((t) => t !== TAG_TEXT.plan)];
  return need.length ? `要：${need.join("、")}` : "";
}

/**
 * 有訂閱扣點的方案（card-basics.json planCosts）：每月刷多少以上比不用付費的方案划算＝成本 ÷（這方案率 − 那方案率）。
 * 只跟同卡其他「方案」比（一般消費不算方案）；資料沒有成本就不出現，不猜。
 * @returns {Map<string, {free:string, points:number, lines:string[]}>} 方案名 → 要顯示的內容
 */
export function planWorth(tiers, basics, twdPerPoint = 1) {
  const out = new Map();
  for (const pc of basics?.planCosts || []) {
    const t = tiers.find((x) => x.label === pc.plan);
    if (!t) continue;
    const others = tiers.filter((x) => x !== t && !x.general && x.label !== x.where && x.max < t.max && !(basics.planCosts || []).some((o) => o.plan === x.label));
    const twd = pc.points * twdPerPoint;
    const lines = others.map((o) => `每月刷約 ${spendFor(twd, t.max - o.max).toLocaleString("en-US")} 元以上，比「${o.label}」划算`);
    out.set(pc.plan, { free: pc.free || "", points: pc.points, lines });
  }
  return out;
}

// ---------- 常去的店、值多少（跑推薦引擎，每間店以每月 NT$2,000 算） ----------
const MONTHLY = 2000;

/** 某間店在指定卡裡回饋最高的那一列；onlyDirect＝只算不用門檻的；沒有回 null。 */
export function bestAt(data, storeName, cardIds, today, onlyDirect) {
  const { recommendations } = recommend({
    query: storeName,
    cards: data.cards,
    merchants: data.merchants,
    categoryKeywords: data.categoryKeywords,
    categories: data.categories,
    categoryDefaults: data.categoryDefaults,
    cardIds,
    today,
    amount: MONTHLY,
  });
  return recommendations.filter((r) => !onlyDirect || r.group !== "gated").reduce((a, b) => (!a || b.effectiveRate > a.effectiveRate ? b : a), null);
}

/** 第三頁：每間常去的店這張卡最高拿多少；算不出的店不列。 */
export function storeRows(data, stores, cardId, today) {
  return stores.flatMap((s) => {
    const rec = bestAt(data, s.name, [cardId], today, false);
    return rec ? [{ label: s.label, rateText: rec.rateText, need: needText(rec) }] : [];
  });
}

/** 沒持有的卡：常去的店每月各刷 NT$2,000，只算不用門檻、比手上的卡好的部分，一年多拿多少（四捨五入到十位）。 */
export function yearWorth(data, stores, cardId, myIds, today) {
  if (!myIds?.length || myIds.includes(cardId)) return 0;
  let sum = 0;
  for (const s of stores) {
    const it = bestAt(data, s.name, [cardId], today, true);
    const mine = bestAt(data, s.name, myIds, today, true);
    if (it) sum += Math.max(0, it.effectiveRate - (mine?.effectiveRate ?? 0)) / 100 * MONTHLY * 12;
  }
  return Math.round(sum / 10) * 10;
}

export function worthText(n) {
  return n > 0 ? `估算：常用的店每月各刷 NT$2,000，一年約多拿 NT$${n.toLocaleString("en-US")}` : "";
}

// ---------- 彈窗（只在瀏覽器跑；樣式在 card-sheet.css） ----------
const TABS = [
  ["how", "回饋怎麼拿"],
  ["plan", "方案與年費"],
  ["stores", "常用的店"],
];
let sheet = null;

function make(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  return el;
}

function button(cls, text, onClick) {
  const b = make("button", cls, text);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
}

function buildSheet() {
  const dlg = make("dialog", "card-sheet");
  dlg.setAttribute("aria-labelledby", "cs-name");
  dlg.tabIndex = -1; // 打開時焦點放在對話框本身，不在關閉鈕上畫框（Tab 一下就到關閉鈕）
  const head = make("header", "cs-head");
  // 小卡面可點：開全螢幕 360 看卡（第一屏不給大卡面佔掉，要看再點）
  const face = make("span", "cs-face-img");
  const faceBtn = button("cs-face", null, () => openViewer());
  faceBtn.setAttribute("aria-label", "360 度看卡");
  faceBtn.append(face, make("span", "cs-face-hint", "點卡面 360 看卡"));
  const title = make("div", "cs-title");
  const name = make("h2", "cs-name");
  name.id = "cs-name";
  const bank = make("p", "cs-bank");
  const worth = make("p", "cs-worth num");
  title.append(name, bank, worth);
  const close = button("cs-x", "×", () => dlg.close());
  close.setAttribute("aria-label", "關閉");
  head.append(faceBtn, title, close);

  const tablist = make("div", "cs-tabs");
  tablist.setAttribute("role", "tablist");
  tablist.setAttribute("aria-label", "這張卡的資料");
  const panels = make("div", "cs-panels");
  const tabs = {};
  const panes = {};
  for (const [key, label] of TABS) {
    const t = button("cs-tab", label, () => showTab(key));
    t.id = `cs-tab-${key}`;
    t.setAttribute("role", "tab");
    t.setAttribute("aria-controls", `cs-pane-${key}`);
    const p = make("section", "cs-pane");
    p.id = `cs-pane-${key}`;
    p.setAttribute("role", "tabpanel");
    p.setAttribute("aria-labelledby", t.id);
    p.tabIndex = 0;
    tablist.append(t);
    panels.append(p);
    tabs[key] = t;
    panes[key] = p;
  }
  // 頁籤左右鍵切換；不往外傳，免得我的卡把左右鍵當成換卡
  tablist.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.stopPropagation();
    const at = TABS.findIndex(([k]) => k === sheet.tab);
    const next = TABS[(at + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length][0];
    showTab(next);
    tabs[next].focus();
  });
  const bar = make("footer", "cs-bar");
  dlg.append(head, tablist, panels, bar);
  // 點背景關（內容鋪滿，只有背景會點到 dialog 本身）
  dlg.addEventListener("click", (e) => e.target === dlg && dlg.close());
  // 已持有：左右鍵換上一張／下一張（輸入框裡不算）
  dlg.addEventListener("keydown", (e) => {
    const owned = sheet.view?.owned;
    if (!owned || e.altKey || e.ctrlKey || e.metaKey || e.target.closest("input, select, textarea")) return;
    if (e.key === "ArrowLeft") owned.onStep(-1);
    if (e.key === "ArrowRight") owned.onStep(1);
  });
  dlg.addEventListener("close", () => sheet.view?.onClose?.());
  document.body.append(dlg);
  return { dlg, face, name, bank, worth, tabs, panes, panels, bar, tab: "how", view: null };
}

/** 全螢幕看卡層：疊在彈窗上的第二個對話框；Esc／×／點背景關掉，回到彈窗原本的頁籤。 */
function openViewer() {
  if (!sheet.viewer) {
    const dlg = make("dialog", "card-viewer");
    dlg.setAttribute("aria-label", "360 度看卡");
    const close = button("cv-x", "×", () => dlg.close());
    close.setAttribute("aria-label", "關閉看卡");
    const body = make("div", "cv-body");
    dlg.append(close, body);
    dlg.addEventListener("click", (e) => e.target === dlg && dlg.close());
    dlg.addEventListener("keydown", (e) => e.stopPropagation()); // 左右鍵不傳到彈窗換卡
    dlg.addEventListener("close", () => sheet.face.parentElement.focus());
    document.body.append(dlg);
    sheet.viewer = { dlg, body };
  }
  const big = sheet.view.faceEl.cloneNode(true);
  big.classList.replace("card-face--sm", "card-face--lg");
  big.loading = "eager";
  const { dlg, body } = sheet.viewer;
  body.replaceChildren(make("p", "cv-name", sheet.view.card.name), ...cardFlipEls(big, sheet.view.bankLine.split("・")[0]));
  dlg.showModal();
}

function showTab(key) {
  sheet.tab = key;
  for (const [k] of TABS) {
    const on = k === key;
    sheet.tabs[k].setAttribute("aria-selected", String(on));
    sheet.tabs[k].tabIndex = on ? 0 : -1;
    sheet.panes[k].hidden = !on;
  }
  sheet.panels.scrollTop = 0;
}

/** 「看全部 N 家」就地展開：分類摘要、搜尋框、依回饋率與分類列出全部店名（不跳頁、不另開視窗）。 */
function shopsBlock(list, multiRate) {
  const box = make("div", "cs-shops");
  box.hidden = true;
  if (list.hit) box.append(make("p", "cs-shops-hit", `你搜的${list.hit}在名單裡（${pct(list.hitRate)}）`));
  box.append(make("p", "cs-shops-sum", list.summary.map((g) => `${g.cat} ${g.n}`).join("・")));
  const label = make("label", "cs-shops-find");
  const input = make("input");
  input.type = "search";
  input.placeholder = "查你的店有沒有在裡面";
  input.setAttribute("aria-label", "查你的店有沒有在裡面");
  label.append(input);
  const body = make("div", "cs-shops-body");
  const draw = () => {
    const q = normalize(input.value.trim());
    const out = [];
    for (const sec of list.sections) {
      const groups = sec.groups.map((g) => ({ cat: g.cat, names: q ? g.names.filter((n) => normalize(n).includes(q)) : g.names })).filter((g) => g.names.length);
      if (!groups.length) continue;
      if (multiRate) out.push(make("h4", "cs-shops-rate num", `${pct(sec.rate)}（${sec.n} 家）`));
      for (const g of groups) {
        const p = make("p", "cs-shops-group");
        p.append(make("b", null, `${g.cat} ${g.names.length}`), make("span", null, g.names.join("、")));
        out.push(p);
      }
    }
    body.replaceChildren(...(out.length ? out : [make("p", "cs-shops-none", `沒有「${input.value.trim()}」，這個方案不含這家店。`)]));
  };
  input.addEventListener("input", draw);
  draw();
  box.append(label, body);
  return box;
}

function rowEl(t, view) {
  const row = make("div", "cs-row");
  const text = make("div", "cs-row-text");
  const name = make("p", "cs-row-name", t.label);
  if (t.birthday) name.append(make("span", "cs-tag", "只限生日當月"));
  text.append(name);
  let block = null;
  if (t.shops?.size > 2) {
    // 長清單：先講常去的店在不在裡面（回饋率不只一種時寫出那家拿幾 %），再給「看全部 N 家」
    const list = shopList(t.shops, view?.merchants, view?.categoryNames, view?.homeNames, view?.searched);
    const where = make("p", "cs-where cs-where--shops");
    const named = (n) => (list.sections.length > 1 ? `${n}（${pct(t.shops.get(n))}）` : n);
    const mine = list.mine.filter((n) => n !== list.hit);
    const lead = make("span", "cs-where-text", list.hit ? `你搜的${named(list.hit)}在裡面` : mine.length ? `你常用的${mine.slice(0, 3).map(named).join("、")}在裡面` : t.where);
    block = shopsBlock(list, list.sections.length > 1);
    const more = button("cs-more", `看全部 ${list.total} 家`, () => {
      animateHeight(row, () => (block.hidden = !block.hidden));
      more.setAttribute("aria-expanded", String(!block.hidden));
      more.textContent = block.hidden ? `看全部 ${list.total} 家` : "收起";
    });
    more.setAttribute("aria-expanded", "false");
    where.append(lead, more);
    text.append(where);
  } else if (t.where && t.where !== t.label) text.append(make("p", "cs-where", t.where));
  const how = howLine(t);
  if (how) text.append(make("p", "cs-how", how));
  row.append(make("b", "cs-rate num", rateRange(t.min, t.max)), text);
  if (block) row.append(block);
  return row;
}

function howPane(tiers, view) {
  const p = firstPage(tiers, view.basics, view.today);
  const out = [];
  if (p.highlights.length) {
    const ul = make("ul", "cs-hl");
    for (const h of p.highlights.slice(0, 2)) ul.append(make("li", null, h));
    out.push(ul);
  }
  for (const t of p.rows) {
    out.push(rowEl(t, view));
    if (t.birthday && p.notBirthday) {
      const nb = p.notBirthday;
      // 方案名已寫在前面，「切換方案」不重複
      const how = howLine(nb).replace(/切換「[^」]*」方案、?/, "").replace(/^要：$/, "");
      const alt = nb.general ? `其他月份：一般消費 ${rateRange(nb.max, nb.max)}` : `其他月份改用「${nb.label}」權益：最高 ${rateRange(nb.max, nb.max)}`;
      out.push(make("p", "cs-alt", `${alt}${how ? `（${how}）` : ""}`));
    }
  }
  if (p.general) out.push(rowEl(p.general, view));
  if (p.limits.length) {
    out.push(make("h3", "cs-sub", "限制"));
    const ul = make("ul", "cs-limits");
    for (const l of p.limits) ul.append(make("li", null, l));
    out.push(ul);
  }
  if (!out.length) out.push(make("p", "cs-empty", "這張卡的回饋還沒整理好，請以銀行公告為準。"));
  return out;
}

function listSection(title, lines) {
  if (!lines?.length) return [];
  const ul = make("ul", "cs-list");
  for (const l of lines) ul.append(make("li", null, l));
  return [make("h3", "cs-sub", title), ul];
}

function planPane(tiers, view) {
  const out = [];
  if (tiers.length) {
    const worth = planWorth(tiers, view.basics, view.card?.pointValue?.twdPerPoint);
    out.push(make("h3", "cs-sub", "各方案回饋"));
    for (const t of tiers) {
      const box = make("div", "cs-tier");
      box.append(rowEl(t, view));
      const lines = [...t.todo, ...t.cap.map((c) => `上限：${c}`)];
      const w = worth.get(t.label);
      if (w) {
        if (w.free) lines.push(`免費開：${w.free}；沒達到每月扣 ${w.points} 點`);
        for (const l of w.lines) lines.push(`扣 ${w.points} 點時，${l}`);
      }
      if (t.exclude.length) lines.push(`不含：${t.exclude.slice(0, 3).join("、")}${t.exclude.length > 3 ? " 等" : ""}`);
      if (t.validTo) lines.push(`回饋到 ${t.validTo.replaceAll("-", "/")}`);
      if (lines.length) {
        const ul = make("ul", "cs-list");
        for (const l of lines) ul.append(make("li", null, l));
        box.append(ul);
      }
      out.push(box);
    }
  }
  const b = view.basics || {};
  out.push(...listSection("年費", b.annualFee), ...listSection("免年費條件", b.feeWaiver), ...listSection("方案說明", b.plans), ...listSection("其他權益", b.perks), ...listSection("申辦資格", b.eligibility));
  if (view.extra?.length) out.push(make("h3", "cs-sub", "點數怎麼用"), ...view.extra);
  if (!out.length) out.push(make("p", "cs-empty", "這張卡的方案還沒整理好，請以銀行公告為準。"));
  return out;
}

function storesPane(view) {
  if (!view.stores?.length) return [make("p", "cs-empty", "還沒有常用的店。在首頁「熟門熟路」加幾間，這裡就看得到這張卡在每間店拿多少。")];
  const ul = make("ul", "cs-stores");
  for (const s of view.stores) {
    const li = make("li", "cs-store");
    const text = make("div", "cs-row-text");
    text.append(make("p", "cs-row-name", s.label));
    if (s.need) text.append(make("p", "cs-how", s.need));
    li.append(make("b", "cs-rate num", s.rateText), text);
    ul.append(li);
  }
  return [ul];
}

function fillBar(view) {
  const bar = sheet.bar;
  bar.replaceChildren();
  bar.classList.toggle("cs-bar--owned", Boolean(view.owned));
  const o = view.owned;
  if (!o) {
    bar.hidden = !view.applyUrl;
    if (!view.applyUrl) return;
    const a = make("a", "cs-apply", "辦這張卡");
    a.href = view.applyUrl;
    a.target = "_blank";
    a.rel = "noopener";
    bar.append(a, make("p", "cs-apply-note", "到銀行官網申請"));
    return;
  }
  bar.hidden = false;
  const step = (d, text) => {
    const b = button("cs-step", text, () => o.onStep(d));
    b.hidden = o.total < 2;
    b.disabled = d < 0 ? o.index <= 0 : o.index >= o.total - 1;
    return b;
  };
  const mid = make("p", "cs-links");
  if (o.faces) mid.append(button("cs-link", "換卡面", o.onFace));
  if (o.networks) mid.append(button("cs-link", "換卡組織", o.onNetwork));
  mid.append(button("cs-link", "移除", o.onRemove));
  bar.append(step(-1, "‹ 上一張"), mid, step(1, "下一張 ›"));
}

/**
 * 開（或就地換成另一張）看卡彈窗。
 * @param {{card:object, today:string, categoryNames?:object, basics?:object, applyUrl?:string|null, faceEl:Element,
 *   bankLine:string, worth?:string, stores?:Array, extra?:Element[],
 *   owned?:{index:number,total:number,onStep:Function,faces:boolean,networks:boolean,onFace:Function,onNetwork:Function,onRemove:Function}|null,
 *   onClose?:Function}} view
 * @param {boolean} [keepTab] true＝留在原頁籤（換卡、換卡面後重開用）
 */
export function openCardSheet(view, keepTab) {
  sheet ??= buildSheet();
  sheet.view = view;
  const tiers = rewardTiers(view.card, view.today, view.categoryNames);
  sheet.face.replaceChildren(view.faceEl);
  sheet.name.textContent = view.card.name;
  sheet.bank.textContent = view.bankLine;
  sheet.worth.textContent = view.worth || "";
  sheet.worth.hidden = !view.worth;
  sheet.panes.how.replaceChildren(...howPane(tiers, view));
  sheet.panes.plan.replaceChildren(...planPane(tiers, view));
  sheet.panes.stores.replaceChildren(...storesPane(view));
  fillBar(view);
  showTab(keepTab ? sheet.tab : "how");
  if (!sheet.dlg.open) {
    sheet.dlg.showModal();
    sheet.dlg.focus();
  }
  return sheet.dlg;
}

export function closeCardSheet() {
  sheet?.dlg.close();
}

export function cardSheetOpen() {
  return Boolean(sheet?.dlg.open);
}
