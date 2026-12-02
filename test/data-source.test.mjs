import { test } from "node:test";
import assert from "node:assert/strict";
import { configure, getPointRules, getSavingsDays, getGeo, getOsmCategories, getCatalog, getNearbyPlaces, MAP_TILES } from "../src/data/source.mjs";

test("configure：baseUrl 與注入的 fetchJson 決定讀哪個檔", async () => {
  const urls = [];
  configure({ baseUrl: "/x/", fetchJson: async (u) => (urls.push(u), { ok: 1 }) });
  await Promise.all([getPointRules(), getSavingsDays(), getGeo(), getOsmCategories()]);
  assert.deepEqual(urls.sort(), ["/x/merchants-geo.json", "/x/osm-categories.json", "/x/point-rules.json", "/x/savings-days.json"]);
});

test("getCatalog：includeUnverified 控制是否含草稿卡", async () => {
  const files = {
    "categories.json": [], "issuers.json": [], "merchants.json": [], "category-keywords.json": {},
    "index.json": { banks: ["b.json"] }, "category-defaults.json": {},
    "banks/b.json": { bankId: "b", cards: [{ id: "a", verified: true }, { id: "d" }] },
  };
  const fetchJson = async (u) => files[u.replace("d/", "")];
  configure({ baseUrl: "d/", fetchJson, includeUnverified: false });
  assert.deepEqual((await getCatalog()).cards.map((c) => c.id), ["a"]);
  configure({ includeUnverified: true });
  assert.deepEqual((await getCatalog()).cards.map((c) => c.id), ["a", "d"]);
});

test("getNearbyPlaces：用 POST 問 Overpass 並回傳結果；MAP_TILES 有網址", async () => {
  const orig = globalThis.fetch;
  globalThis.fetch = async (url, init) => ({ ok: true, json: async () => ({ elements: [], q: init.body.get("data").includes("25.04") }) });
  try {
    assert.equal((await getNearbyPlaces(25.04, 121.5, 300)).q, true);
  } finally {
    globalThis.fetch = orig;
  }
  assert.match(MAP_TILES.url, /^https:\/\/.*\{z\}/);
});
