// 內容換了時的進場動畫（DESIGN.md「第 1 名換人動畫」同一套）：從上方落下 8px＋淡入，樣式在 guide.css 的 .drop-in。
// 重播要先拿掉 class、強制 reflow 再加回去；prefers-reduced-motion 由 CSS 關掉。
export function dropIn(node) {
  node.classList.remove("drop-in");
  void node.offsetWidth;
  node.classList.add("drop-in");
}
