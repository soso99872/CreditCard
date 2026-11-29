// sprint 012 C 段（老闆 2026-11-26 11:26）：同一張卡只列一次；只差切方案的卡，開關關列方案並寫「需切換：方案名」，開關開列基本、不標限制。
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";

import { recommend } from "../src/engine/recommend.mjs";
import { loadAllData } from "../src/engine/data-loader.mjs";
import { buildResultList, isPlanDup, needText, planItem } from "../src/ui/result-list.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const readJson = async (p) => JSON.parse(await readFile(path.join(ROOT, p), "utf8"));
const data = await loadAllData({ baseUrl: "data/", fetchJson: readJson });
const list = (query, onlyDirect) => buildResultList(recommend({ ...data, query, today: "2026-11-28" }).recommendations, onlyDirect);

describe("真資料：同一張卡只列一次", () => {
  for (const query of ["Mia C'bon", "全聯", "蝦皮", "加油", "海外"]) {
    for (const onlyDirect of [true, false]) {
      test(`${query}／只看無腦刷${onlyDirect ? "開" : "關"}：cardId 不重複`, () => {
        const ids = list(query, onlyDirect).map((r) => r.cardId);
        assert.ok(ids.length > 0);
        assert.equal(new Set(ids).size, ids.length);
      });
    }
  }

  test("Mia C'bon CUBE：關＝1.2%「需切換：固定回饋」；開＝0.3%、不標限制", () => {
    const off = list("Mia C'bon", false).filter((r) => r.cardId === "cathay-cube");
    assert.equal(off.length, 1);
    assert.equal(off[0].rate, 1.2);
    assert.equal(off[0].group, "gated");
    assert.equal(needText(off[0]), "需切換：固定回饋");
    assert.deepEqual(planItem(off[0]), { kind: "required", text: "需切換：固定回饋" });

    const on = list("Mia C'bon", true).filter((r) => r.cardId === "cathay-cube");
    assert.equal(on.length, 1);
    assert.equal(on[0].rate, 0.3);
    assert.equal(on[0].group, "direct");
    assert.equal(planItem(on[0]), null);
  });
});

describe("needText／planItem", () => {
  const rec = (o) => ({ cardId: "x", group: "gated", effectiveRate: 1, plan: "", conditionTags: [], ...o });

  test("方案卡沒有比基本好的方案：只剩基本那列，不標任何限制", () => {
    const out = buildResultList([rec({ group: "direct", effectiveRate: 1 })], false);
    assert.equal(out.length, 1);
    assert.equal(out[0].group, "direct");
    assert.equal(needText(out[0]), "");
    assert.equal(planItem(out[0]), null);
  });

  test("切方案加其他門檻：兩段都寫", () => {
    assert.equal(needText(rec({ plan: "A 方案", conditionTags: ["plan", "asset", "register"] })), "需切換：A 方案；需要：資產門檻");
  });

  test("有 plan 標籤但沒方案名：照舊寫「需要：切換方案」", () => {
    assert.equal(needText(rec({ conditionTags: ["plan"] })), "需要：切換方案");
  });

  test("沒有 plan 標籤的方案名（卡別、級距）歸說明，不當限制", () => {
    assert.deepEqual(planItem(rec({ group: "direct", plan: "大大（基本）" })), { kind: "info", text: "方案：大大（基本）" });
  });
});

describe("isPlanDup（要注意不重複列方案）", () => {
  const cube = { plan: "固定回饋", conditionTags: ["plan"] };
  test("已列「需切換：固定回饋」時，原文「需切換至固定回饋方案」算重複", () => {
    assert.equal(isPlanDup(cube, "需切換至固定回饋方案"), true);
  });
  test("其他條件、或方案只是卡別名（沒有 plan 標籤）時不算重複", () => {
    assert.equal(isPlanDup(cube, "需登錄"), false);
    assert.equal(isPlanDup({ plan: "固定回饋", conditionTags: [] }, "需切換至固定回饋方案"), false);
  });
  test("方案名帶級距（Level／LEVEL N）時，原文只寫方案本名也算重複", () => {
    assert.equal(isPlanDup({ plan: "玩數位 Level 3", conditionTags: ["plan"] }, "需切換至玩數位方案"), true);
    assert.equal(isPlanDup({ plan: "Chill刷 LEVEL 1", conditionTags: ["plan"] }, "需於 Richart Life App 切換至Chill刷（正卡人歸戶，每日限轉換一次）"), true);
  });
  test("講切換但不是換到這個方案的限制（鎖定期、生日月）要留著", () => {
    assert.equal(isPlanDup({ plan: "固定回饋", conditionTags: ["plan"] }, "切換後鎖定至2026/12/31"), false);
    assert.equal(isPlanDup({ plan: "慶生月", conditionTags: ["plan"] }, "限正卡人生日當月切換"), false);
  });
  test("全部資料：要切方案的規則裡，提到換到該方案的句子都不再重複列", async () => {
    const { readdirSync, readFileSync } = await import("node:fs");
    const dir = new URL("../data/banks/", import.meta.url);
    const left = [];
    const walk = (o) => {
      if (!o || typeof o !== "object") return;
      if (Array.isArray(o)) return o.forEach(walk);
      if (o.plan && Array.isArray(o.conditions) && (o.conditionTags || []).includes("plan")) {
        const base = o.plan.split(/\s/)[0]; // 跟被測函式不同的切法：取第一個詞
        for (const t of o.conditions) if (/切換/.test(t) && t.includes(base) && !isPlanDup(o, t)) left.push(`${o.plan}｜${t}`);
      }
      Object.values(o).forEach(walk);
    };
    for (const f of readdirSync(dir)) walk(JSON.parse(readFileSync(new URL(f, dir), "utf8")));
    assert.deepEqual(left, []);
  });
});
