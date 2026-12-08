// 018 v7 看卡彈窗方向圖共用：國泰 CUBE 的內容（年費、權益、方案只用官網原文，見 sprints/018-cardpick-new-layout/card-basics-raw.md）
// 回饋數字來自 gen-data.mjs 產出的 data.json（由 shoot.mjs 塞進 V7）；STATE：browse＝沒持有、從找卡點開；own＝已持有、從我的卡點開
const V = V7, OWN = STATE === "own";
const FACES = [
  { id: "visa", name: "Visa 御璽", file: "cathay-cube.webp" },
  { id: "mastercard", name: "Mastercard 鈦金", file: "cathay-cube--mastercard.webp" },
  { id: "jcb", name: "JCB 晶緻", file: "cathay-cube--jcb.webp" },
];
const FACE = OWN ? FACES[2] : FACES[0]; // 已持有示範：使用者選了 JCB
const img = (f, cls = "") => `<img class="v7-face ${cls}" src="/data/card-images/${f.file}" alt="CUBE 信用卡 ${f.name} 卡面" width="320" height="202">`;
const nt = (n) => "NT$" + n.toLocaleString("en-US");
// 在哪裡最好用：常去的店裡 CUBE 2% 以上的（切方案就拿得到的那一級）
const best = V.stores.filter((s) => s.cube && s.cube.rate >= 2).sort((a, b) => b.cube.rate - a.cube.rate);
const gain = V.stores.filter((s) => s.cube && s.held && s.cube.est > s.held.est);
const monthly = gain.reduce((t, s) => t + s.cube.est - s.held.est, 0);
const planOf = (s) => s.cube.plan.replace(/ Level 1$/, "");
const bestRows = best.map((s) => {
  const better = s.held && s.held.rate > s.cube.rate;
  return `<li><b>${s.store}</b><span class="v7-plan">切「${planOf(s)}」</span><strong class="num">${s.cube.rate}%</strong>${better ? `<small class="v7-hint">你的${s.held.cardName} ${s.held.rate}% 更好</small>` : ""}</li>`;
}).join("");
const worth = OWN ? "" : `
  <div class="v7-worth">
    <p class="v7-worth-big">加辦這張，一年約多拿 <strong class="num">${nt(monthly * 12)}</strong></p>
    <p class="v7-worth-how">照你常去的店估：每間每月刷 ${nt(V.monthly)}，跟你現有的富邦 J 卡、玉山 Unicard 比，多在${gain.map((s) => s.store).join("、")}。要在${[...new Set(gain.map(planOf))].join("、")}之間切方案。</p>
  </div>`;
const choice = OWN ? `
  <div class="v7-choice"><span>JCB 晶緻</span><button class="v7-link" type="button">換卡面</button></div>` : "";
const overview = `
  <ul class="v7-kv">
    <li><span>一般消費</span><b class="num">0.3%</b></li>
    <li><span>切方案指定通路</span><b class="num">2%～3.3%</b></li>
    <li><span>慶生月指定店家</span><b class="num">10%</b></li>
  </ul>
  <p class="v7-note">回饋是小樹點(信用卡)，1 點＝1 元。2%～3.3% 依 Level 1～3：Level 2 要本行帳戶自動扣繳或 CUBE App 繳卡費。</p>`;
const plans = `
  <p class="v7-quote">「玩數位 | 樂饗購 | 趣旅行 | 集精選 | 慶生月 等精選權益方案，每日切換自由選！」</p>
  <p class="v7-quote">「方案每正卡人每日限變更一次」</p>
  <p class="v7-note">切到「固定回饋」後，到 2026/12/31 不能再切回其他方案。</p>`;
const fee = `
  <ul class="v7-kv">
    <li><span>年費</span><b>首年免年費，次年起 NT$1,800</b></li>
    <li><span>免年費（符合任一）</span><b>申辦電子帳單／正卡年消費 12 次以上／正、附卡年消費達 18 萬以上</b></li>
    <li><span>申辦條件</span><b>年薪 20 萬元，成年人可申請正卡</b></li>
  </ul>`;
const perks = `
  <ul class="v7-list">
    <li>旅遊不便險、旅行平安險（3,500 萬死傷、100 萬醫療）</li>
    <li>可搭配悠遊卡或 icash 卡</li>
  </ul>`;
