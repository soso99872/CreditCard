// 「附近商家」全螢幕面板：按下才載入 Leaflet、OSM 圖磚與商家位置檔，頁面載入時不發任何地圖或 Overpass 請求（T18b）。
// 台灣境內先讀靜態商家檔（data/merchants-geo.json），沒有結果或在國外才問 Overpass（T21）。
// 純邏輯在 nearby-view.mjs、引擎在 engine/nearby.mjs；本檔只處理 DOM 與地圖。

import { buildMerchantIndex, parseNearby, decodeGeo, nearbyFromGeo, inTaiwan, MAX_RESULTS } from "../engine/index.mjs";
import { getGeo, getOsmCategories, getNearbyPlaces, MAP_TILES } from "../data/source.mjs";
import { GEO_DENIED_TITLE, GEO_DENIED_HELP, locate, onGranted } from "./geo.mjs";
import { DEFAULT_CENTER, SEARCH_RADIUS_M, distanceText, matchLabel, entryForItem, nearbyStatusText, noCoverageNote, BUSY_TEXT, ALL_FAILED_TEXT } from "./nearby-view.mjs";

const LEAFLET_JS = "vendor/leaflet/leaflet.js";
const LEAFLET_CSS = "vendor/leaflet/leaflet.css";
const STALE_DISTANCE_M = 60; // 地圖中心離上次查詢超過這個距離，「查這裡」就變成建議動作

let leafletPromise = null;

function loadLeaflet() {
  leafletPromise ??= new Promise((resolve, reject) => {
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = LEAFLET_CSS;
    const script = document.createElement("script");
    script.src = LEAFLET_JS;
    script.onload = () => resolve(window.L);
    script.onerror = () => reject(new Error("地圖元件載入失敗"));
    document.head.append(css, script);
  }).catch((err) => {
    leafletPromise = null; // 失敗後允許重試
    throw err;
  });
  return leafletPromise;
}

/**
 * @param {{
 *   getData: () => {merchants: object[], categories: object[]},
 *   generalId: string,
 *   onPick: (entry: {kind: string, id?: string, name: string}) => void,
 *   onSearchByName: () => void,
 *   bestFor: (entry: object) => object | null,
 *   myCardCount: () => number,
 *   isMine: () => boolean,
 *   setMine: (on: boolean) => void,
 *   buildFace: (rec: object) => HTMLElement,
 * }} options bestFor 跟結果頁同一套算法回第 1 名；isMine／setMine 是結果頁同一個「只看我的卡」
 * @returns {{open: () => void}}
 */
