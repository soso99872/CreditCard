// 成功提示（toast）：畫面底部一句短話，不擋操作、幾秒後自己消失；可帶一個動作鈕（刪卡的「復原」）。
// 同時只留一則，新的蓋掉舊的。進出場動畫在 nav.css .toast（減少動態效果時只淡入淡出）。

let current = null;

/**
 * @param {string} text 提示文字
 * @param {{ action?: string, onAction?: () => void, ms?: number }} [opts] action＋onAction：帶一顆鈕（點了就收起）；ms：停留毫秒，預設 2500，有動作鈕 5000
 */
export function showToast(text, { action, onAction, ms } = {}) {
  current?.dismiss(true);
  const el = document.createElement("div");
  el.className = "toast";
  el.setAttribute("role", "status");
  const msg = document.createElement("span");
  msg.textContent = text;
  el.append(msg);
  if (action) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "toast-act";
    btn.textContent = action;
    btn.addEventListener("click", () => {
      dismiss();
      onAction?.();
    });
    el.append(btn);
  }
  // 開著的 <dialog> 在頂層，toast 要掛在它裡面才不會被背景蓋住
  (document.querySelector("dialog[open]") || document.body).append(el);
  requestAnimationFrame(() => el.classList.add("is-in"));
  let timer = setTimeout(() => dismiss(), ms ?? (action ? 5000 : 2500));
  // 滑鼠停在上面或鍵盤聚焦時不倒數，來得及按「復原」
  const pause = () => clearTimeout(timer);
  const resume = () => { clearTimeout(timer); timer = setTimeout(() => dismiss(), 2500); };
  el.addEventListener("pointerenter", pause);
  el.addEventListener("pointerleave", resume);
  el.addEventListener("focusin", pause);
  el.addEventListener("focusout", resume);
  function dismiss(now) {
    clearTimeout(timer);
    if (current === handle) current = null;
    if (now) return el.remove();
    el.classList.remove("is-in");
    setTimeout(() => el.remove(), 200);
  }
  const handle = { dismiss };
  current = handle;
  return handle;
}
