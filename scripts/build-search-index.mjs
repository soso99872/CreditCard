// 產生 dist/search-index.json：文章＋還沒結束的優惠（結束日當天仍收），瀏覽器載入後在本機比對。
// 用法：node scripts/build-search-index.mjs [--today=YYYY-MM-DD] [--out=dist]（build-public.mjs 會呼叫；today 預設台灣時間今天）
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

export const taiwanToday = (now = new Date()) => now.toLocaleDateString("sv-SE", { timeZone: "Asia/Taipei" });

export function buildSearchIndex(guides, offers, today) {
  return {
    schemaVersion: 1,
    builtFor: today,
    guides: guides.map(({ slug, type, title, summary, tags, keywords, checkedAt }) => ({ slug, type, title, summary, tags, keywords, checkedAt })),
    offers: offers.items.filter((o) => o.endDate >= today).map(({ id, title, merchants, cards, startDate, endDate, sourceUrl, keywords }) => ({ id, title, merchants, cards, startDate, endDate, sourceUrl, keywords })),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
  const today = arg("today") ?? taiwanToday();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) throw new Error(`--today 要寫成 YYYY-MM-DD：${today}`);
  const out = resolve(root, arg("out") ?? "dist");
  const readJson = async (p) => JSON.parse(await readFile(join(root, p), "utf8"));
  const index = buildSearchIndex(await readJson("data/guides.json"), await readJson("data/offers.json"), today);
  await mkdir(out, { recursive: true });
  await writeFile(join(out, "search-index.json"), JSON.stringify(index) + "\n");
  console.log(`search-index.json：${index.guides.length} 篇文章、${index.offers.length} 筆優惠（${today}）`);
}
