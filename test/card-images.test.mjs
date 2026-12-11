import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { validate, validateCardImages } from "../scripts/validate.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const doc = JSON.parse(await readFile(path.join(ROOT, "data/card-images.json"), "utf8"));
const cardIds = new Set(doc.items.map((i) => i.cardId));
const exists = () => true;
const clone = (x) => structuredClone(x);
const withItem = (patch) => { const d = clone(doc); Object.assign(d.items[0], patch); return d; };

/** 讀 WebP 檔頭的畫布寬高（VP8X、VP8L、VP8 三種）。 */
function webpSize(buf) {
  assert.equal(buf.toString("ascii", 0, 4), "RIFF");
  assert.equal(buf.toString("ascii", 8, 12), "WEBP");
  const kind = buf.toString("ascii", 12, 16);
  if (kind === "VP8X") return { w: buf.readUIntLE(24, 3) + 1, h: buf.readUIntLE(27, 3) + 1 };
  if (kind === "VP8L") { const b = buf.readUInt32LE(21); return { w: (b & 0x3fff) + 1, h: ((b >> 14) & 0x3fff) + 1 }; }
  return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
}

describe("card-images.json（T15）", () => {
  test("正式資料通過 validate（含檔案存在、cardId 存在）", async () => {
    assert.deepEqual((await validate(path.join(ROOT, "data"))).filter((e) => /card-images/.test(e)), []);
  });

  // 官網圖保留原尺寸不放大（老闆 2026-12-11），所以官網來源可以小於 640，但比例要是 640:404，畫面上才不變形
  test("每張圖寬 640（官網來源可較小但比例 640:404）、約 60KB 內，且 data/card-images/ 沒有清單以外的檔", async () => {
    const bankFiles = new Set(doc.items.filter((i) => i.sourceType === "bank").map((i) => i.file));
    for (const file of new Set(doc.items.flatMap((i) => [i.file, ...(i.faces || []).map((fc) => fc.file)]))) {
      const buf = await readFile(path.join(ROOT, "data/card-images", file));
      const { w, h } = webpSize(buf);
      if (bankFiles.has(file) && w < 640) assert.ok(Math.abs(h - (w * 404) / 640) <= 1, `${file} ${w}×${h} 比例不是 640:404`);
      else assert.equal(w, 640, file);
      assert.ok(buf.length <= 60 * 1024, `${file} ${buf.length} bytes`);
    }
    const files = (await readdir(path.join(ROOT, "data/card-images"))).sort();
    const listed = new Set(doc.items.flatMap((i) => [i.file, ...(i.faces || []).map((fc) => fc.file)]));
    assert.deepEqual(files, [...listed].sort());
  });

  test("壞資料各自被擋下並指出那一筆", () => {
    assert.deepEqual(validateCardImages(doc, cardIds, exists), []);
    const cases = [
      [withItem({ cardId: "no-such-card" }), /找不到/],
      [withItem({ sourceUrl: "" }), /sourceUrl/],
      [withItem({ sourceUrl: "http://example.com/a" }), /sourceUrl/],
      [withItem({ sourceType: "self-drawn" }), /sourceType/],
      [withItem({ fetchedAt: "2026-13-40" }), /fetchedAt/],
      [withItem({ file: "../x.webp" }), /file/],
    ];
    for (const [bad, re] of cases) {
      const errs = validateCardImages(bad, cardIds, exists);
      assert.ok(errs.some((e) => re.test(e) && e.includes("第 1 筆")), `${re} → ${JSON.stringify(errs)}`);
    }
  });

  test("檔案不存在、cardId 重複、schemaVersion 錯都會報錯", () => {
    assert.ok(validateCardImages(doc, cardIds, () => false).some((e) => /檔案不存在/.test(e)));
    const dup = clone(doc); dup.items.push(clone(dup.items[0]));
    assert.ok(validateCardImages(dup, cardIds, exists).some((e) => /重複/.test(e)));
    assert.ok(validateCardImages({ ...doc, schemaVersion: 2 }, cardIds, exists).some((e) => /schemaVersion/.test(e)));
  });
});
