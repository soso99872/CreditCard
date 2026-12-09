import test from "node:test";
import assert from "node:assert/strict";
import { moveTo } from "../src/ui/drag-sort.mjs";

test("拖曳排序 moveTo：往後、往前搬，其他依序遞補；超出範圍不動", () => {
  const list = ["a", "b", "c", "d"];
  assert.deepEqual(moveTo(list, 0, 2), ["b", "c", "a", "d"]);
  assert.deepEqual(moveTo(list, 3, 1), ["a", "d", "b", "c"]);
  assert.deepEqual(moveTo(list, 1, 1), list);
  assert.deepEqual(moveTo(list, 1, 9), list);
  assert.deepEqual(list, ["a", "b", "c", "d"]); // 不改原陣列
});
