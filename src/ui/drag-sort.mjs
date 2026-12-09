// 拖曳排序：抓住列上的把手拖，其他列即時讓位，放開才換順序（onDrop 交給呼叫端改名單、重畫）。
// 滑鼠按下就拖；手指要長按 250ms 才拖（短按、滑動照常捲動）。拖的那列 1:1 跟手，只在上下範圍內。
// 鍵盤與螢幕報讀用原本的 ↑↓ 鈕，這裡不處理。減少動態效果時讓位不做過場。

const HOLD_MS = 250;
const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * @param {HTMLElement} list 清單（<ol>），子元素是可拖的列；重畫清單內容不用重綁
 * @param {{ handle: string, onDrop: (from: number, to: number) => void }} opts handle：把手選擇器
 */
export function enableDragSort(list, { handle, onDrop }) {
  let drag = null;

  list.addEventListener("pointerdown", (e) => {
    const grip = e.target.closest(handle);
    if (!grip || drag || e.button > 0) return;
    const row = grip.closest("li");
    const rows = [...list.children];
    const from = rows.indexOf(row);
    if (from < 0 || rows.length < 2) return;
    const start = () => {
      const boxes = rows.map((r) => r.getBoundingClientRect());
      drag = { row, rows, boxes, from, to: from, y0: e.clientY, id: e.pointerId };
      try { grip.setPointerCapture(e.pointerId); } catch {} // 合成事件沒有真的指標時會丟錯，不影響拖曳
      row.classList.add("is-dragging");
      list.classList.add("is-sorting");
      navigator.vibrate?.(10);
    };
    if (e.pointerType === "mouse") {
      e.preventDefault();
      start();
      return;
    }
    // 手指：長按才開始；按住期間移太多（在捲動）就取消
    const timer = setTimeout(start, HOLD_MS);
    const cancel = (ev) => {
      if (ev.type === "pointermove" && Math.abs(ev.clientY - e.clientY) < 8) return;
      clearTimeout(timer);
      grip.removeEventListener("pointermove", cancel);
      grip.removeEventListener("pointerup", cancel);
      grip.removeEventListener("pointercancel", cancel);
    };
    grip.addEventListener("pointermove", cancel);
    grip.addEventListener("pointerup", cancel);
    grip.addEventListener("pointercancel", cancel);
  });

  list.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    e.preventDefault();
    const { boxes, from, row, rows } = drag;
    const top = boxes[0].top - boxes[from].top;
    const bottom = boxes.at(-1).bottom - boxes[from].bottom;
    const dy = Math.max(top, Math.min(bottom, e.clientY - drag.y0));
    row.style.transform = `translateY(${dy}px)`;
    const mid = boxes[from].top + boxes[from].height / 2 + dy;
    // 落點＝拖的那列中心已經越過幾列別人的中心
    const to = boxes.filter((b, i) => i !== from && mid > b.top + b.height / 2).length;
    drag.to = to;
    const h = boxes[from].height + (boxes[1].top - boxes[0].bottom);
    rows.forEach((r, i) => {
      if (r === row) return;
      const shift = from < to && i > from && i <= to ? -h : from > to && i < from && i >= to ? h : 0;
      r.style.transition = reduced() ? "" : "transform 0.18s cubic-bezier(0.23, 1, 0.32, 1)";
      r.style.transform = shift ? `translateY(${shift}px)` : "";
    });
  });

  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { from, to, rows } = drag;
    drag = null;
    list.classList.remove("is-sorting");
    rows.forEach((r) => {
      r.classList.remove("is-dragging");
      r.style.transform = r.style.transition = "";
    });
    if (to !== from && e.type === "pointerup") onDrop(from, to);
  };
  list.addEventListener("pointerup", end);
  list.addEventListener("pointercancel", end);
}

/** 第 from 個搬到第 to 個（其他依序遞補）。 */
export function moveTo(list, from, to) {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}
