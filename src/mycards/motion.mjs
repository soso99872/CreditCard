// 「我的卡」頁動畫（sprint 016 T03）：進頁疊牌攤開、加卡抽卡翻面、面板上一張／下一張的短轉場。
// 只動 transform、opacity（WAAPI）；系統設「減少動態效果」時一律不播。播放中點畫面、按鍵、滾輪就直接結束（卡都回到格子上、沒有殘留樣式）。
const EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)";
const EASE_IN_OUT = "cubic-bezier(0.77, 0, 0.175, 1)";
const INTRO_KEY = "cardpick:mycards-intro-played"; // sessionStorage：同一個分頁只播第一次
const INTRO_STAGGER_MAX = 12; // 前 12 張錯開，其餘直接出現
const DRAW_MS = 1000; // 抽卡全長（≤ 1.2 秒，量到移除畫面約 1.1 秒）

export const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

let running = null; // 目前播放中的動畫收尾函式；同時只會有一組
export function endMotion() {
  const end = running;
  running = null;
  end?.();
}

function start(anims, cleanup) {
  endMotion();
  const end = () => {
    for (const a of anims) a.cancel();
    cleanup?.();
    for (const ev of ["pointerdown", "keydown", "wheel"]) document.removeEventListener(ev, endMotion, true);
  };
  running = end;
  for (const ev of ["pointerdown", "keydown", "wheel"]) document.addEventListener(ev, endMotion, true);
  Promise.all(anims.map((a) => a.finished.catch(() => {}))).then(() => running === end && endMotion());
}

const center = (r) => [r.left + r.width / 2, r.top + r.height / 2];

/** 進頁：同分頁第一次、有卡才播。卡先疊在第一格，再依序攤到各自位置。回傳有沒有播。 */
export function playIntro(items) {
  if (items.length === 0 || reducedMotion()) return false;
  try {
    if (sessionStorage.getItem(INTRO_KEY)) return false;
    sessionStorage.setItem(INTRO_KEY, "1");
  } catch {
    return false; // 讀不了 sessionStorage 就不播，免得每次進頁都播
  }
  const [x0, y0] = center(items[0].getBoundingClientRect());
  const anims = items.slice(0, INTRO_STAGGER_MAX).map((li, i) => {
    const [x, y] = center(li.getBoundingClientRect());
    const from = `translate(${x0 - x}px, ${y0 - y}px) scale(0.9)`;
    return li.animate(
      [{ transform: from, opacity: 0 }, { transform: from, opacity: 1, offset: 0.2 }, { transform: "none", opacity: 1 }],
      { duration: 460, delay: i * 40, easing: EASE_OUT, fill: "backwards" } // 最後一張 11×40+460 = 900ms
    );
  });
  start(anims);
  return true;
}

/** 其他卡讓位（FLIP）：before 是加卡前每張卡的位置（{id → rect}），位置變了的從舊位置滑到新位置。 */
function flip(list, before) {
  const anims = [];
  for (const li of list.children) {
    const old = before.get(li.firstChild?.dataset.cardId);
    if (!old) continue;
    const now = li.getBoundingClientRect();
    const dx = old.left - now.left;
    const dy = old.top - now.top;
    if (dx || dy) anims.push(li.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: 300, easing: EASE_OUT }));
  }
  return anims;
}

export const measure = (list) => new Map([...list.children].map((li) => [li.firstChild?.dataset.cardId, li.getBoundingClientRect()]));

/**
 * 加卡：新卡背面在畫面中央出現 → 翻面（亮光掃過，樣式在 mycards.css）→ 飛到牆上位置。
 * li 是新卡在牆上的格子（已經畫好）；faceEl 是要翻出來的正面；before 是加卡前的位置。
 */
export function playDraw({ list, li, faceEl, before }) {
  if (reducedMotion()) return false;
  li.scrollIntoView({ block: "nearest" }); // 目標不在畫面內就先捲過去（瞬間），再量位置
  const slot = li.querySelector(".card-face").getBoundingClientRect();
  const over = document.createElement("div");
  over.className = "draw";
  over.setAttribute("aria-hidden", "true");
  const inner = document.createElement("div");
  inner.className = "draw-inner";
  const back = document.createElement("div");
  back.className = "draw-back";
  const front = document.createElement("div");
  front.className = "draw-front";
  front.append(faceEl);
  inner.append(back, front);
  over.append(inner);
  document.body.append(over);
  const [vx, vy] = [innerWidth / 2, innerHeight / 2];
  const [sx, sy] = center(slot);
  const size = over.getBoundingClientRect(); // 寬度由 CSS 決定（min(220px, 60vw)），位置固定在視窗中央
  const fly = `translate(${sx - vx}px, ${sy - vy}px) scale(${slot.width / size.width})`;
  li.style.opacity = "0"; // 空位先留著，疊牌飛到才現身
  const anims = [
    over.animate(
      [
        { transform: "scale(0.85)", opacity: 0 },
        { transform: "none", opacity: 1, offset: 0.2, easing: EASE_OUT },
        { transform: "none", opacity: 1, offset: 0.7, easing: EASE_IN_OUT },
        { transform: fly, opacity: 1 },
      ],
      { duration: DRAW_MS, fill: "forwards" }
    ),
    inner.animate([{ transform: "rotateY(0deg)" }, { transform: "rotateY(180deg)" }], { duration: 500, delay: 200, easing: EASE_IN_OUT, fill: "both" }),
    ...flip(list, before),
  ];
  start(anims, () => {
    over.remove();
    li.style.opacity = "";
  });
  return true;
}

/** 面板上一張／下一張：內容一起從該方向滑入、淡入（短轉場，不錯開）。dir：1＝下一張，-1＝上一張。 */
export function playSwap(els, dir) {
  if (reducedMotion()) return;
  for (const el of els) el.animate([{ transform: `translateX(${dir * 16}px)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 180, easing: EASE_OUT });
}
