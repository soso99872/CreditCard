// 四個入口（熟門熟路／找卡／我的卡／攻略）共用的導覽（sprint 018，設計圖 design-proposals/018-v3/）。
// 手機：品牌列在上（右側 ☰＋附近的店）、四個分頁固定在底部；電腦（≥900）：白色頁首列，品牌靠左、四個文字連結置中、右側按鈕（nav.css）。
// index.html 是靜態檔，頁首直接寫死；test/ui-site-nav.test.mjs 確認兩邊結構一致。

export const NAV_URLS = { home: "/", find: "/?find=1", myCards: "/my-cards/", guide: "/guide/" };

const ICONS = {
  home: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/></svg>',
  find: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/></svg>',
  myCards: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18"/></svg>',
  guide: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 6h14M5 12h14M5 18h14"/></svg>',
};

const LABELS = { home: "熟門熟路", find: "找卡", myCards: "我的卡", guide: "攻略" };

/**
 * @param {{ current: "home" | "find" | "guide" | "myCards", urls?: typeof NAV_URLS, live?: boolean }} opts
 *   live：多放「我的卡張數徽章」，由 app.mjs／nav-live.mjs 更新
 *   nearby：首頁用，右上多一顆「附近的店」按鈕（app.mjs 綁事件）
 * @returns {string} <header> HTML（內容都是固定文字，不含使用者資料）
 */
export function renderSiteNav({ current, urls = NAV_URLS, live = false, nearby = false }) {
  const link = (key) => {
    const aria = key === current ? ' aria-current="page"' : "";
    const badge = live && key === "myCards" ? ' <span id="toolbar-my-cards-count" class="badge num" hidden>0</span>' : "";
    return `<a href="${urls[key]}" data-tab="${key}"${aria}>${ICONS[key]}<span>${LABELS[key]}</span>${badge}</a>`;
  };
  const round = nearby
    ?'<button id="nearby-btn" type="button" class="nav-round" aria-haspopup="dialog" aria-label="附近的店"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="3"/></svg></button>'
    : "";
  // 手機版右上 ☰：展開同樣四個入口（底部分頁列的捷徑），電腦版隱藏
  const menu =
    '<details class="nav-menu"><summary class="nav-round" aria-label="選單"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M5 12h14M5 17h14"/></svg></summary>' +
    `<div class="nav-menu-list">${["home", "find", "myCards", "guide"].map((k) => `<a href="${urls[k]}">${LABELS[k]}</a>`).join("")}</div></details>`;
  return (
    '<header class="app-header site-nav">' +
    `<a class="brand-name" href="${urls.home}"><img class="brand-mark" src="/illustrations/cat-head.webp" width="96" height="96" alt="" />卡划算<span class="brand-tag">信用卡消費推薦</span></a>` +
    `<nav class="site-nav-tabs" aria-label="主選單">${link("home")}${link("find")}${link("myCards")}${link("guide")}</nav>` +
    `<div class="nav-end">${menu}${round}</div>` +
    "</header>"
  );
}