export function createNearbyPanel({ getData, generalId, onPick, onSearchByName, bestFor, myCardCount, isMine, setMine, buildFace }) {
  const $ = (id) => document.getElementById(id);
  const dialog = $("nearby-dialog");
  const statusEl = $("nearby-status");
  const searchBtn = $("nearby-search-btn");
  const listEl = $("nearby-list");
  const locateBtn = $("nearby-locate-btn");
  const filtersEl = $("nearby-filters");
  const mineBtn = $("nearby-mine-btn");
  const catsEl = $("nearby-cats");
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let map = null;
  let markers = null; // L.layerGroup：搜尋範圍圈＋各店標籤
  const pins = new Map(); // 店家 → 地圖上的標籤（L.marker）
  let shown = null; // 這次查到的店：{ origin, items, onMore }，篩選只在這批裡挑
  let activeCat = "all";
  const recs = new Map(); // 店家 → 第 1 名卡（切「只看我的卡」就清掉重算）
  let osmCategories = null;
  let geoPromise = null; // 商家位置檔；載入失敗就清掉，下次再試
  let lastOrigin = null;
  let lastViaOverpass = false; // 重試時沿用：按過「查更多」就再問 Overpass
  let retryMode = false;
  let token = 0; // 只接受最新一次查詢的結果
  let picked = false; // 使用者自己點了地圖或按「查這裡」：晚到的位置不再把地圖拉走
  let waiting = false; // 背景還在等位置（使用者還沒按同意）

  const categoryName = (id) => getData().categories.find((c) => c.id === id)?.name ?? id;
  const itemCat = ({ match }) => (match.type === "merchant" ? match.merchant.category : match.type === "category-guess" ? match.categoryId : generalId);

  function recFor(item) {
    if (!recs.has(item)) recs.set(item, bestFor(entryForItem(item, categoryName, generalId)));
    return recs.get(item);
  }

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    node.className = className;
    if (text != null) node.textContent = text;
    return node;
  };

  function setStatus(text) {
    statusEl.textContent = text;
  }

  function setRetry(on) {
    retryMode = on;
    searchBtn.textContent = on ? "重試" : "查這裡";
    searchBtn.classList.toggle("is-stale", on); // 失敗時「重試」是該按的主要動作
  }

  async function loadGeo() {
    geoPromise ??= getGeo()
      .then((geo) => ({ date: (geo.osmBase ?? geo.generated).slice(0, 10), places: decodeGeo(geo) }));
    try {
      return await geoPromise;
    } catch {
      geoPromise = null;
      return null;
    }
  }

  // 清單每間店直接寫第 1 名的回饋率和卡名（gemini-12-10/01），右邊小卡面；點了看那間店的完整排名
  function renderList(items, onMore) {
    listEl.replaceChildren();
    for (const item of items) {
      const rec = recFor(item);
      const button = el("button", "nearby-item");
      button.type = "button";
      const head = el("span", "nearby-item-head");
      head.append(el("span", "nearby-item-name", item.name), el("span", "nearby-item-dist num", ` · ${distanceText(item.distanceM)}`));
      button.append(head);
      if (rec) {
        const rate = el("span", "nearby-item-rate");
        rate.append(el("b", "num", rec.rateText), " 回饋");
        button.append(rate, el("span", "nearby-item-card", rec.cardName), buildFace(rec));
        button.setAttribute("aria-label", `${item.name}，${distanceText(item.distanceM)}，最划算 ${rec.cardName} ${rec.rateText}`);
      }
      // 不是商家庫比對到的（推測類別、查無對應）照舊說明是怎麼算的
      if (item.match.type !== "merchant" || !rec) button.append(el("span", `nearby-item-sub nearby-item-sub--${item.match.type}`, matchLabel(item, categoryName)));
      button.append(el("span", "nearby-item-more", "看全部卡 ›"));
      // 滑過或聚焦清單項目，地圖上那家店的標籤亮起來（縮成小點的也展開），對得上是哪一家
      const light = (on) => {
        const pin = pins.get(item);
        pin?.getElement()?.firstChild?.classList.toggle("is-lit", on);
        pin?.setZIndexOffset(on ? 1000 : 0);
      };
      button.addEventListener("pointerenter", () => light(true));
      button.addEventListener("pointerleave", () => light(false));
      button.addEventListener("focus", () => light(true));
      button.addEventListener("blur", () => light(false));
      button.addEventListener("click", () => {
        dialog.close();
        onPick(entryForItem(item, categoryName, generalId));
      });
      const li = document.createElement("li");
      li.appendChild(button);
      listEl.appendChild(li);
    }
    if (onMore) {
      const more = document.createElement("button");
      more.type = "button";
      more.className = "btn nearby-fallback-btn";
      more.textContent = "查更多店家（含小店）";
      more.addEventListener("click", onMore);
      const li = document.createElement("li");
      li.appendChild(more);
      listEl.appendChild(li);
    }
  }

  // 清單是空的時候（還沒查、查無、失敗）放一張說明卡；手機上改讓地圖長高（is-roomy），桌機留在右欄
  function renderEmpty(title, body, roomy = true, withSearchFallback = false) {
    listEl.replaceChildren();
    const li = document.createElement("li");
    li.className = "nearby-empty";
    const strong = document.createElement("strong");
    strong.textContent = title;
    const p = document.createElement("span");
    p.textContent = body;
    li.append(strong, p);
    if (withSearchFallback) {
      const fallback = document.createElement("button");
      fallback.type = "button";
      fallback.className = "btn nearby-fallback-btn";
      fallback.textContent = "改用店名搜尋";
      fallback.addEventListener("click", () => {
        dialog.close();
        onSearchByName();
      });
      li.append(fallback);
    }
    listEl.appendChild(li);
    if (roomy) setRoomy(true);
  }

  function setRoomy(on) {
    if (dialog.classList.contains("is-roomy") === on) return;
    dialog.classList.toggle("is-roomy", on);
    map?.invalidateSize();
  }

  // 地圖上每間店是「店名＋回饋%」標籤；近的先放，跟已放的標籤重疊就縮成小點（縮放後重排）
  function drawMarkers(origin, items) {
    const L = window.L;
    markers.clearLayers();
    L.circle([origin.lat, origin.lng], { radius: SEARCH_RADIUS_M, color: "#1b1b1a", weight: 1, dashArray: "4 4", fill: false, interactive: false }).addTo(markers);
    pins.clear();
    for (const item of items) {
      const rec = recFor(item);
      const pin = el("span", `nb-pin nb-pin--${item.match.type}`);
      pin.append(el("b", "nb-pin-name", item.name));
      if (rec) pin.append(el("i", "nb-pin-rate num", rec.rateText));
      const icon = L.divIcon({ html: pin, className: "nb-pin-anchor", iconSize: null });
      pins.set(item, L.marker([item.lat, item.lng], { icon, interactive: false, keyboard: false }).addTo(markers));
    }
    layoutPins();
  }

  function layoutPins() {
    if (!map) return;
    const placed = [];
    for (const [item, marker] of pins) {
      const pin = marker.getElement()?.firstChild;
      if (!pin) continue;
      const p = map.latLngToContainerPoint(marker.getLatLng());
      // 標籤寬度用字數估（中文約 13px、英數約 7.5px，加回饋% 與內距），不逐個量 DOM
      const chars = [...item.name].reduce((w, c) => w + (c.charCodeAt(0) > 255 ? 13 : 7.5), 0);
      const w = chars + 64;
      const box = { l: p.x - w / 2, r: p.x + w / 2, t: p.y - 36, b: p.y };
      const hit = !recs.get(item) || placed.some((o) => box.l < o.r && box.r > o.l && box.t < o.b && box.b > o.t);
      pin.classList.toggle("is-dot", hit);
      if (!hit) placed.push(box);
    }
  }

  // 篩選列：「只看我的卡」（有加卡才出現，跟結果頁同一個開關）＋這批店真的有的類別
  function renderFilters() {
    const n = myCardCount();
    const mine = n > 0 && isMine();
    mineBtn.hidden = n === 0;
    mineBtn.textContent = `${mine ? "✓" : "＋"} 只看我的卡 ${n} 張`;
    mineBtn.setAttribute("aria-pressed", String(mine));
    const ids = [...new Set(shown.items.map(itemCat))];
    if (!ids.includes(activeCat)) activeCat = "all";
    const chip = (id, label) => {
      const b = el("button", "nearby-chip", label);
      b.type = "button";
      b.setAttribute("aria-pressed", String(activeCat === id));
      b.addEventListener("click", () => {
        activeCat = id;
        renderFilters();
        applyFilters();
        catsEl.querySelector('[aria-pressed="true"]')?.focus();
      });
      return b;
    };
    catsEl.replaceChildren(...(ids.length > 1 ? [chip("all", "全部"), ...ids.map((id) => chip(id, categoryName(id)))] : []));
    filtersEl.hidden = mineBtn.hidden && ids.length < 2;
  }

  function applyFilters() {
    const { origin, items, onMore } = shown;
    const visible = activeCat === "all" ? items : items.filter((i) => itemCat(i) === activeCat);
    drawMarkers(origin, visible);
    if (visible.length) renderList(visible, onMore);
    else renderEmpty("這個類別附近沒有店", "換一個類別，或點「全部」。", false);
  }

  function showItems(origin, items, onMore) {
    shown = { origin, items, onMore };
    recs.clear();
    setRoomy(false);
    renderFilters();
    applyFilters();
  }

  function hideFilters() {
    shown = null;
    filtersEl.hidden = true;
  }

  async function search(origin, { viaOverpass = false } = {}) {
    const mine = ++token;
    lastOrigin = origin;
    lastViaOverpass = viaOverpass;
    setRetry(false);
    searchBtn.disabled = true;
    hideFilters();
    renderEmpty("查詢中", "正在找附近的店，可能要等幾秒。", false);
    listEl.setAttribute("aria-busy", "true");
    setStatus("查詢附近商家中…");
    try {
      if (!viaOverpass && inTaiwan(origin)) {
        const geo = await loadGeo();
        if (mine !== token) return;
        const fromGeo = geo && nearbyFromGeo(geo.places, origin, SEARCH_RADIUS_M, new Map(getData().merchants.map((m) => [m.id, m])));
        if (fromGeo) {
          showItems(origin, fromGeo, () => search(origin, { viaOverpass: true }));
          setStatus(`${nearbyStatusText(fromGeo.length, MAX_RESULTS)}（店家位置資料 ${geo.date}，只含有回饋資料的商家）`);
          return;
        }
      }
      osmCategories ??= await getOsmCategories();
      const json = await getNearbyPlaces(origin.lat, origin.lng, SEARCH_RADIUS_M, {
        onRetry: () => mine === token && setStatus(BUSY_TEXT),
      });
      if (mine !== token) return;
      const items = parseNearby(json, origin, { merchantIndex: buildMerchantIndex(getData().merchants), osmCategories });
      if (items.length) {
        showItems(origin, items);
        setStatus(`${nearbyStatusText(items.length, MAX_RESULTS)}${noCoverageNote(items)}`);
      } else {
        drawMarkers(origin, []);
        renderEmpty("這附近查無商家", "換個位置再查：點地圖上別處，或拖動地圖後按「查這裡」。");
        setStatus(`${SEARCH_RADIUS_M} 公尺內查無商家，換個位置再查。`);
      }
    } catch (err) {
      if (mine !== token) return;
      setStatus(ALL_FAILED_TEXT);
      renderEmpty("這次沒查到資料", "查詢服務暫時無法使用，可以按「重試」，或先改用店名搜尋。", false, true);
      setRoomy(false);
      setRetry(true);
    } finally {
      if (mine === token) {
        searchBtn.disabled = false;
        listEl.removeAttribute("aria-busy");
      }
    }
  }

  // 先把地圖縮回有清單的高度再移動：移動中才縮，動畫會停在舊高度算的位置，中心偏掉
  function goTo(here) {
    setRoomy(false);
    map.setView([here.lat, here.lng], 16, { animate: !still });
    search(here);
  }

  // 沒拿到位置：被拒絕就教使用者去設定打開；還沒按同意（或逾時）就先停在台北車站，背景繼續等，同意了自動移過去
  function showNoPosition(reason) {
    if (reason === "denied") {
      setStatus("沒有位置權限，先從台北車站開始。可以拖地圖、點一個位置，或按「查這裡」。");
      // 設定教學要看得到：手機上不縮掉清單那一列（is-roomy 會把清單高度收成 0）
      renderEmpty(GEO_DENIED_TITLE, GEO_DENIED_HELP, false);
      setRoomy(false);
    } else {
      setStatus("還在等你的位置，同意後地圖會自動移過去。也可以先拖地圖、點一個位置，或按「查這裡」。");
      renderEmpty("還沒查附近商家", "點地圖上的任一處，或拖動地圖後按「查這裡」，附近的商家會列在這裡。");
      waitLate();
    }
    searchBtn.disabled = false;
    searchBtn.classList.add("is-stale");
  }

  async function waitLate() {
    if (waiting) return;
    waiting = true;
    const r = await locate({ timeout: Infinity });
    waiting = false;
    if (picked) return;
    if (r.here) goTo(r.here);
    else if (r.error === "denied") showNoPosition("denied");
  }

  // 「定位我」：每按一次都重新要位置
  async function locateMe() {
    if (!map) return init();
    picked = false;
    locateBtn.disabled = true;
    setStatus("定位中…");
    const r = await locate({ maximumAge: 0 }); // 使用者可能走動過，不用快取的舊位置
    locateBtn.disabled = false;
    if (r.here) goTo(r.here);
    else showNoPosition(r.error);
  }

  async function init() {
    setStatus("定位中…");
    searchBtn.disabled = true;
    let L;
    try {
      L = await loadLeaflet();
    } catch (err) {
      setStatus(`${err.message}，請重試。`);
      renderEmpty("地圖沒載入", "按「重試」再載入一次。");
      setRetry(true);
      searchBtn.disabled = false;
      return;
    }
    const { here, error } = await locate();
    const center = here ?? DEFAULT_CENTER;
    map = L.map("nearby-map", { zoomAnimation: !still, fadeAnimation: !still, markerZoomAnimation: !still }).setView([center.lat, center.lng], 16);
    L.tileLayer(MAP_TILES.url, { maxZoom: 19, attribution: MAP_TILES.attribution }).addTo(map);
    markers = L.layerGroup().addTo(map);
    map.on("zoomend", layoutPins);
    // 點地圖：把那個位置移到中心並查附近；拖動後中心離上次查詢太遠，就把「查這裡」標成建議動作
    map.on("click", (e) => {
      picked = true;
      setRoomy(false);
      map.panTo(e.latlng, { animate: !still });
      search({ lat: e.latlng.lat, lng: e.latlng.lng });
    });
    map.on("moveend", () => {
      if (!lastOrigin || retryMode) return;
      searchBtn.classList.toggle("is-stale", map.distance(map.getCenter(), [lastOrigin.lat, lastOrigin.lng]) > STALE_DISTANCE_M);
    });
    if (here) return search(center);
    showNoPosition(error);
  }

  searchBtn.addEventListener("click", () => {
    if (!map) return init();
    if (retryMode) return search(lastOrigin ?? DEFAULT_CENTER, { viaOverpass: lastViaOverpass });
    picked = true;
    const c = map.getCenter();
    search({ lat: c.lat, lng: c.lng });
  });
  locateBtn.addEventListener("click", locateMe);
  mineBtn.addEventListener("click", () => {
    setMine(!isMine());
    recs.clear();
    renderFilters();
    applyFilters();
  });
  // 使用者到設定打開位置、或晚按同意：面板開著且還沒自己選位置，就自動移過去
  onGranted(() => {
    if (map && dialog.open && !picked && !waiting) locateMe();
  });
  $("nearby-close-btn").addEventListener("click", () => dialog.close());
  // 點對話框外（backdrop）也關閉：dialog 全螢幕時點不到外面，桌機置中時才有用
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });

  return {
    open() {
      dialog.showModal();
      if (map) map.invalidateSize();
      else if (!searchBtn.disabled) init(); // 初始化中按鈕是停用的，不重複初始化
    },
  };
}
