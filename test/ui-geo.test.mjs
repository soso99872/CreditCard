import { test, describe } from "node:test";
import assert from "node:assert/strict";

import { geoErrorReason, knownPosition, rememberPosition, locate, GEO_DENIED_HELP } from "../src/ui/geo.mjs";

describe("src/ui/geo.mjs — 定位共用", () => {
  test("錯誤碼轉原因：1 拒絕、3 逾時、2 拿不到", () => {
    assert.equal(geoErrorReason(1), "denied");
    assert.equal(geoErrorReason(3), "timeout");
    assert.equal(geoErrorReason(2), "unavailable");
  });

  test("拿到的位置 5 分鐘內可重用，過了就不用", () => {
    rememberPosition({ lat: 25, lng: 121.5 }, 1000);
    assert.deepEqual(knownPosition(1000 + 4 * 60000), { lat: 25, lng: 121.5 });
    assert.equal(knownPosition(1000 + 6 * 60000), null);
  });

  test("被拒絕的說明：iPhone Safari、Android Chrome 各一句，最後叫使用者回來按「定位我」", () => {
    assert.match(GEO_DENIED_HELP, /iPhone Safari/);
    assert.match(GEO_DENIED_HELP, /Android Chrome/);
    assert.match(GEO_DENIED_HELP, /定位我/);
  });

  test("locate：預設可用 1 分鐘內的快取位置；「定位我」傳 maximumAge 0 一定重新要", async () => {
    const seen = [];
    globalThis.navigator ??= {};
    const had = Object.getOwnPropertyDescriptor(globalThis, "navigator");
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: { geolocation: { getCurrentPosition: (ok, _err, opts) => (seen.push(opts), ok({ coords: { latitude: 25, longitude: 121 } })) } },
    });
    try {
      assert.deepEqual(await locate(), { here: { lat: 25, lng: 121 } });
      await locate({ maximumAge: 0 });
      assert.equal(seen[0].maximumAge, 60000);
      assert.equal(seen[1].maximumAge, 0);
    } finally {
      Object.defineProperty(globalThis, "navigator", had);
    }
  });
});
