// 使用者資料：我的卡、最近查詢、偏好、點數（sprint 015 T05）。畫面一律從這裡讀寫，全部回傳 Promise，
// 之後改存雲端只換這個檔。現在背後是 localStorage（鍵名不變；不能用時讀到空值、寫入回 false，畫面照常）。
import { getSafeLocalStorage, loadMyCardIds, saveMyCardIds, loadOnlyDirect, saveOnlyDirect } from "./storage.mjs";
import { loadRecent, addRecent, clearRecent } from "./recent.mjs";

const POINTS_KEY = "cardpick:points"; // 新鍵，這期只建介面、不接畫面

/** @param {() => Storage | null} [getStorage] 測試時注入假的 storage */
export function createUserStore(getStorage = getSafeLocalStorage) {
  const readPoints = () => {
    try {
      const v = JSON.parse(getStorage()?.getItem(POINTS_KEY) || "{}");
      return v && typeof v === "object" && !Array.isArray(v) ? v : {};
    } catch {
      return {};
    }
  };
  const myCards = {
    list: async () => loadMyCardIds(getStorage()),
    /** 回傳新清單；存不進去時仍回傳更新後的清單（畫面即時反映）。 */
    add: async (id) => {
      const ids = loadMyCardIds(getStorage());
      const next = ids.includes(id) ? ids : [...ids, id];
      saveMyCardIds(getStorage(), next);
      return next;
    },
    remove: async (id) => {
      const next = loadMyCardIds(getStorage()).filter((x) => x !== id);
      saveMyCardIds(getStorage(), next);
      return next;
    },
    /** 整份換掉；回傳是否存成功。 */
    set: async (ids) => saveMyCardIds(getStorage(), ids),
  };
  const recent = {
    list: async () => loadRecent(getStorage()),
    /** 放到最前面，回傳新清單。 */
    push: async (entry) => addRecent(getStorage(), loadRecent(getStorage()), entry),
    clear: async () => clearRecent(getStorage()),
  };
  const prefs = {
    /** 只有 "onlyDirect"（只看無腦刷）；沒存過回 null。 */
    get: async (key) => (key === "onlyDirect" ? loadOnlyDirect(getStorage()) : null),
    set: async (key, v) => {
      if (key === "onlyDirect") saveOnlyDirect(getStorage(), v);
    },
  };
  const points = {
    get: async (program) => readPoints()[program] ?? null,
    set: async (program, n) => {
      try {
        getStorage().setItem(POINTS_KEY, JSON.stringify({ ...readPoints(), [program]: n }));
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
