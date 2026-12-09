// sprint 012 T04：三個版面方向，各自一個 render(result, onlyDirect, setOnlyDirect)，回傳整頁內容。
import { el, money, AMOUNT, rewardParts, needText, noticeItems, noticeList, cardFace, sourceLink, buildSwitch, searchField, amountField, scopeField } from "./shared.mjs";

const REST_MAX = 9; // 第 1 名以外先列 9 張（同正式頁前 10 名）
const C_MAX = 12; // C 一列 4 格，排滿 3 列不留單張

function brand() {
  return el("span", "p-brand", "刷哪張");
}

function myCardsBtn() {
  return el("button", "p-mycards", "我的卡片");
}

function gain(rec, className) {
  const { spend, gain: g } = rewardParts(rec);
  const p = el("p", `num ${className}`);
  p.append(el("span", null, spend), " ", el("span", null, g));
  return p;
}

function title(match, count) {
  const h = el("h1", "p-title");
  h.append("在", el("b", null, match.merchantName), "，刷這張");
  if (count != null) h.appendChild(el("span", "p-count num", `共 ${count} 張`));
  return h;
}

function flag() {
  return el("em", "row-flag", "有條件");
}

function emptyTop() {
  return el("p", "p-empty", "沒有無腦刷的卡，都要先達成條件");
}

/* ---------- A：左右兩欄（左＝第 1 名，右＝其他選擇清單） ---------- */
export function renderA(r, onlyDirect, setOnlyDirect) {
  const list = r.list(onlyDirect);
  const [top, ...rest] = list;
  const page = el("div", "pa");

  const head = el("header", "p-head");
  head.append(brand(), myCardsBtn());

  const query = el("div", "pa-query");
  query.append(searchField(), scopeField(), amountField());

  const bar = el("div", "pa-bar");
  bar.append(title(r.match), buildSwitch(onlyDirect, setOnlyDirect));

  const grid = el("div", "pa-grid");
  const left = el("section", "pa-top");
  left.setAttribute("aria-label", "最划算");
  if (!top) left.appendChild(emptyTop());
  else {
    left.appendChild(cardFace(top, r.color(top), r.bankName(top.bankId)));
    const receipt = el("div", "pa-receipt");
    const label = el("p", "pa-label");
    label.append(el("span", "best-tag", "最划算"));
    if (top.group === "gated") label.append(" ", flag());
    const rate = el("p", "pa-rate num", top.rateText);
    receipt.append(label, rate, gain(top, "pa-gain"));
    const facts = el("dl", "pa-facts");
    for (const [dt, dd] of [["為什麼", top.reason], ["上限", top.capText]]) {
      const row = el("div");
      row.append(el("dt", null, dt), el("dd", null, dd));
      facts.appendChild(row);
    }
    receipt.appendChild(facts);
    if (noticeItems(top).length) receipt.append(el("h2", "p-h", "要注意"), noticeList(top));
    receipt.appendChild(sourceLink(top));
    left.appendChild(receipt);
  }

  const right = el("section", "pa-rest");
  const restHead = el("h2", "p-h pa-rest-h");
  restHead.append("其他選擇", el("span", "num", `${rest.length} 張`));
  const ol = el("ol", "pa-list");
  rest.slice(0, REST_MAX).forEach((rec, i) => {
    const li = el("li");
    li.style.setProperty("--c", r.color(rec));
    const name = el("div", "pa-name");
    const sub = el("span", null, `${i + 2}．${r.bankName(rec.bankId)}`);
    if (rec.group === "gated") sub.append(" ", flag(), ` ${needText(rec)}`);
    name.append(el("b", null, rec.cardName), sub);
    li.append(el("span", "pa-swatch"), name, el("span", "pa-row-rate num", rec.rateText), gain(rec, "pa-row-gain"));
    ol.appendChild(li);
  });
  right.append(restHead, ol);
  if (rest.length > REST_MAX) right.appendChild(el("button", "link-button", `再顯示 ${rest.length - REST_MAX} 張`));

  grid.append(left, right);
  page.append(head, query, bar, grid);
  return page;
}

