// 卡面圖批次重做（sprint 018，Soso 2026-12-10：卡片太大張會糊）：照 card-images.json 的 imageUrl 重抓原圖，
// 交給 make-card-image.mjs 轉成 640 寬。直式原圖（高 > 寬 1.1 倍）自動轉 90 度。抓不到的留舊檔，印在報告裡。
// 用法：node scripts/remake-card-images.mjs [--only competitor|bank]
import { readFile, writeFile, mkdtemp } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : null;
const doc = JSON.parse(await readFile(join(ROOT, "data/card-images.json"), "utf8"));
const jobs = [];
for (const i of doc.items) {
  jobs.push({ id: i.cardId, file: i.file, url: i.imageUrl, type: i.sourceType });
  for (const f of i.faces || []) jobs.push({ id: `${i.cardId}/${f.id}`, file: f.file, url: f.imageUrl || i.imageUrl, type: i.sourceType });
}
const tmp = await mkdtemp(join(tmpdir(), "cardimg-"));
const seen = new Set();
for (const j of jobs) {
  if (seen.has(j.file) || (only && j.type !== only)) continue;
  seen.add(j.file);
  const name = j.file.replace(/\.webp$/, "");
  try {
    if (!j.url) throw new Error("沒有 imageUrl");
    const r = await fetch(j.url, { headers: { "user-agent": "Mozilla/5.0" } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const buf = Buffer.from(await r.arrayBuffer());
    const m = await sharp(buf).metadata();
    const src = join(tmp, `${name}.png`);
    await writeFile(src, await sharp(buf).png().toBuffer());
    const rot = m.height > m.width * 1.1 ? ["--rotate"] : [];
    execFileSync("node", [join(ROOT, "scripts/make-card-image.mjs"), src, name, ...rot], { stdio: "pipe" });
    console.log(`OK ${j.type} ${j.id} 原圖 ${m.width}×${m.height}${rot.length ? " 轉" : ""}`);
  } catch (e) {
    console.log(`FAIL ${j.type} ${j.id} ${j.url} ${String(e.message).slice(0, 80)}`);
  }
}
