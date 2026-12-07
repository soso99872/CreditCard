// 使用者位置：附近面板與搜尋建議共用。只在使用者自己按「附近的店」「定位我」時才要位置；
// 搜尋框只用「已經開過」的權限（knownPosition／permissionState），不會為了建議清單主動跳詢問。

export const GEO_TIMEOUT_MS = 8000;
const FRESH_MS = 5 * 60 * 1000; // 位置 5 分鐘內都算新的，搜尋建議直接用

/** 被拒絕時教使用者到哪裡打開（瀏覽器拒絕過就不會再跳詢問，網站沒辦法強制再問）。 */
export const GEO_DENIED_TITLE = "位置權限被關掉了";
export const GEO_DENIED_HELP =
  "iPhone Safari：點網址列左邊的「大小」›「網站設定」›「位置」改成「允許」（或到「設定 › 隱私權與安全性 › 定位服務」打開 Safari 網站）。" +
  "Android Chrome：點網址列左邊的圖示 ›「權限」› 打開「位置」。改好後回來按「定位我」。";

let last = null; // {here, at}

/** 剛拿到、還算新的位置；沒有就回 null。 */
export function knownPosition(now = Date.now()) {
  return last && now - last.at < FRESH_MS ? last.here : null;
}

export function rememberPosition(here, now = Date.now()) {
  last = { here, at: now };
}

/** 'granted'｜'denied'｜'prompt'｜'unknown'（瀏覽器不支援查詢，例如舊版 Safari）。 */
export async function permissionState() {
  try {
    return (await navigator.permissions.query({ name: "geolocation" })).state;
  } catch {
    return "unknown";
  }
}

/** 權限變成「允許」時叫 cb（使用者晚按同意、或到設定打開後回來）。 */
export async function onGranted(cb) {
  try {
    const status = await navigator.permissions.query({ name: "geolocation" });
    status.addEventListener("change", () => status.state === "granted" && cb());
  } catch {
    // 不支援就只靠「定位我」按鈕
  }
}

/** 地理定位錯誤碼轉成原因：1 拒絕、3 逾時、其餘（2）拿不到。 */
export const geoErrorReason = (code) => (code === 1 ? "denied" : code === 3 ? "timeout" : "unavailable");

/**
 * 要一次位置。timeout 傳 Infinity 就一直等（使用者晚按同意也接得上）；maximumAge 傳 0 就不用瀏覽器快取的舊位置。
 * @returns {Promise<{here: {lat: number, lng: number}} | {error: "denied"|"timeout"|"unavailable"}>}
 */
export function locate({ timeout = GEO_TIMEOUT_MS, maximumAge = 60000 } = {}) {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve({ error: "unavailable" });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const here = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        rememberPosition(here);
        resolve({ here });
      },
      (err) => resolve({ error: geoErrorReason(err.code) }),
      { timeout, maximumAge }
    );
  });
}
