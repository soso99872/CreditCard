import test from "node:test";
import assert from "node:assert/strict";
import { dragAngles, glareOffset } from "../src/mycards/card-flip.mjs";

test("左右拖轉 Y 軸、從目前的面接著轉", () => {
  assert.deepEqual(dragAngles(100, 0), { rx: -0, ry: 60 });
  assert.equal(dragAngles(-100, 0, 180).ry, 120);
});

test("上下拖最多傾 40 度", () => {
  assert.equal(dragAngles(0, -1000).rx, 40);
  assert.equal(dragAngles(0, 1000).rx, -40);
});

test("正面不動時光澤在左上；左右轉、上下傾光澤跟著移", () => {
  const still = glareOffset({ rx: 0, ry: 0 });
  assert.ok(still.x < 0 && still.y < 0);
  assert.ok(glareOffset({ rx: 0, ry: 30 }).x > still.x);
  assert.ok(glareOffset({ rx: 30, ry: 0 }).y > still.y);
});
