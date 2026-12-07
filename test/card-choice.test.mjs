// 選卡面／卡組織（sprint 018 第 19 段）：只有一種的那項不問、卡面綁卡組織只問一次
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { choiceOptions, facePatch, heldNetworkChoice } from "../src/ui/card-choice.mjs";
import { cardFace } from "../src/ui/card-face.mjs";

const images = JSON.parse(readFileSync(new URL("../data/card-images.json", import.meta.url), "utf8"));

test("CUBE：卡面綁卡組織，只問卡面；選了卡面一起帶出卡組織", () => {
  const o = choiceOptions({ id: "cathay-cube", networks: ["visa", "mastercard", "jcb"] }, images);
  assert.equal(o.faces.length, 3);
  assert.equal(o.networks, null);
  assert.deepEqual(facePatch(o.faces[2]), { face: "jcb", network: "jcb" });
});

test("Unicard：多卡面沒綁卡組織，有多個卡組織時兩步都問；只有一個卡組織就只問卡面", () => {
  assert.deepEqual(choiceOptions({ id: "esun-unicard", networks: ["visa", "jcb"] }, images).networks, ["visa", "jcb"]);
  const one = choiceOptions({ id: "esun-unicard", networks: ["visa"] }, images);
  assert.equal(one.faces.length, 3);
  assert.equal(one.networks, null);
  assert.deepEqual(facePatch(one.faces[1]), { face: "yellow" });
});

test("只有一種卡面、一個卡組織（或沒資料）的卡：兩步都不出現", () => {
  for (const card of [{ id: "fubon-jcard" }, { id: "fubon-jcard", networks: ["jcb"] }, { id: "no-image-card" }]) {
    assert.deepEqual(choiceOptions(card, images), { faces: null, networks: null });
  }
});

test("只有卡組織多個（Richart）：只問卡組織", () => {
  assert.deepEqual(choiceOptions({ id: "taishin-richart", networks: ["mastercard", "visa", "jcb"] }, images).faces, null);
});

test("卡面圖跟著選擇換；沒選或選了不存在的款用預設", () => {
  const f = (faceId) => cardFace({ id: "cathay-cube", name: "CUBE信用卡" }, { bankName: "國泰世華", images, faceId }).src;
  assert.equal(f(undefined), "/data/card-images/cathay-cube.webp");
  assert.equal(f("jcb"), "/data/card-images/cathay-cube--jcb.webp");
  assert.equal(f("nope"), "/data/card-images/cathay-cube.webp");
});

test("推薦只吃我的卡裡那幾張的卡組織選擇", () => {
  assert.deepEqual(heldNetworkChoice({ a: { network: "jcb" }, b: { network: "visa" }, c: { face: "x" } }, ["a", "c"]), { a: "jcb" });
});
