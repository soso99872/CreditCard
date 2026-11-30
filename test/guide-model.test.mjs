// sprint 011 T02：商家攻略頁資料模型
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";

import { recommend } from "../src/engine/recommend.mjs";
import { loadAllData } from "../src/engine/data-loader.mjs";
import { visibleCondition } from "../src/ui/condition-kind.mjs";
import { buildResultList, planItem } from "../src/ui/result-list.mjs";
import { buildGuideModel } from "../src/guide/model.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const readJson = async (p) => JSON.parse(await readFile(path.join(ROOT, p), "utf8"));
const load = () => loadAllData({ baseUrl: "data/", fetchJson: readJson });
const data = await load();
const guides = await readJson("data/guides.json");
const TODAY = "2026-11-30";
const recs = (d, today) => recommend({ ...d, query: "蝦皮", cardIds: null, today, amount: 3000 }).recommendations;

describe("guides.json", () => {
  test("AC-02：每筆只有 merchantId，且商家存在", () => {
    assert.ok(guides.length > 0);
    for (const g of guides) {
      assert.deepEqual(Object.keys(g), ["merchantId"]);
      assert.ok(data.merchants.some((m) => m.id === g.merchantId));
    }
  });
});

describe("buildGuideModel", () => {
  test("AC-01：卡名、回饋率、上限、條件、到期日＝同日 recommend() 輸出", () => {
    const model = buildGuideModel(data, { merchantId: "shopee", today: TODAY });
    assert.equal(model.merchant, "蝦皮購物");
    for (const [key, onlyDirect] of [["direct", true], ["all", false]]) {
      const expect = buildResultList(recs(data, TODAY), onlyDirect).slice(0, 10);
      assert.ok(expect.length > 0);
      assert.equal(model[key].length, expect.length);
      model[key].forEach((row, i) => {
        const r = expect[i];
        assert.equal(row.cardName, r.cardName);
        assert.equal(row.rateText, r.rateText);
        assert.equal(row.capText, r.capText);
        assert.equal(row.validTo, r.validTo);
        assert.equal(row.checkedAt, r.checkedAt);
        const allowed = [...r.conditions.map(visibleCondition), planItem(r)?.text];
        for (const n of row.notes) assert.ok(allowed.includes(n.text), n.text);
      });
    }
  });

  test("引擎每筆都帶 validTo（沒有就 null）", () => {
    const rs = recs(data, TODAY);
    assert.ok(rs.every((r) => "validTo" in r));
    assert.ok(rs.some((r) => r.validTo === "2026-12-31"));
  });

  test("找不到商家回傳 null", () => {
    assert.equal(buildGuideModel(data, { merchantId: "nope", today: TODAY }), null);
  });

  test("AC-02：fixture 改某規則 rate，模型數字跟著變", async () => {
    const fx = await load();
    const top = buildGuideModel(fx, { merchantId: "shopee", today: TODAY }).all[0];
    const card = fx.cards.find((c) => c.name === top.cardName);
    const rule = card.rules.find((r) => r.rawReward && `${r.rate}%` === top.rateText);
    rule.rate = 77;
    const after = buildGuideModel(fx, { merchantId: "shopee", today: TODAY }).all;
    assert.ok(after.some((r) => r.rateText === "77%" && r.cardName === top.cardName));
  });

  test("AC-03：validTo 2026-11-30 的規則在 2026-12-01 不出現", async () => {
    const fx = await load();
    const before = buildGuideModel(fx, { merchantId: "shopee", today: TODAY });
    const target = fx.cards.find((c) => c.name === before.all[0].cardName);
    assert.ok(before.all.some((r) => r.cardName === target.name));
    for (const r of target.rules) r.validTo = "2026-11-30";
    const onLast = buildGuideModel(fx, { merchantId: "shopee", today: "2026-11-30" });
    assert.ok(onLast.all.some((r) => r.cardName === target.name));
    const next = buildGuideModel(fx, { merchantId: "shopee", today: "2026-12-01" });
    assert.ok(!next.all.some((r) => r.cardName === target.name));
    assert.ok(!next.direct.some((r) => r.cardName === target.name));
  });

  test("AC-03：2027-01-01 實算（真資料 2026-12-31 到期的規則已失效）", () => {
    const now = buildGuideModel(data, { merchantId: "shopee", today: TODAY });
    const later = buildGuideModel(data, { merchantId: "shopee", today: "2027-01-01" });
    const bonus = (m) => m.all.filter((r) => r.capText.includes("加碼上限")).length;
    console.log(`AC-03 實算：2026-11-30 direct=${now.direct.length} all=${now.all.length} 加碼卡=${bonus(now)}；2027-01-01 direct=${later.direct.length} all=${later.all.length} 加碼卡=${bonus(later)}`);
    assert.ok(later.all.every((r) => !r.validTo || r.validTo >= "2027-01-01"));
    assert.ok(later.all.length <= now.all.length);
  });

  test("AC-05：updated＝顯示卡最舊 checkedAt", () => {
    const m = buildGuideModel(data, { merchantId: "shopee", today: TODAY });
    const dates = [...m.direct, ...m.all].map((r) => r.checkedAt);
    assert.equal(m.updated, dates.reduce((a, b) => (b < a ? b : a)));
    assert.ok(dates.every((d) => d >= m.updated));
  });

  test("某組沒卡：directEmpty／allEmpty 為 true 且陣列為空", async () => {
    const fx = await load();
    fx.cards = fx.cards.map((c) => ({ ...c, rules: (c.rules || []).map((r) => ({ ...r, conditionTags: [...(r.conditionTags || []), "asset"] })) }));
    const m = buildGuideModel(fx, { merchantId: "shopee", today: TODAY });
    assert.equal(m.direct.length, 0);
    assert.equal(m.directEmpty, true);
    assert.equal(m.allEmpty, false);
    const none = buildGuideModel({ ...fx, cards: [] }, { merchantId: "shopee", today: TODAY });
    assert.equal(none.allEmpty, true);
    assert.equal(none.updated, null);
  });
});
