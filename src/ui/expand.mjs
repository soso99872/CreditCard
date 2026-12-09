// 展開／收合的高度動畫：先量舊高度，做完 mutate（改 hidden、重畫清單）再量新高度，從舊高度順順長到新高度。
// 減少動態效果時直接換，不動畫。只動畫一次 height（清單很短，量一次版面可以接受）。

const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * @param {HTMLElement} el 高度會變的那個容器
 * @param {() => void} mutate 改內容的動作（同步）
 */
export function animateHeight(el, mutate) {
  if (reduced() || !el.animate) return mutate();
  const from = el.offsetHeight;
  mutate();
  const to = el.offsetHeight;
  if (from === to) return;
  el.animate([{ height: `${from}px`, overflow: "hidden" }, { height: `${to}px`, overflow: "hidden" }], {
    duration: Math.min(360, 180 + Math.abs(to - from) * 0.15),
    easing: "cubic-bezier(0.23, 1, 0.32, 1)",
  });
}
