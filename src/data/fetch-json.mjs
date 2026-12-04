// 預設的 JSON 讀取函式，使用全域 fetch（瀏覽器與 Node 皆內建）；獨立成檔避免 source 與 data-loader 互相 import。
export async function defaultFetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`載入 ${url} 失敗：HTTP ${res.status}`);
  return res.json();
}
