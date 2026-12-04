// 換卡攻略（12/31 到期清單）的資料與畫面：純函式（不碰 fs、DOM），建置時由 [slug].astro 呼叫。
// 條數、張數、已公布幾張全由建置當天的產品資料算出，不寫死在文章或模板裡；文章只寫「到期」，不寫取消、縮水。
import { shortBankName } from "../ui/bank-name.mjs";
import { esc, mdText } from "./render.mjs";

/** 這篇追的到期日與 2027 規則起日。 */
export const EXPIRY = "2026-12-31";
export const NEXT_START = "2027-01-01";
export const NOT_ANNOUNCED = "銀行還沒公布 2027 規則";

const fmt = new Intl.NumberFormat("en-US");

/** @param {object} data loadAllData() 的結果（只含已核對的卡） */
export function buildCardChangeModel(data) {
  const banks = new Map((data.issuers || []).map((b) => [b.id, shortBankName(b.name)]));
  const catName = new Map((data.categories || []).map((c) => [c.id, c.name]));
  const cards = [];
  let ruleCount = 0;
  for (const card of data.cards) {
    const expiring = card.rules.filter((r) => r.validTo === EXPIRY);
    if (!expiring.length) continue;
    ruleCount += expiring.length;
    const next = card.rules.filter((r) => r.validFrom && r.validFrom >= NEXT_START);
    cards.push({
      id: card.id,
      name: card.name,
      bank: banks.get(card.bankId) || card.bankId,
      unit: card.rewardUnit || "",
      expiringCount: expiring.length,
      stillRunning: card.rules.filter((r) => r.validTo && r.validTo > EXPIRY && !(r.validFrom && r.validFrom >= NEXT_START)).length,
      announced: next.map((r) => {
        const old = expiring.find((e) => `${e.id}-2027` === r.id) ?? null;
        const label = r.scope.type === "general" ? "一般消費" : r.scope.type === "category" ? r.scope.categories.map((c) => catName.get(c) || c).join("、") : r.plan || "指定通路";
        const diff = old ? (r.rate > old.rate ? "調升" : r.rate < old.rate ? "調降" : "相同") : null; // 只有新舊兩份規則都在才比
        return { label, oldRate: old?.rate ?? null, rate: r.rate, diff, validFrom: r.validFrom, validTo: r.validTo, sourceUrl: r.sourceUrl };
      }),
    });
  }
  const announced = cards.filter((c) => c.announced.length);
  return { ruleCount, cardCount: cards.length, announced, pending: cards.filter((c) => !c.announced.length) };
}

const link = (url) => `<a class="src" href="${esc(url)}" target="_blank" rel="noopener">官方頁</a>`;

/** 文章開頭到清單的 HTML（接在文章 Markdown 內文前面）。today 只決定日期要不要寫年份。 */
export function renderCardChange(m, today) {
  const num = (n) => `<strong class="num">${fmt.format(n)}</strong>`;
  const rows = m.announced.flatMap((c) =>
    c.announced.map((a) => `<tr><td>${c.name.startsWith(c.bank) ? "" : `${esc(c.bank)} `}${esc(c.name)}</td><td>${esc(a.label)}</td><td class="num">${a.oldRate === null ? "－" : `${a.oldRate}%`}</td><td class="num">${a.rate}%${c.unit ? ` ${esc(c.unit)}` : ""}${a.diff && a.diff !== "相同" ? `（${a.diff}）` : ""}</td><td class="num">${mdText(a.validFrom, today)}～${mdText(a.validTo, today)}</td><td>${link(a.sourceUrl)}</td></tr>`),
  );
  const table = rows.length
    ? `<table><thead><tr><th>卡</th><th>規則</th><th>現行（12/31 到期）</th><th>2027 公布</th><th>期間</th><th>來源</th></tr></thead><tbody>${rows.join("")}</tbody></table>`
    : `<p>目前沒有銀行公布 2027 規則。</p>`;
  const byBank = new Map();
  for (const c of m.pending) byBank.set(c.bank, [...(byBank.get(c.bank) || []), c]);
  const pending = [...byBank].map(([bank, list]) => `<li><b>${esc(bank)}</b>：${list.map((c) => esc(c.name) + (c.stillRunning ? `（另有 ${c.stillRunning} 條規則到 2027 年仍有效）` : "")).join("、")}</li>`).join("");
  return `<p class="guide-lead">${esc(mdText(EXPIRY, today))} 到期的回饋規則共 ${num(m.ruleCount)} 條，涉及 ${num(m.cardCount)} 張卡。</p>
<p>如果你的卡在清單上，官方寫的到期日是 ${esc(mdText(EXPIRY, today))}，銀行可能續辦，也可能改版，先看你的卡公布了沒。下面先看哪些銀行已公布 2027 規則，再查你的卡。</p>
<h2>已公布 2027 規則：${num(m.announced.length)} 張卡</h2>
${table}
<h2>${esc(NOT_ANNOUNCED)}：${num(m.pending.length)} 張卡</h2>
<p>這些卡的官方頁只看得到到 ${esc(mdText(EXPIRY, today))} 的規則，所以只能寫「到期」，不猜明年會怎樣。</p>
<ul>${pending}</ul>`;
}
