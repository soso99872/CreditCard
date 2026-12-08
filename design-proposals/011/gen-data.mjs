// sprint 011 T01 方向圖資料：跑一次正式引擎 recommend()（蝦皮、全部卡別、today 2026-11-30、NT$3,000），把輸出寫死進 data.js。
// 三個方向頁共用 data.js，只差排版。用法：node design-proposals/011/gen-data.mjs（在 products/cardpick 下）
import { readFile, writeFile } from "node:fs/promises";
import { loadAllData, recommend } from "../../src/engine/index.mjs";
import { buildResultList, needText, planItem, isPlanDup, GATED_TAGS } from "../../src/ui/result-list.mjs";
import { conditionKind, visibleCondition } from "../../src/ui/condition-kind.mjs";
import { rewardUnitOf, rateUnitText, gainText } from "../../src/ui/reward-text.mjs";
import { shortBankName } from "../../src/ui/bank-name.mjs";
import { bankColor, bankColorOrder } from "../../src/ui/card-color.mjs";

const TODAY = "2026-11-30";
const AMOUNT = 3000;
const root = new URL("../../data/", import.meta.url);
const fetchJson = async (u) => JSON.parse(await readFile(new URL(u, root), "utf8"));
const data = await loadAllData({ baseUrl: "", fetchJson });
const { match, recommendations } = recommend({ ...data, query: "蝦皮", cardIds: null, today: TODAY, amount: AMOUNT });

const bankName = new Map((data.issuers || []).map((b) => [b.id, b.name]));
const order = bankColorOrder(recommendations);
const KIND = { optional: "可選", downgrade: "會變少", exclude: "不含" };

function row(rec) {
  const card = data.cards.find((c) => c.id === rec.cardId);
  const rule = (card.rules || []).find((r) => r.rawReward === rec.rawReward && (r.plan || "") === (rec.plan || "") && r.rate === rec.rate);
  const u = rewardUnitOf(rec, card);
  const plan = planItem(rec);
  const notes = [
    ...(plan?.kind === "required" ? [plan] : []),
    ...rec.conditions.filter((t) => !isPlanDup(rec, t)).map(visibleCondition).filter(Boolean).map((text) => ({ kind: conditionKind(text), text })).filter((x) => x.kind !== "info" && x.kind !== "source"),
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
    validTo: rule?.validTo || null,
    gain: typeof rec.estimatedAmount === "number" ? gainText(rec.estimatedAmount, u) : null,
    capped: Boolean(rec.capped),
    checkedAt: rec.checkedAt,
  };
}

const TOP = 10; // 攻略頁只列前 10 名（開關開＝無腦刷前 10、關＝全部前 10）
const direct = buildResultList(recommendations, true).slice(0, TOP).map(row);
const all = buildResultList(recommendations, false).slice(0, TOP).map(row);
const shown = [...direct, ...all];
const updated = shown.map((r) => r.checkedAt).sort()[0];
const out = { merchant: match.merchantName, today: TODAY, amount: AMOUNT, updated, direct, all };
await writeFile(new URL("./data.js", import.meta.url),
  `// 由 gen-data.mjs 產生（recommend()：蝦皮、全部卡別、${TODAY}、NT$${AMOUNT}），請勿手改。\nexport const GUIDE = ${JSON.stringify(out, null, 1)};\n`);
console.log(match.type, match.merchantName, "direct", direct.length, "all", all.length, "updated", updated);
