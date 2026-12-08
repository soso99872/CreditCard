// 商家攻略頁資料模型：純函式（不碰 fs、DOM），瀏覽器與 Node 共用。
// 數字全由引擎 recommend() 算出，這裡只整理成畫面要的欄位。
import { recommend } from "../engine/index.mjs";
import { buildResultList, needText, planItem, isPlanDup, GATED_TAGS } from "../ui/result-list.mjs";
import { conditionKind, visibleCondition } from "../ui/condition-kind.mjs";
import { rewardUnitOf, rateUnitText, gainText } from "../ui/reward-text.mjs";
import { shortBankName } from "../ui/bank-name.mjs";
import { bankColor, bankColorOrder } from "../ui/card-color.mjs";
import { cardFace } from "../ui/card-face.mjs";

const TOP = 10;
const KIND = { optional: "可選", downgrade: "會變少", exclude: "不含" };

/**
 * @param {object} data loadAllData() 的結果
 * @param {{merchantId: string, today: string, amount?: number, images?: object}} opts
 * @returns 找不到商家或比對不到該商家時回傳 null
 */
export function buildGuideModel(data, { merchantId, today, amount = 3000, images }) {
  const merchant = data.merchants.find((m) => m.id === merchantId);
  if (!merchant) return null;
  const { match, recommendations } = recommend({ ...data, query: merchant.name, cardIds: null, today, amount });
  if (match.type !== "merchant" || match.merchantId !== merchantId) return null;

  const bankName = new Map((data.issuers || []).map((b) => [b.id, b.name]));
  const order = bankColorOrder(recommendations);
  const row = (rec) => {
    const card = data.cards.find((c) => c.id === rec.cardId);
    const u = rewardUnitOf(rec, card);
    const plan = planItem(rec);
    const notes = [
      ...(plan?.kind === "required" ? [plan] : []),
      ...rec.conditions.filter((t) => !isPlanDup(rec, t)).map(visibleCondition).filter(Boolean)
        .map((text) => ({ kind: conditionKind(text), text })).filter((x) => x.kind !== "info" && x.kind !== "source"),
    ].map(({ kind, text }) => ({ tag: KIND[kind] || "必須", text }));
    return {
      cardId: rec.cardId,
      cardName: rec.cardName,
      bank: shortBankName(bankName.get(rec.bankId) || rec.bankId),
      face: cardFace({ id: rec.cardId, name: rec.cardName }, { bankName: bankName.get(rec.bankId) || rec.bankId, images, color: bankColor(rec.bankId, order) }),
      group: rec.group,
      rateText: rec.rateText,
      unit: rateUnitText(u),
      capText: rec.capText,
      need: needText(rec),
      tags: (rec.conditionTags || []).filter((t) => GATED_TAGS.includes(t)),
      notes,
      validTo: rec.validTo,
      gain: typeof rec.estimatedAmount === "number" ? gainText(rec.estimatedAmount, u) : null,
      capped: Boolean(rec.capped),
      checkedAt: rec.checkedAt,
    };
  };

  const direct = buildResultList(recommendations, true).slice(0, TOP).map(row);
  const all = buildResultList(recommendations, false).slice(0, TOP).map(row);
  const updated = [...direct, ...all].map((r) => r.checkedAt).sort()[0] ?? null;
  // directEmpty / allEmpty：該組沒卡，畫面要改顯示說明而不是空清單
  return { merchantId, merchant: merchant.name, query: merchant.name, today, amount, updated, direct, all, directEmpty: direct.length === 0, allEmpty: all.length === 0 };
}

// ---- 省錢日（sprint 014 T04）：data/savings-days.json 的過濾與「下一個省錢日」，建置時與瀏覽器共用 ----
const dayNum = (s) => Date.UTC(...s.split("-").map((n, i) => (i === 1 ? n - 1 : Number(n))));

/** 還沒結束的省錢日（end >= today，訖日當天仍算），依開始日排序。 */
export function activeSavingsDays(days, today) {
  return days.filter((d) => d.end >= today).sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
}

/**
 * @param {{name: string, start: string, end: string, dataDate: string, sourceUrl: string}[]} days
 * @returns list：還沒結束的清單；next：最近一筆（進行中 ongoing＝true，否則 daysToStart 天後開始），沒有就 null；
 *   coupon：進行中的領券活動（名稱含「領券」），沒有就 null；dataDate：全部資料裡最舊的查詢日
 */
export function buildSavingsModel(days, today) {
  const list = activeSavingsDays(days, today);
  const first = list[0];
  const ongoing = first && first.start <= today;
  const next = first ? { ...first, ongoing, daysToStart: ongoing ? 0 : Math.round((dayNum(first.start) - dayNum(today)) / 86400000) } : null;
  const coupon = list.find((d) => d.start <= today && d.name.includes("領券")) ?? null;
  const dataDate = days.map((d) => d.dataDate).sort()[0] ?? null;
  return { list, next, coupon, dataDate };
}