/* ---------- B：一句話答案＋全寬比較表（沒有卡面，查詢條件與開關在頁首一列） ---------- */
export function renderB(r, onlyDirect, setOnlyDirect) {
  const list = r.list(onlyDirect);
  const [top, ...rest] = list;
  const page = el("div", "pb");

  const head = el("header", "pb-head");
  const tools = el("div", "pb-tools");
  tools.append(searchField(), amountField(), scopeField(), buildSwitch(onlyDirect, setOnlyDirect));
  head.append(brand(), tools, myCardsBtn());

  const answer = el("section", "pb-answer");
  answer.setAttribute("aria-label", "最划算");
  if (!top) answer.appendChild(emptyTop());
  else {
    const lead = el("div", "pb-lead");
    const kicker = el("p", "pb-kicker");
    kicker.append(el("span", "best-tag", "最划算"), `在${r.match.merchantName}，刷這張`);
    const name = el("h1", "pb-name");
    name.append(el("span", "pb-dot"), top.cardName);
    name.firstChild.style.setProperty("--c", r.color(top));
    const meta = el("p", "pb-meta");
    meta.append(r.bankName(top.bankId), "・", el("span", "num", top.rateText), "・", top.capText);
    if (top.group === "gated") meta.append(" ", flag());
    const why = el("p", "pb-why");
    why.append(top.reason, "　", sourceLink(top));
    lead.append(kicker, name, gain(top, "pb-gain"), meta, why);
    answer.appendChild(lead);
    if (noticeItems(top).length) {
      const box = el("aside", "pb-notice");
      box.append(el("h2", "p-h", "要注意"), noticeList(top));
      answer.appendChild(box);
    }
  }

  const table = el("section", "pb-table");
  const th = el("h2", "p-h pb-table-h");
  th.append("其他選擇", el("span", "num", `${rest.length} 張・依實拿回饋排序`));
  const cols = el("div", "pb-row pb-cols");
  cols.setAttribute("aria-hidden", "true");
  for (const t of ["", "卡片", "回饋率", `刷 ${money(AMOUNT)}`, "上限"]) cols.appendChild(el("span", null, t));
  const ol = el("ol", "pb-list");
  rest.slice(0, REST_MAX).forEach((rec, i) => {
    const li = el("li", "pb-row");
    const card = el("span", "pb-card");
    const dot = el("span", "pb-dot");
    dot.style.setProperty("--c", r.color(rec));
    const sub = el("small", null, r.bankName(rec.bankId));
    if (rec.group === "gated") sub.append(" ", flag(), ` ${needText(rec)}`);
    card.append(dot, el("b", null, rec.cardName), sub);
    li.append(
      el("span", "pb-rank num", String(i + 2)),
      card,
      el("span", "pb-rate num", rec.rateText),
      el("span", "pb-amt num", `回饋約 ${money(rec.estimatedAmount)}${rec.capped ? "（已達上限）" : ""}`),
      el("span", "pb-cap", rec.capText),
    );
    ol.appendChild(li);
  });
  table.append(th, cols, ol);
  if (rest.length > REST_MAX) table.appendChild(el("button", "link-button", `再顯示 ${rest.length - REST_MAX} 張`));

  page.append(head, answer, table);
  return page;
}

/* ---------- C：左側查詢面板＋右側卡片格（第 1 名橫跨一整列） ---------- */
export function renderC(r, onlyDirect, setOnlyDirect) {
  const list = r.list(onlyDirect);
  const [top, ...rest] = list;
  const page = el("div", "pc");

  const side = el("aside", "pc-side");
  const sideHead = el("div", "pc-side-head");
  sideHead.append(brand(), myCardsBtn());
  const field = (label, node) => {
    const wrap = el("div", "pc-field");
    wrap.append(el("span", "pc-field-label", label), node);
    return wrap;
  };
  const sw = el("div", "pc-switch");
  sw.append(buildSwitch(onlyDirect, setOnlyDirect), el("p", null, "關掉後，要登錄、切方案、達門檻的卡也一起比"));
  side.append(sideHead, field("在哪裡消費", searchField()), field("金額", amountField()), field("範圍", scopeField()), sw);

  const main = el("section", "pc-main");
  main.appendChild(title(r.match, list.length));
  const grid = el("ol", "pc-grid");
  if (!top) main.appendChild(emptyTop());
  else {
    const first = el("li", "pc-first");
    const info = el("div", "pc-first-info");
    const label = el("p", "pa-label");
    label.append(el("span", "best-tag", "最划算"));
    if (top.group === "gated") label.append(" ", flag());
    const why = el("p", "pc-why");
    why.append(el("span", null, top.reason), el("span", null, top.capText), sourceLink(top));
    info.append(label, el("p", "pc-first-name", top.cardName), el("p", "pc-rate num", top.rateText), gain(top, "pc-gain"), why);
    first.append(cardFace(top, r.color(top), r.bankName(top.bankId)), info);
    if (noticeItems(top).length) {
      const box = el("div", "pc-notice");
      box.append(el("h2", "p-h", "要注意"), noticeList(top));
      first.appendChild(box);
    }
    grid.appendChild(first);
  }
  rest.slice(0, C_MAX).forEach((rec, i) => {
    const li = el("li", "pc-tile");
    const band = el("div", "pc-band");
    band.style.setProperty("--c", r.color(rec));
    band.append(el("span", "num", `${i + 2}`), el("span", null, r.bankName(rec.bankId)));
    const body = el("div", "pc-tile-body");
    body.append(el("b", null, rec.cardName), el("p", "pc-tile-rate num", rec.rateText), gain(rec, "pc-tile-gain"));
    if (rec.group === "gated") {
      const need = el("p", "pc-need");
      need.append(flag(), ` ${needText(rec)}`);
      body.appendChild(need);
    }
    li.append(band, body);
    grid.appendChild(li);
  });
  main.appendChild(grid);
  if (rest.length > C_MAX) main.appendChild(el("button", "link-button", `再顯示 ${rest.length - C_MAX} 張`));

  page.append(side, main);
  return page;
}
