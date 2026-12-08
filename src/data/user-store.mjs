// 使用者資料：我的卡、最近查詢、偏好、點數（sprint 015 T05）。畫面一律從這裡讀寫，全部回傳 Promise，
// 之後改存雲端只換這個檔。現在背後是 localStorage（鍵名不變；不能用時讀到空值、寫入回 false，畫面照常）。
import { getSafeLocalStorage, loadMyCardIds, saveMyCardIds, addMyCardId, removeMyCardId, loadOnlyDirect, saveOnlyDirect } from "./storage.mjs";
import { loadRecent, addRecent, clearRecent } from "./recent.mjs";

const POINTS_KEY = "cardpick:points"; // 新鍵，這期只建介面、不接畫面
const HOME_STORES_KEY = "cardpick:homeStores"; // 首頁常去的店（sprint 018），店名陣列

/** @param {() => Storage | null} [getStorage] 測試時注入假的 storage */
export function createUserStore(getStorage = getSafeLocalStorage) {
  // 以記憶體為準：第一次用到才從 storage 讀進來，之後改記憶體再盡量存回（storage 壞掉時畫面照常，只是不記住）。
  const mem = {};
  const lazy = (key, read) => () => (key in mem ? mem[key] : (mem[key] = read()));
  const getIds = lazy("ids", () => loadMyCardIds(getStorage()));
  const getRecent = lazy("recent", () => loadRecent(getStorage()));
  const getOnlyDirect = lazy("onlyDirect", () => loadOnlyDirect(getStorage()));
  const getPoints = lazy("points", () => {
    try {
      const v = JSON.parse(getStorage()?.getItem(POINTS_KEY) || "{}");
      return v && typeof v === "object" && !Array.isArray(v) ? v : {};
    } catch {
      return {};
    }
  });
  const myCards = {
    list: async () => getIds(),
    /** 回傳新清單；存不進去時仍回傳更新後的清單（畫面即時反映）。 */
    add: async (id) => {
      mem.ids = addMyCardId(getStorage(), getIds(), id);
      return mem.ids;
    },
    remove: async (id) => {
      mem.ids = removeMyCardId(getStorage(), getIds(), id);
      return mem.ids;
    },
    /** 整份換掉；回傳是否存成功。 */
    set: async (ids) => {
      mem.ids = [...ids];
      return saveMyCardIds(getStorage(), ids);
    },
  };
  const recent = {
    list: async () => getRecent(),
    /** 放到最前面，回傳新清單。 */
    push: async (entry) => (mem.recent = addRecent(getStorage(), getRecent(), entry)),
    clear: async () => (mem.recent = clearRecent(getStorage())),
  };
  // 常用的店每次都重讀 storage（別頁改過、或按上一頁從快取還原頁面時才不會拿到舊名單）；存不進去時以記憶體為準
  const getHomeStores = () => {
    if ("homeStores" in mem && mem.homeStoresUnsaved) return mem.homeStores;
    try {
      const v = JSON.parse(getStorage()?.getItem(HOME_STORES_KEY) || "null");
      return Array.isArray(v) ? v.filter((x) => typeof x === "string") : (mem.homeStores ?? null);
    } catch {
      return mem.homeStores ?? null;
    }
  };
  const prefs = {
    /** "onlyDirect"（只看無腦刷）、"homeStores"（常用的店名陣列，每次重讀）；沒存過回 null。 */
    get: async (key) => (key === "onlyDirect" ? getOnlyDirect() : key === "homeStores" ? getHomeStores() : null),
    set: async (key, v) => {
      if (key === "homeStores") {
        mem.homeStores = [...v];
        mem.homeStoresUnsaved = true;
        try {
          const s = getStorage();
          s?.setItem(HOME_STORES_KEY, JSON.stringify(v));
          mem.homeStoresUnsaved = !s;
        } catch {}
        return;
      }
      if (key !== "onlyDirect") return;
      mem.onlyDirect = !!v;
      saveOnlyDirect(getStorage(), v);
    },
  };
  const points = {
    get: async (program) => getPoints()[program] ?? null,
    set: async (program, n) => {
      mem.points = { ...getPoints(), [program]: n };
      try {
        getStorage().setItem(POINTS_KEY, JSON.stringify(mem.points));
        return true;
      } catch {
        return false;
      }
    },
  };
  /** storage 能不能用（隱私模式封鎖時畫面要提示「不會記住」）。 */
  const available = async () => !!getStorage();
  return { myCards, recent, prefs, points, available };
}

export const userStore = createUserStore();
