// 卡面圖轉檔（sprint 015 T15）：原圖 → 去邊 → 放進 640×404 透明畫布（sprint 018：原 320 在大卡位 420px＋手機 2 倍螢幕會糊）（直式卡加 --rotate 轉 90 度成橫式，sprint 017）→ WebP，大小壓到 60KB 內。
// 用法：node scripts/make-card-image.mjs <來源檔> <cardId> [--crop 左,上,寬,高] [--rotate] [--native] [--page N]
// --native：官網小圖保留原始解析度，不放大到 640；畫布照 640:404 比例取放得下卡面的最小尺寸（sprint 018 第 29 段，老闆 2026-12-11「官網優先，就算比較小也換」）。
// --page N：動圖取第 N 格（從 0 起；台新卡頁的 gif 會輪播同卡不同等級）。
// sharp 由 astro 帶入（本專案沒有另外列依賴）；只有做圖時要用，validate 與測試不需要。
import sharp from "sharp";
import { writeFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_BYTES = 60 * 1024;
const [src, cardId, ...rest] = process.argv.slice(2);
if (!src || !cardId) { console.error("用法：node scripts/make-card-image.mjs <來源檔> <cardId> [--crop l,t,w,h] [--rotate] [--native] [--page N]"); process.exit(1); }
const ci = rest.indexOf("--crop");
const crop = ci >= 0 ? rest[ci + 1].split(",").map(Number) : null;
const rotate = rest.includes("--rotate");
const native = rest.includes("--native");
const pi = rest.indexOf("--page");
const page = pi >= 0 ? Number(rest[pi + 1]) : 0;

let img = sharp(src, { page }).ensureAlpha();
if (crop) img = sharp(await img.extract({ left: crop[0], top: crop[1], width: crop[2], height: crop[3] }).png().toBuffer());
const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
// 有透明背景就找 alpha>200 的範圍（排除倒影、陰影）；不透明圖用四角顏色當背景
const px = (x, y) => { const i = (y * info.width + x) * 4; return [data[i], data[i + 1], data[i + 2], data[i + 3]]; };
const corner = px(0, 0);
const hasAlpha = corner[3] < 250;
const isBg = (p) => (hasAlpha ? p[3] <= 200 : Math.abs(p[0] - corner[0]) + Math.abs(p[1] - corner[1]) + Math.abs(p[2] - corner[2]) < 24);
let x0 = info.width, y0 = info.height, x1 = -1, y1 = -1;
for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) if (!isBg(px(x, y))) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
const box = { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
let cut = sharp(data, { raw: info }).extract(box);
if (rotate) cut = sharp(await cut.png().toBuffer()).rotate(90);
const cutMeta = await sharp(await cut.clone().png().toBuffer()).metadata();
let W = 640, H = 404;
if (native && cutMeta.width < W) { W = Math.max(cutMeta.width, Math.ceil((cutMeta.height * 640) / 404)); H = Math.round((W * 404) / 640); }
const face = await cut.resize(W, H, { fit: "inside", withoutEnlargement: false }).png().toBuffer();
const base = sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: face, gravity: "center" }]);
let out;
for (let q = 90; q >= 30; q -= 5) { out = await base.clone().webp({ quality: q, alphaQuality: 80, effort: 6 }).toBuffer(); if (out.length <= MAX_BYTES) break; }
const file = join(dirname(fileURLToPath(import.meta.url)), "..", "data", "card-images", `${cardId}.webp`);
await writeFile(file, out);
console.log(`${cardId}: 原圖範圍 ${box.width}×${box.height} ${rotate ? "（轉 90 度）" : ""} → ${W}×${H}，${out.length} bytes`);
