// 辦卡入口（sprint 018 第 19 段，工作單 4e「連結統一經過一個轉址函式」）：全站的「到官網辦卡」都從這裡拿網址。
// 之後要換分潤連結、加來源標記，只改這支。網址只收銀行官方網域（scripts/validate.mjs 檢查 data/card-basics.json）。

/**
 * 這張卡的辦卡網址；沒有官網辦卡網址就回 null（畫面不放辦卡鈕）。
 * @param {{cards?: Array<{cardId: string, applyUrl?: string}>}} basics data/card-basics.json
 * @param {string} cardId
 * @param {string} from 從哪一頁點的（例如 "find"、"mycards"）；目前不改網址，留給之後記來源用
 * @returns {string | null}
 */
export function applyLink(basics, cardId, from) {
  const url = (basics?.cards || []).find((c) => c.cardId === cardId)?.applyUrl;
  return typeof url === "string" && url.startsWith("https://") ? url : null;
}
