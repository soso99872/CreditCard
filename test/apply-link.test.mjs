// 辦卡入口（sprint 018 第 19 段 4e）：有官網辦卡網址才給，沒有回 null
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyLink } from "../src/ui/apply-link.mjs";

const basics = JSON.parse(readFileSync(new URL("../data/card-basics.json", import.meta.url), "utf8"));

test("有官網辦卡網址：回傳該網址", () => {
  const url = applyLink(basics, "cathay-cube", "find");
  assert.ok(url.startsWith("https://"));
  assert.equal(url, basics.cards.find((c) => c.cardId === "cathay-cube").applyUrl);
});

test("基本資料有這張卡但沒有辦卡網址：回 null", () => {
  const noUrl = basics.cards.find((c) => !c.applyUrl);
  assert.ok(noUrl, "資料裡應有一張沒辦卡網址的卡（元大 Hello Kitty）");
  assert.equal(applyLink(basics, noUrl.cardId, "mycards"), null);
});

test("沒這張卡、沒資料、網址不是 https：回 null", () => {
  assert.equal(applyLink(basics, "no-such-card", "find"), null);
  assert.equal(applyLink(null, "cathay-cube", "find"), null);
  assert.equal(applyLink({ cards: [{ cardId: "x", applyUrl: "javascript:void(0)" }] }, "x", "find"), null);
});
