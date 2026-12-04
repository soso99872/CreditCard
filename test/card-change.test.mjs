import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { loadAllData } from "../src/engine/index.mjs";
import { buildCardChangeModel, renderCardChange, EXPIRY, NEXT_START } from "../src/guide/card-change.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const readJson = async (p) => JSON.parse(await readFile(path.join(ROOT, p), "utf8"));
const data = await loadAllData({ baseUrl: "data/", fetchJson: (p) => readJson(p) });
const model = buildCardChangeModel(data);
const html = renderCardChange(model, "2026-12-04");

describe("換卡攻略 card-changes-2027", () => {
  test("條數、張數由資料算出，標題裡的數字要跟著改", async () => {
    const guide = (await readJson("data/guides.json")).find((g) => g.slug === "card-changes-2027");
    assert.ok(guide.title.includes(`${model.ruleCount} 條`), `標題寫 ${guide.title}，資料算出 ${model.ruleCount} 條`);
    assert.ok(html.includes(`>${model.ruleCount}<`) && html.includes(`>${model.cardCount}<`));
    assert.equal(model.announced.length + model.pending.length, model.cardCount);
  });

  test("AC-13：每張卡二選一；已公布的每條 2027 規則都附官方來源、起日 2027-01-01 以後", () => {
    for (const c of model.announced) {
      assert.ok(c.announced.length > 0);
      for (const a of c.announced) {
        assert.ok(a.validFrom >= NEXT_START && /^https:\/\//.test(a.sourceUrl), c.id);
      }
    }
    for (const c of model.pending) assert.ok(html.includes(c.name), `沒公布的卡要列出：${c.id}`);
    assert.ok(html.includes("銀行還沒公布 2027 規則"));
  });

  test("卡名已含銀行簡稱時不重複加（例：不出現「滙豐 滙豐」）", () => {
    for (const c of model.announced) assert.ok(!html.includes(`${c.bank} ${c.bank}`), `${c.bank} 重複`);
    assert.ok(model.announced.some((c) => c.name.startsWith(c.bank)), "資料裡要有卡名含銀行名的卡，這條才有測到");
  });

  test("只寫「到期」，不寫取消、縮水、結束、沒了", async () => {
    const md = await readFile(path.join(ROOT, "content/guides/card-changes-2027.md"), "utf8");
    assert.doesNotMatch(html + md, /取消|縮水|結束|沒了/);
    assert.ok(html.includes(`${EXPIRY.slice(5).replace("-", "/")} 到期`));
  });

  test("「調升／調降」只出現在新舊兩份規則都有的列", () => {
    for (const c of model.announced) for (const a of c.announced) if (a.diff) assert.notEqual(a.oldRate, null);
    for (const c of model.pending) assert.ok(!html.includes(`${c.name}（調`));
  });
});
