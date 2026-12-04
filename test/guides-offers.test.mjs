import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { validate, validateGuides, validateOffers } from "../scripts/validate.mjs";
import { buildSearchIndex, taiwanToday } from "../scripts/build-search-index.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const readJson = async (p) => JSON.parse(await readFile(path.join(ROOT, p), "utf8"));
const guides = await readJson("data/guides.json");
const offers = await readJson("data/offers.json");
const cardIds = new Set(["taishin-jkopay", "hsbc-cashback-signature", "sc-signature", "hsbc-liveplus","cathay-shopee", "ctbc-linepay-visa", "ctbc-linepay-jcb", "fubon-jcard"]);
const merchantIds = new Set(["shopee"]);
const clone = (x) => structuredClone(x);

describe("validate：offers.json（AC-18 前半）", () => {
  test("正式資料通過", () => assert.deepEqual(validateOffers(offers, cardIds, merchantIds), []));

  test("endDate 早於 startDate：失敗並指出那一筆，改回來就通過", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "offers-"));
    try {
      await cp(path.join(ROOT, "data"), dir, { recursive: true, filter: (s) => !s.endsWith("merchants-geo.json") });
      assert.deepEqual((await validate(dir)).filter((e) => /offers|guides/.test(e)), []);
      const bad = clone(offers);
      bad.items[0].endDate = "2025-12-31";
      await writeFile(path.join(dir, "offers.json"), JSON.stringify(bad));
      const errs = await validate(dir);
      assert.equal(errs.length, 1);
      assert.match(errs[0], /offers\.json.*第 1 筆（taishin-jkopay-2026-2027）.*早於 startDate/);
      await writeFile(path.join(dir, "offers.json"), JSON.stringify(offers));
      assert.deepEqual(await validate(dir), []);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test("其他規則：缺欄位、壞日期、卡 id 不存在、非 https、id 重複", () => {
    const bad = clone(offers);
    delete bad.items[0].title;
    bad.items[1].startDate = "2026-13-01";
    bad.items[2].cards = ["no-such-card"];
    bad.items.push({ ...clone(offers.items[0]), id: "http-src", sourceUrl: "http://example.com/" });
    bad.items.push(clone(bad.items[0]));
    const errs = validateOffers(bad, cardIds, merchantIds).join("\n");
    for (const re of [/taishin-jkopay-2026-2027.*缺少 title/, /startDate/, /no-such-card.*不存在/, /sourceUrl/, /id 重複/]) assert.match(errs, re);
  });
});

describe("validate：guides.json", () => {
  test("正式資料通過", () => assert.deepEqual(validateGuides(guides, cardIds, merchantIds), []));

  test("slug 大寫、重複、type 不在四種、relatedCards 不存在、來源非 https 都會指出那一筆", () => {
    const bad = clone(guides);
    bad.push({ ...clone(bad[0]), slug: "Bad_Slug", type: "other", relatedCards: ["nope"], sources: ["http://x.tw/"] });
    bad.push({ ...clone(bad[0]) });
    const errs = validateGuides(bad, cardIds, merchantIds).join("\n");
    for (const re of [new RegExp(`第 ${guides.length + 1} 筆（Bad_Slug）.*slug`), /type/, /nope.*不存在/, /sources.*https/, new RegExp(`第 ${guides.length + 2} 筆（${guides[0].slug}）.*slug 重複`)]) assert.match(errs, re);
  });
});

describe("search-index（AC-05 打包端）", () => {
  const ids = (today) => buildSearchIndex(guides, offers, today).offers.map((o) => o.id);
  const taishin = offers.items.find((o) => o.id === "taishin-jkopay-2026-2027");

  test("結束日當天還在，隔天沒有", () => {
    assert.equal(taishin.endDate, "2027-06-30");
    assert.ok(ids(taishin.endDate).includes(taishin.id));
    assert.ok(!ids("2027-07-01").includes(taishin.id));
  });

  test("還沒開始的優惠也收；文章全收", () => {
    assert.ok(ids("2026-12-04").includes("sc-signature-2027-h1"));
    assert.equal(buildSearchIndex(guides, offers, "2026-12-04").guides.length, guides.length);
  });

  test("build-search-index --today= 實際寫檔", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "si-"));
    try {
      execFileSync(process.execPath, [path.join(ROOT, "scripts/build-search-index.mjs"), "--today=2027-07-01", "--out=" + dir]);
      const idx = await readJson(path.relative(ROOT, path.join(dir, "search-index.json")));
      assert.ok(!idx.offers.some((o) => o.id === taishin.id));
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test("taiwanToday 用台灣時間（UTC 16:30 已是隔天）", () => assert.equal(taiwanToday(new Date("2026-12-04T16:30:00Z")), "2026-12-05"));
});
