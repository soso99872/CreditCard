// 單張卡面板的 360 度看卡（sprint 018 方向 1A）：手指／滑鼠上下左右拖著轉，放開彈回正面（或背面）；光澤跟著角度移動。
// 只動 transform；系統設「減少動態效果」時不能拖，只留「翻到背面」鈕（直接換面、不轉）。
// 卡背是統一的示意圖（磁條、簽名欄、銀行名），標「示意卡背」，不冒充真的卡背。
import { reducedMotion } from "./motion.mjs";

const DEG_PER_PX = 0.6; // 拖 300px 約轉半圈
const MAX_TILT = 40; // 上下最多傾 40 度，免得翻過頭看到上下顛倒

/** 拖了 dx、dy 像素後的角度。base 是放手後要回到的面（0 正面、180 背面）。 */
export function dragAngles(dx, dy, base = 0) {
  const ry = base + dx * DEG_PER_PX;
  const rx = Math.max(-MAX_TILT, Math.min(MAX_TILT, -dy * DEG_PER_PX));
  return { rx, ry };
}

/** 光澤位置（卡片寬、高的倍數，相對中心）：靜止時在左上角，左右轉時跟著橫掃、上下傾時跟著上下移。 */
export function glareOffset({ rx, ry }) {
  const s = Math.sin((ry * Math.PI) / 180);
  return { x: s * 0.8 - 0.3, y: (rx / MAX_TILT - 0.6) * 0.5 };
}

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

/** 回傳 [舞台, 下面那一列]；front 是卡面元素。 */
export function cardFlipEls(front, bank) {
  const stage = el("div", "flip-stage");
  const card = el("div", "flip-card");
  const frontSide = el("div", "flip-side flip-front");
  const glare = el("div", "flip-glare");
  frontSide.append(front, glare);
  const back = el("div", "flip-side flip-back");
  back.setAttribute("aria-hidden", "true");
  back.append(el("div", "flip-stripe"), el("div", "flip-sign"), el("div", "flip-bank", bank), el("div", "flip-demo", "示意卡背"));
  card.append(frontSide, back);
  stage.append(card);

  const bar = el("div", "flip-bar");
  const still = reducedMotion();
  if (!still) bar.append(el("p", "flip-hint", "用手指拖著轉，放開會轉回來"));
  const btn = el("button", "flip-btn", "翻到背面");
  btn.type = "button";
  bar.append(btn);

  let base = 0;
  const show = ({ rx, ry }, moving) => {
    card.classList.toggle("is-dragging", moving);
    card.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg)`;
    const g = glareOffset({ rx, ry });
    glare.style.transform = `translate(${g.x * 50}%, ${g.y * 50}%)`; // 光澤層是卡片的 2 倍大，所以 ×50%
  };
  const settle = () => {
    show({ rx: 0, ry: base }, false);
    card.classList.toggle("is-back", base === 180);
    btn.textContent = base === 180 ? "翻回正面" : "翻到背面";
  };
  btn.addEventListener("click", () => {
    base = base === 180 ? 0 : 180;
    settle();
  });

  if (!still) {
    stage.classList.add("can-drag");
    stage.addEventListener("dragstart", (e) => e.preventDefault()); // 卡面是 <img>，不擋會被當成拖圖片而中斷
    let start = null;
    let frame = 0;
    stage.addEventListener("pointerdown", (e) => {
      if (e.button > 0) return;
      start = { x: e.clientX, y: e.clientY, id: e.pointerId };
      stage.setPointerCapture(e.pointerId);
    });
    stage.addEventListener("pointermove", (e) => {
      if (!start || e.pointerId !== start.id) return;
      const a = dragAngles(e.clientX - start.x, e.clientY - start.y, base);
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => show(a, true));
    });
    const end = (e) => {
      if (!start || e.pointerId !== start.id) return;
      start = null;
      cancelAnimationFrame(frame);
      settle();
    };
    stage.addEventListener("pointerup", end);
    stage.addEventListener("pointercancel", end);
  }
  settle();
  return [stage, bar];
}