const steps = `<div class="v7-steps"><button class="v7-link" type="button">‹ 上一張</button><button class="v7-link" type="button">下一張 ›</button></div>`;
const cta = OWN
  ? `<button class="v7-remove v7-link" type="button">從我的卡移除</button>`
  : `<a class="btn btn-primary v7-apply" href="#">到國泰世華官網辦卡</a><p class="v7-small">會開新分頁到銀行官網，刷哪張不收你的資料。</p>`;
// 背景頁變暗，掛上方向自己的版面
const mount = (css, html) => {
  for (const d of document.querySelectorAll("dialog[open]")) d.close();
  const box = document.createElement("div");
  box.id = "v7";
  box.innerHTML = `<style>
    #v7{position:fixed;inset:0;z-index:1000;font-family:var(--font);color:var(--text)}
    #v7 .v7-scrim{position:absolute;inset:0;background:var(--scrim)}
    #v7 .num{font-variant-numeric:tabular-nums}
    #v7 .v7-face{display:block;width:100%;height:auto;aspect-ratio:1.586;border-radius:10px;object-fit:cover;box-shadow:var(--shadow-card)}
    #v7 h2{margin:0;font-size:var(--fs-h3);line-height:1.3}
    #v7 h3{margin:0 0 8px;font-size:var(--fs-small);color:var(--text-2);font-weight:700}
    #v7 .v7-bank{margin:2px 0 0;color:var(--text-2);font-size:var(--fs-small)}
    #v7 .v7-worth{background:#e8f3ec;border-radius:12px;padding:12px 14px}
    #v7 .v7-worth-big{margin:0;font-weight:700}
    #v7 .v7-worth-big strong{color:var(--gain);font-size:1.375rem}
    #v7 .v7-worth-how{margin:4px 0 0;font-size:var(--fs-caption);color:var(--text-2);line-height:1.6}
    #v7 .v7-best{list-style:none;margin:0;padding:0}
    #v7 .v7-best li{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"s r" "p r" "h h";column-gap:12px;padding:10px 0;border-top:1px solid var(--hairline)}
    #v7 .v7-best li:first-child{border-top:0}
    #v7 .v7-best b{grid-area:s}
    #v7 .v7-best .v7-plan{grid-area:p;font-size:var(--fs-caption);color:var(--text-3)}
    #v7 .v7-best strong{grid-area:r;align-self:center;color:var(--gain);font-size:1.25rem}
    #v7 .v7-hint{grid-area:h;font-size:var(--fs-caption);color:var(--warn)}
    #v7 .v7-kv{list-style:none;margin:0;padding:0;display:grid;gap:8px}
    #v7 .v7-kv li{display:grid;grid-template-columns:9.5em minmax(0,1fr);gap:12px;font-size:var(--fs-small)}
    #v7 .v7-kv span{color:var(--text-2)}
    #v7 .v7-kv b{font-weight:600}
    #v7 .v7-list{margin:0;padding-left:1.2em;font-size:var(--fs-small);line-height:1.7}
    #v7 .v7-note,#v7 .v7-small{margin:8px 0 0;font-size:var(--fs-caption);color:var(--text-3);line-height:1.6}
    #v7 .v7-quote{margin:0 0 6px;font-size:var(--fs-small);line-height:1.6}
    #v7 details{border-top:1px solid var(--hairline);padding:12px 0}
    #v7 summary{cursor:pointer;font-weight:700;font-size:var(--fs-small);min-height:24px}
    #v7 details[open] summary{margin-bottom:8px}
    #v7 .v7-choice{display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:var(--fs-small);color:var(--text-2)}
    #v7 .v7-link{background:none;border:0;padding:8px 0;min-height:44px;color:var(--brand);font:inherit;font-weight:600;cursor:pointer}
    #v7 .v7-steps{display:flex;justify-content:space-between}
    #v7 .v7-remove{color:var(--text-3);font-weight:400;text-decoration:underline}
    #v7 .v7-apply{display:flex;align-items:center;justify-content:center;min-height:48px;width:100%;text-decoration:none}
    #v7 .v7-close{position:absolute;width:44px;height:44px;border:0;border-radius:50%;background:var(--sunken);font-size:20px;cursor:pointer;color:var(--text)}
    #v7 *::-webkit-scrollbar{display:none}#v7 *{scrollbar-width:none}
    ${css}</style><div class="v7-scrim"></div>${html}`;
  document.body.append(box);
  document.body.style.overflow = "hidden";
  return { w: innerWidth, monthly, best: best.map((s) => s.store), gain: gain.map((s) => s.store) };
};
