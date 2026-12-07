// 選卡面、選卡組織（sprint 018 第 19 段，老闆 2026-12-07 選方向 B）：使用者選的是「自己手上那一張」。
// 卡面與卡組織是兩個分開的選項：有多款卡面才問卡面，有多個卡組織才問卡組織；卡面全都綁卡組織（例如 CUBE）就只問卡面。
// 純函式，畫面接線在 mycards/page.mjs；選擇存 cardpick:card-choice（src/data/storage.mjs）。

export const NETWORK_NAMES = { visa: "Visa", mastercard: "Mastercard", jcb: "JCB", amex: "American Express", unionpay: "銀聯" };

/**
 * 這張卡加卡時要多問哪幾步。
 * @param {{id: string, networks?: string[]}} card
 * @param {{items?: Array<{cardId: string, faces?: Array<{id: string, name: string, file: string, network?: string}>}>}} images
 * @returns {{faces: object[] | null, networks: string[] | null}} 不用問的那項是 null；兩個都 null 就跟以前一樣直接加
 */
export function choiceOptions(card, images) {
  const item = (images?.items || []).find((i) => i.cardId === card.id);
  const faces = item?.faces?.length > 1 ? item.faces : null;
  const bound = faces?.every((f) => f.network);
  const networks = !bound && (card.networks || []).length > 1 ? card.networks : null;
  return { faces, networks };
}

/** 選了某款卡面要存的內容：卡面綁卡組織就一起帶出卡組織。 */
export function facePatch(face) {
  return face.network ? { face: face.id, network: face.network } : { face: face.id };
}

/**
 * 只留「我的卡」裡那幾張的卡組織選擇（移除過的卡不影響推薦），給引擎的 networkChoice。
 * @param {Record<string, {network?: string}>} choices
 * @param {string[]} heldIds
 */
export function heldNetworkChoice(choices, heldIds) {
  const out = {};
  for (const id of heldIds) if (choices[id]?.network) out[id] = choices[id].network;
  return out;
}
