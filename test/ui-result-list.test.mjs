import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { buildResultList, relaxedList } from "../src/ui/result-list.mjs";

const r = (cardId, group, effectiveRate) => ({ cardId, group, effectiveRate });

describe("src/ui/result-list.mjs — buildResultList", () => {
  const recs = [r("a", "direct", 3), r("b", "direct", 2), r("c", "direct", 1), r("a", "gated", 5), r("d", "gated", 4)];

  test("開（只看無腦刷）：只留 direct，順序不變", () => {
    assert.deepEqual(buildResultList(recs, true).map((x) => x.cardId), ["a", "b", "c"]);
  });

  test("關：每張卡只留實拿最高那列，全部由高到低，有門檻的可排第 1", () => {
    const out = buildResultList(recs, false);
    assert.deepEqual(out.map((x) => `${x.cardId}:${x.group}`), ["a:gated", "d:gated", "b:direct", "c:direct"]);
  });

  test("關：同分維持原順序", () => {
    const out = buildResultList([r("x", "direct", 2), r("y", "direct", 2), r("z", "direct", 2)], false);
    assert.deepEqual(out.map((x) => x.cardId), ["x", "y", "z"]);
  });

  test("空清單、undefined 不會丟錯", () => {
    assert.deepEqual(buildResultList([], false), []);
    assert.deepEqual(buildResultList(undefined, true), []);
  });
});

describe("src/ui/result-list.mjs — relaxedList（篩完是空的自動放寬）", () => {
  const ids = (v) => v.list.map((x) => x.cardId);

  test("有結果就不放寬", () => {
    const v = relaxedList([r("a", "direct", 2), r("b", "gated", 5)], true, null);
    assert.deepEqual([ids(v), v.onlyDirect, v.relaxed], [["a"], true, []]);
  });

  test("沒有無腦刷：先關無腦刷，保留只看我的卡", () => {
    let calls = 0;
    const v = relaxedList([r("a", "gated", 5)], true, () => (calls++, [r("z", "direct", 9)]));
    assert.deepEqual([ids(v), v.onlyDirect, v.mine, v.relaxed, calls], [["a"], false, true, ["direct"], 0]);
  });

  test("我的卡在這裡都沒回饋：退回全部卡，全部卡有無腦刷就照偏好留著", () => {
    const v = relaxedList([], true, () => [r("z", "direct", 2), r("y", "gated", 5)]);
    assert.deepEqual([ids(v), v.onlyDirect, v.mine, v.relaxed], [["z"], true, false, ["mine"]]);
  });

  test("全部卡也沒有無腦刷：兩個都放寬", () => {
    const v = relaxedList([], true, () => [r("y", "gated", 5)]);
    assert.deepEqual([ids(v), v.onlyDirect, v.mine, v.relaxed], [["y"], false, false, ["direct", "mine"]]);
  });

  test("不是只看我的卡、也沒有任何卡：回空清單不亂放寬", () => {
    assert.deepEqual(relaxedList([], false, null), { list: [], onlyDirect: false, mine: false, relaxed: [] });
  });
});
