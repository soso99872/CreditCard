// 三個入口（找卡／攻略／我的卡）共用的頁首導覽（sprint 014 T01，方向 N1）。
// index.html 是靜態檔，頁首直接寫死；test/ui-site-nav.test.mjs 確認兩邊結構一致。
// 攻略頁建置（T04）與我的卡頁（T03）呼叫這支函式，目前頁帶 aria-current="page"。

export const NAV_URLS = { home: "/", guide: "/guide/shopee/", myCards: "/my-cards/" };

const ICONS = {
  home: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/></svg>',
  guide: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h6a2 2 0 0 1 2 2v12a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v12a2 2 0 0 1 2-2h6z"/></svg>',
  myCards: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18"/></svg>',
};

const LABELS = { home: "找卡", guide: "攻略", myCards: "我的卡" };

/**
 * @param {{ current: "home" | "guide" | "myCards", urls?: typeof NAV_URLS, live?: boolean }} opts
 *   live：找卡頁用，多放「我的卡張數徽章」與「資料核對日」兩個由 app.mjs 更新的位置
 * @returns {string} <header> HTML（內容都是固定文字，不含使用者資料）
 */
export function renderSiteNav({ current, urls = NAV_URLS, live = false }) {
  const link = (key) => {
    const aria = key === current ? ' aria-current="page"' : "";
    const badge = live && key === "myCards" ? ' <span id="toolbar-my-cards-count" class="badge num" hidden>0</span>' : "";
    return `<a href="${urls[key]}"${aria}>${ICONS[key]}${LABELS[key]}${badge}</a>`;
  };
  const checked = live ? '<span id="checked-at" class="num" hidden></span>' : "";
  return (
    '<header class="app-header site-nav">' +
    `<a class="brand-name" href="${urls.home}">刷哪張</a>` +
    `<nav class="site-nav-tabs" aria-label="主選單">${link("home")}${link("guide")}${link("myCards")}</nav>` +
    checked +
    "</header>"
  );
}
