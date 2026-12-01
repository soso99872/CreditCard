// 蝦皮省錢攻略頁瀏覽器端：用使用者當天日期重算（過期的省錢日不顯示，AC-04）後重畫 <main>。
// 資料載入失敗就保留建置時的靜態內容。
import { loadAllData } from "../engine/index.mjs";
import { localToday } from "../ui/date.mjs";
import { getSafeLocalStorage, loadMyCardIds } from "../ui/storage.mjs";
import { latestCheckedAt, checkedAtBadge } from "../ui/footer.mjs";
import { buildGuideModel, buildSavingsModel } from "./model.mjs";
import { renderGuideMain } from "./render.mjs";

const root = document.querySelector(".guide");
const main = document.getElementById("guide-main");

// 頁首「我的卡」張數徽章與核對日：寫法同我的卡頁（src/mycards/page.mjs），三頁導覽看起來一致
function updateNav(data, today) {
  const count = loadMyCardIds(getSafeLocalStorage()).filter((id) => data.cards.some((c) => c.id === id)).length;
  const badge = document.getElementById("toolbar-my-cards-count");
  badge.textContent = String(count);
  badge.hidden = count === 0;
  const checked = document.getElementById("checked-at");
  const b = checkedAtBadge(latestCheckedAt(data.cards), today);
  checked.hidden = !b;
  checked.textContent = b ? b.text : "";
  checked.dataset.level = b ? b.level : "";
}

async function start() {
  try {
    const today = localToday();
    const [data, days] = await Promise.all([
      loadAllData({ baseUrl: "/data/" }),
      fetch("/data/savings-days.json").then((r) => (r.ok ? r.json() : Promise.reject(new Error(`savings-days ${r.status}`)))),
    ]);
    updateNav(data, today);
    const model = buildGuideModel(data, { merchantId: root.dataset.merchant, today });
    if (!model) return;
    const name = data.merchants.find((m) => m.id === root.dataset.merchant).aliases?.[0] || model.merchant;
    // ui-lint-allow inner-html: renderGuideMain 的每個資料欄位都經 esc() 跳脫；建置時與瀏覽器共用同一份模板，改 DOM 寫法就得維護兩份畫面
    main.innerHTML = renderGuideMain(model, buildSavingsModel(days, today), { name });
  } catch (err) {
    console.warn("攻略頁資料載入失敗，保留建置時的內容", err);
  }
}

start();
