// 商家攻略頁資料模型：純函式（不碰 fs、DOM），瀏覽器與 Node 共用。
// 數字全由引擎 recommend() 算出，這裡只整理成畫面要的欄位。
import { recommend } from "../engine/index.mjs";
import { buildResultList, needText, planItem, isPlanDup, GATED_TAGS } from "../ui/result-list.mjs";
import { conditionKind, visibleCondition } from "../ui/condition-kind.mjs";
import { rewardUnitOf, rateUnitText, gainText } from "../ui/reward-text.mjs";
import { shortBankName } from "../ui/bank-name.mjs";
import { bankColor, bankColorOrder } from "../ui/card-color.mjs";

const TOP = 10;
const KIND = { optional: "可選", downgrade: "會變少", exclude: "不含" };

/**
 * @param {object} data loadAllData() 的結果
 * @param {{merchantId: string, today: string, amount?: number}} opts
 * @returns 找不到商家或比對不到該商家時回傳 null
 */
export function buildGuideModel(data, { merchantId, today, amount = 3000 }) {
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
      cardName: rec.cardName,
      bank: shortBankName(bankName.get(rec.bankId) || rec.bankId),
      color: bankColor(rec.bankId, order),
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
