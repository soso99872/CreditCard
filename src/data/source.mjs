// 資料來源：畫面與引擎讀資料、問第三方的唯一入口（sprint 015 T04）。
// 之後要改接 API，只換這個檔的網址與讀法，回傳格式不變。裝置功能（定位）不在這裡，留在畫面。
import { loadAllData } from "../engine/data-loader.mjs";
import { defaultFetchJson } from "./fetch-json.mjs";
import { buildOverpassQuery } from "../engine/nearby.mjs";

/** 地圖圖磚與版權標示：換圖磚服務只改這裡。 */
export const MAP_TILES = {
  url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> 貢獻者',
};

/** 公開 Overpass 伺服器，依序試；都要有 CORS（瀏覽器才讀得到回應）。換新伺服器時跑 npm run smoke:nearby 確認。 */
export const OVERPASS_URLS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];
export const OVERPASS_TIMEOUT_MS = 10000; // 每台的等待上限；逾時就換下一台
export const OVERPASS_LAST_TIMEOUT_MS = 40000; // 最後一台沒有下一台可換，等久一點（實測 mail.ru 一次查詢要 17～25 秒）

const config = { baseUrl: "data/", includeUnverified: false, fetchJson: defaultFetchJson };

/**
 * 啟動時設定一次：data/ 的基底網址（`?data=`）、是否含草稿卡（`?draft=1`）、讀 JSON 的函式（Node 打包時注入讀檔）。
 * 沒給的欄位維持原值。
 * @param {{baseUrl?: string, includeUnverified?: boolean, fetchJson?: (url: string) => Promise<any>}} [options]
 */
export function configure({ baseUrl, includeUnverified, fetchJson } = {}) {
  if (baseUrl !== undefined) config.baseUrl = baseUrl;
  if (includeUnverified !== undefined) config.includeUnverified = includeUnverified;
  if (fetchJson !== undefined) config.fetchJson = fetchJson;
}

const readData = (name) => config.fetchJson(`${config.baseUrl}${name}`);

/** 卡片、規則、商家、類別（loadAllData 的結果）。 */
export const getCatalog = () => loadAllData({ ...config });
export const getSavingsDays = () => readData("savings-days.json");
/** 攻略中心搜尋索引（dist/search-index.json，建置時由 scripts/build-search-index.mjs 產生；放在 data/ 的上一層）。 */
export const getSearchIndex = () => readData("../search-index.json");
/** 卡面圖清單（card-images.json 原樣 { schemaVersion, items }）；讀不到回 { items: [] }，頁面照常顯示銀行色卡面。 */
export const getCardImages = () => readData("card-images.json").catch(() => ({ items: [] }));
export const getPointRules = () => readData("point-rules.json");
/** 熱門卡基本資料（card-basics.json 原樣 { cards }：年費、方案、權益、申辦網址）；讀不到回 { cards: [] }，看卡彈窗照常顯示回饋。 */
export const getCardBasics = () => readData("card-basics.json").catch(() => ({ cards: [] }));
/** 台灣商家位置檔（merchants-geo.json 原樣）。 */
export const getGeo = () => readData("merchants-geo.json");
/** OSM 店家類型對應本站類別（osm-categories.json 原樣）。 */
export const getOsmCategories = () => readData("osm-categories.json");

async function fetchOne(url, query, fetchFn, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchFn(url, {
      method: "POST",
      body: new URLSearchParams({ data: query }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (!Array.isArray(json?.elements)) throw new Error("回應格式不對"); // 忙線時有些伺服器回 200 加錯誤文字
    return json;
  } catch (err) {
    throw new Error(err.name === "AbortError" ? "逾時" : err.message);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 依序向多台 Overpass 伺服器送查詢：一台逾時、HTTP 錯誤、非 JSON 就換下一台（換之前呼叫 onRetry）。
 * 全部失敗才丟 Error（message 為最後一台的原因）。
 * @param {string} query Overpass QL
 * @param {{fetchFn?: typeof fetch, timeoutMs?: number, lastTimeoutMs?: number, urls?: string[], onRetry?: (failedUrl: string, reason: string) => void}} [options]
 */
export async function fetchOverpass(query, { fetchFn = fetch, timeoutMs = OVERPASS_TIMEOUT_MS, lastTimeoutMs = OVERPASS_LAST_TIMEOUT_MS, urls = OVERPASS_URLS, onRetry } = {}) {
  let lastError;
  for (let i = 0; i < urls.length; i++) {
    try {
      return await fetchOne(urls[i], query, fetchFn, i === urls.length - 1 ? lastTimeoutMs : timeoutMs);
    } catch (err) {
      lastError = err;
      if (i < urls.length - 1) onRetry?.(urls[i], err.message);
    }
  }
  throw lastError;
}

/** 附近店家（Overpass 原始回應）；全部伺服器失敗才丟錯。 */
export const getNearbyPlaces = (lat, lng, radius, options) => fetchOverpass(buildOverpassQuery(lat, lng, radius), options);
