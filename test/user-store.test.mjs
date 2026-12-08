import { test } from "node:test";
import assert from "node:assert/strict";
import { createUserStore } from "../src/data/user-store.mjs";

const fakeStorage = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), _m: m };
};
const brokenStorage = () => ({ getItem: () => { throw new Error("x"); }, setItem: () => { throw new Error("x"); } });

test("舊格式資料讀得到（鍵名不變）", async () => {
  const st = fakeStorage({
    "cardpick:my-cards": '["a","b"]',
    "cardpick:recent": '[{"kind":"merchant","name":"蝦皮購物"}]',
    "cardpick:only-direct": "0",
  });
  const s = createUserStore(() => st);
  assert.deepEqual(await s.myCards.list(), ["a", "b"]);
  assert.deepEqual(await s.recent.list(), [{ kind: "merchant", name: "蝦皮購物" }]);
  assert.equal(await s.prefs.get("onlyDirect"), false);
  assert.equal(await s.available(), true);
});

test("add／remove／set／push／clear 寫回原本的鍵", async () => {
  const st = fakeStorage();
  const s = createUserStore(() => st);
  assert.deepEqual(await s.myCards.add("a"), ["a"]);
  assert.deepEqual(await s.myCards.add("a"), ["a"]);
  assert.deepEqual(await s.myCards.add("b"), ["a", "b"]);
  assert.deepEqual(await s.myCards.remove("a"), ["b"]);
  assert.equal(await s.myCards.set(["x"]), true);
  assert.equal(st._m.get("cardpick:my-cards"), '["x"]');
  await s.recent.push({ kind: "merchant", name: "A" });
  assert.deepEqual(await s.recent.push({ kind: "merchant", name: "B" }), [{ kind: "merchant", name: "B" }, { kind: "merchant", name: "A" }]);
  assert.deepEqual(await s.recent.clear(), []);
  await s.prefs.set("onlyDirect", true);
  assert.equal(st._m.get("cardpick:only-direct"), "1");
  assert.equal(await s.points.get("p"), null);
  assert.equal(await s.points.set("p", 5), true);
  assert.equal(await s.points.get("p"), 5);
  assert.equal(st._m.get("cardpick:points"), '{"p":5}');
});

test("storage 不能用或丟錯：讀回空值、寫入回 false、不丟例外", async () => {
  for (const getStorage of [() => null, () => brokenStorage()]) {
    const s = createUserStore(getStorage);
    assert.deepEqual(await s.myCards.list(), []);
    assert.deepEqual(await s.recent.list(), []);
    assert.equal(await s.prefs.get("onlyDirect"), null);
    assert.equal(await s.points.get("p"), null);
    assert.deepEqual(await s.myCards.add("a"), ["a"]);
    assert.equal(await s.myCards.set(["a"]), false);
    assert.equal(await s.points.set("p", 1), false);
  }
  assert.equal(await createUserStore(() => null).available(), false);
});

test("storage 不能用：連續操作以記憶體為準，不掉資料", async () => {
  const s = createUserStore(() => null);
  await s.myCards.add("A");
  await s.myCards.add("B");
  assert.deepEqual(await s.myCards.add("C"), ["A", "B", "C"]);
  assert.deepEqual(await s.myCards.list(), ["A", "B", "C"]);
  assert.deepEqual(await s.myCards.remove("B"), ["A", "C"]);
  let r;
  for (let i = 1; i <= 6; i++) r = await s.recent.push({ kind: "merchant", name: `M${i}` });
  assert.equal(r.length, 5);
  assert.equal((await s.recent.list())[0].name, "M6");
  await s.prefs.set("onlyDirect", true);
  assert.equal(await s.prefs.get("onlyDirect"), true);
  await s.points.set("p", 3);
  await s.points.set("q", 4);
  assert.equal(await s.points.get("p"), 3);
  assert.equal(await s.points.get("q"), 4);
});

test("讀得到、寫不進：連續 add／remove 仍以記憶體為準", async () => {
  const m = new Map([["cardpick:my-cards", '["X"]']]);
  const st = { getItem: (k) => m.get(k) ?? null, setItem: () => { throw new Error("full"); } };
  const s = createUserStore(() => st);
  await s.myCards.add("A");
  assert.deepEqual(await s.myCards.add("B"), ["X", "A", "B"]);
  assert.deepEqual(await s.myCards.remove("X"), ["A", "B"]);
  await s.recent.push({ kind: "merchant", name: "A" });
  assert.equal((await s.recent.push({ kind: "merchant", name: "B" })).length, 2);
});

test("常用的店每次重讀：別頁改過名單，這頁再讀拿到新的；存不進去時以記憶體為準", async () => {
  const st = fakeStorage({ "cardpick:homeStores": '["全聯","Uber Eats"]' });
  const s = createUserStore(() => st);
  assert.deepEqual(await s.prefs.get("homeStores"), ["全聯", "Uber Eats"]);
  st.setItem("cardpick:homeStores", '["全聯"]'); // 別頁移除 Uber Eats
  assert.deepEqual(await s.prefs.get("homeStores"), ["全聯"]);
  const b = createUserStore(brokenStorage);
  await b.prefs.set("homeStores", ["好市多"]);
  assert.deepEqual(await b.prefs.get("homeStores"), ["好市多"]);
});
