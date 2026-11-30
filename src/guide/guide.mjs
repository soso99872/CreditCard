// 商家攻略頁瀏覽器端：用使用者當天日期重算（過期活動不顯示，AC-04），「只看無腦刷」開關切換重畫。
// 資料載入失敗就保留建置時的靜態內容，開關維持停用。
import { loadAllData } from "../engine/index.mjs";
import { localToday } from "../ui/date.mjs";
import { loadOnlyDirect, saveOnlyDirect } from "../ui/storage.mjs";
import { buildGuideModel } from "./model.mjs";
import { renderResult, leadText } from "./render.mjs";

const root = document.querySelector(".guide");
const result = document.getElementById("guide-result");
const toggle = document.getElementById("only-direct");
const lead = document.getElementById("guide-lead");

function paint(model, onlyDirect, animate) {
  const before = result.querySelector(".answer-name")?.textContent;
  // ui-lint-allow inner-html: renderResult 的每個資料欄位都經 esc() 跳脫；建置時與瀏覽器共用同一份模板，改 DOM 寫法就得維護兩份畫面
  result.innerHTML = renderResult(model, onlyDirect);
  lead.textContent = leadText(onlyDirect);
  if (!animate) return;
  // 第 1 名換人才播落下動畫；比較表一列列滑上來，說明「清單換了」（styles.css .answer-main.is-fresh、.stack.is-in）
  const main = result.querySelector(".answer-main");
  if (main && main.querySelector(".answer-name").textContent !== before) main.classList.add("is-fresh");
  const stack = result.querySelector(".stack");
  if (!stack) return;
  stack.classList.remove("is-in", "dealt");
  requestAnimationFrame(() => {
    stack.classList.add("is-in");
    setTimeout(() => stack.classList.add("dealt"), Math.min(stack.children.length, 8) * 30 + 400);
  });
}

async function start() {
  let model;
  try {
    const data = await loadAllData({ baseUrl: "/data/" });
    model = buildGuideModel(data, { merchantId: root.dataset.merchant, today: localToday() });
  } catch (err) {
    console.warn("攻略頁資料載入失敗，保留建置時的內容", err);
  }
  if (!model) return; // 開關維持停用：沒有重算後的資料就不切，避免切出跟靜態內容對不上的畫面
  document.getElementById("guide-updated").textContent = `資料更新：${model.updated ?? model.today}`;
  toggle.checked = loadOnlyDirect(globalThis.localStorage) ?? true;
  toggle.disabled = false;
  paint(model, toggle.checked, false);
  toggle.addEventListener("change", () => {
    saveOnlyDirect(globalThis.localStorage, toggle.checked);
    paint(model, toggle.checked, true);
  });
}

start();
