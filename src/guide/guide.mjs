// 蝦皮省錢攻略頁瀏覽器端：用使用者當天日期重算（過期的省錢日不顯示，AC-04）後重畫 <main>。
// 資料載入失敗就保留建置時的靜態內容。
import { configure, getCardImages, getCatalog, getSavingsDays } from "../data/source.mjs";
import { userStore } from "../data/user-store.mjs";
import { localToday } from "../ui/date.mjs";
import { updateNav } from "./nav-live.mjs";
import { buildGuideModel, buildSavingsModel } from "./model.mjs";
import { renderGuideMain } from "./render.mjs";

const root = document.querySelector(".guide");
const main = document.getElementById("guide-main");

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
