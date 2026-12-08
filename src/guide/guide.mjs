// 蝦皮省錢攻略頁瀏覽器端：用使用者當天日期重算（過期的省錢日不顯示，AC-04）後重畫 <main>。
// 資料載入失敗就保留建置時的靜態內容。
import { configure, getCardBasics, getCardImages, getCatalog, getSavingsDays } from "../data/source.mjs";
import { userStore } from "../data/user-store.mjs";
import { localToday } from "../ui/date.mjs";
import { updateNav } from "./nav-live.mjs";
import { buildGuideModel, buildSavingsModel } from "./model.mjs";
import { renderGuideMain } from "./render.mjs";
import { openCardSheet, storeRows, yearWorth, worthText } from "../ui/card-sheet.mjs";
import { applyLink } from "../ui/apply-link.mjs";
import { cardFace, cardFaceEl } from "../ui/card-face.mjs";
import { bankColor, bankColorOrder } from "../ui/card-color.mjs";
import { resolveHomeStores } from "../ui/quick-picks.mjs";

const root = document.querySelector(".guide");
const main = document.getElementById("guide-main");

// 點文章裡的卡（第 3 步推薦卡、相關卡，data-card-id）開看卡彈窗；主內容會重畫，所以綁在 document。
// 攻略頁當沒持有開：已在我的卡裡的不放辦卡鈕、不算值多少（同找卡頁）。
function bindCardSheet(data, images, today) {
  const basicsP = getCardBasics().catch(() => ({ cards: [] }));
  const order = bankColorOrder(data.cards);
  const issuer = (id) => data.issuers.find((i) => i.id === id)?.name ?? id;
  document.addEventListener("click", async (e) => {
    const from = e.target.closest("[data-card-id]");
    const card = from && data.cards.find((c) => c.id === from.dataset.cardId);
    if (!card) return;
    const [basics, myAll, saved] = await Promise.all([basicsP, userStore.myCards.list(), userStore.prefs.get("homeStores").catch(() => null)]);
    const mine = myAll.filter((id) => data.cards.some((c) => c.id === id));
    const held = mine.includes(card.id);
    const stores = resolveHomeStores(data, saved);
    openCardSheet({
      card,
      today,
      categoryNames: Object.fromEntries(data.categories.map((c) => [c.id, c.name])),
      basics: basics.cards?.find((b) => b.cardId === card.id),
      applyUrl: held ? null : applyLink(basics, card.id, "guide"),
      faceEl: cardFaceEl(cardFace(card, { bankName: issuer(card.bankId), images, color: bankColor(card.bankId, order) }), { size: "sm" }),
      bankLine: issuer(card.bankId),
      worth: held ? "" : worthText(yearWorth(data, stores, card.id, mine, today)),
      stores: storeRows(data, stores, card.id, today),
      merchants: data.merchants,
      homeNames: stores.map((s) => s.name),
      owned: null,
      onClose: () => from.isConnected && from.focus(),
    });
  });
}

async function start() {
  try {
    const today = localToday();
    configure({ baseUrl: "/data/" });
    const [data, days, onlyDirect, images] = await Promise.all([
      getCatalog(),
      getSavingsDays(),
      userStore.prefs.get("onlyDirect").catch(() => null), // 找卡頁的「只看無腦刷」，第 3 步第一名跟著它（AC-04）
      getCardImages(),
    ]);
    await updateNav(data, today);
    bindCardSheet(data, images, today);
    const model = buildGuideModel(data, { merchantId: root.dataset.merchant, today, images });
    if (!model) return;
    const name = data.merchants.find((m) => m.id === root.dataset.merchant).aliases?.[0] || model.merchant;
    const meta = main.querySelector(".guide-meta")?.outerHTML ?? ""; // 建置時放在 h1 下面的種類與核對日，重畫時帶著走
    // ui-lint-allow inner-html: renderGuideMain 的每個資料欄位都經 esc() 跳脫；建置時與瀏覽器共用同一份模板，改 DOM 寫法就得維護兩份畫面
    main.innerHTML = renderGuideMain(model, buildSavingsModel(days, today), { name, coin: root.dataset.coin || null, meta, onlyDirect });
  } catch (err) {
    console.warn("攻略頁資料載入失敗，保留建置時的內容", err);
  }
}

start();
