import { test, describe } from "node:test";
import assert from "node:assert/strict";

import {
  resolveHomeStores,
  addHomeStore,
  removeHomeStore,
  moveHomeStore,
  DEFAULT_HOME_STORES,
  HOME_STORES_MAX,
} from "../src/ui/quick-picks.mjs";

// 預設 8 間＋兩間名單外的店都在資料裡
const data = {
  merchants: [
    ...["全聯", "蝦皮", "星巴克", "Uber Eats", "momo", "家樂福", "中油"].map((name) => ({ name, aliases: [] })),
    { name: "統一超商", aliases: ["7-11", "7-ELEVEN"] },
    { name: "大創", aliases: ["DAISO"] },
    { name: "鼎泰豐", aliases: [] },
  ],
};

describe("4c 常去的店可編輯", () => {
  test("沒存過的人看到預設 8 間，跟改版前一樣", () => {
    assert.deepEqual(DEFAULT_HOME_STORES, ["全聯", "蝦皮", "7-11", "星巴克", "Uber Eats", "momo", "家樂福", "中油"]);
    assert.deepEqual(
      resolveHomeStores(data, null).map((s) => s.name),
      DEFAULT_HOME_STORES
    );
  });

  test("舊存檔（熱門清單裡挑的店名陣列）照存的順序讀得進來", () => {
    assert.deepEqual(
      resolveHomeStores(data, ["中油", "全聯", "7-11"]).map((s) => s.label),
      ["中油", "全聯", "7-ELEVEN"]
    );
  });

  test("名單外、資料裡有的店可以加，排在最後，格子名稱用店名", () => {
    const next = addHomeStore(["全聯"], "大創");
    assert.deepEqual(next, ["全聯", "大創"]);
    assert.deepEqual(resolveHomeStores(data, next).at(-1), { name: "大創", label: "大創" });
  });

  test("資料裡沒有的店就算存了也不顯示（算不出回饋）", () => {
    assert.deepEqual(resolveHomeStores(data, ["全聯", "不存在的店"]).map((s) => s.name), ["全聯"]);
  });

  test("已在名單或滿 8 間不加", () => {
    assert.deepEqual(addHomeStore(["全聯"], "全聯"), ["全聯"]);
    const full = DEFAULT_HOME_STORES.slice();
    assert.equal(full.length, HOME_STORES_MAX);
    assert.equal(addHomeStore(full, "大創"), full);
  });

  test("刪除：拿掉那一間；全刪光存的是空陣列，不會變回預設", () => {
    assert.deepEqual(removeHomeStore(["全聯", "大創"], "全聯"), ["大創"]);
    assert.deepEqual(removeHomeStore(["全聯"], "全聯"), []);
    assert.deepEqual(resolveHomeStores(data, []), []);
  });

  test("排序：往前、往後移一格；頭尾移不出去", () => {
    const list = ["全聯", "大創", "鼎泰豐"];
    assert.deepEqual(moveHomeStore(list, 1, -1), ["大創", "全聯", "鼎泰豐"]);
    assert.deepEqual(moveHomeStore(list, 1, 1), ["全聯", "鼎泰豐", "大創"]);
    assert.equal(moveHomeStore(list, 0, -1), list);
    assert.equal(moveHomeStore(list, 2, 1), list);
    assert.deepEqual(list, ["全聯", "大創", "鼎泰豐"]); // 不改原本的
  });

  test("壞掉的存檔（重複、非字串、不是陣列）不會出錯", () => {
    assert.deepEqual(resolveHomeStores(data, ["全聯", "全聯", 3, null]).map((s) => s.name), ["全聯"]);
    assert.deepEqual(resolveHomeStores(data, "全聯").map((s) => s.name), DEFAULT_HOME_STORES);
  });
});
