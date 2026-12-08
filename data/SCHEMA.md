# 資料格式說明

本文件定義 `data/` 目錄下各檔案的結構。所有任務（T02～T08）皆依此格式讀寫資料。

## 目錄結構

```
data/
  categories.json          類別清單（本檔，T01 產出，固定不變）
  issuers.json             發卡銀行與官方網域白名單（T04 產出）
  merchants.json           商家庫與別名（T08 產出）
  category-keywords.json   類別關鍵字（T08 產出）
  point-rules.json         點數規則表（sprint 014 T02，我的卡頁用）
  savings-days.json        蝦皮省錢日（sprint 014 T04，攻略頁用）
  index.json               銀行資料檔清單，供瀏覽器載入（T02 的 build-index.mjs 產生）
  banks/
    <銀行 id>.json         每家銀行一檔（T05～T07 產出）
```

## `categories.json`

類別清單，`id` 一經指定不可變更（其他檔案以 id 參照）。

```json
[{ "id": "convenience-store", "name": "超商" }]
```

固定包含以下 22 個類別：超商（`convenience-store`）、量販超市（`supermarket`）、咖啡（`coffee`）、餐飲（`dining`）、外送（`delivery`）、網購（`online-shopping`）、交通（`transport`）、加油（`gas`）、百貨（`department-store`）、旅遊住宿（`travel`）、娛樂影音（`entertainment`）、藥妝（`pharmacy`）、海外（`overseas`）、行動支付（`mobile-payment`）、日本（`japan`）、電影院（`cinema`）、韓國（`korea`）、泰國（`thailand`）、新加坡（`singapore`）、美洲（`americas`）、歐洲（`europe`）、一般消費（`general`）。

`japan`（日本）用於卡片針對日本消費（例如日本當地加碼、日系通路）的專屬規則；官方規則若寫明「日本消費」而非泛稱「海外」，應使用 `japan` 而非 `overseas`，不可用 `overseas` 代替。`korea`（韓國）、`thailand`（泰國）、`singapore`（新加坡）、`americas`（美洲）、`europe`（歐洲）比照 `japan` 的用法：官方規則寫明針對該國家或地區（而非泛稱「海外」）時使用，不可用 `overseas` 代替。`cinema`（電影院）用於卡片針對電影院（含指定影城連鎖，若官方是指定特定影城名單則應改用 `merchant`）的專屬規則。

`parent`（選填）：上位類別 id。目前 `coffee`、`delivery` → `dining`，`cinema` → `entertainment`。查下位類別時，上位類別的 `category` 規則也一併比對（同回饋率時下位專屬優先，規則的 `excludeMerchants` 照樣生效）。`validate` 檢查 parent 指向存在的類別且不成環。

`general` 是特殊類別 id，代表「卡片的一般消費回饋」，不透過類別關鍵字比對，只用於規則的 `scope.type: "general"`。

## `issuers.json`（T04 產出）

發卡銀行清單與官方網域白名單，用於驗證 `sourceUrl` 是否可信。

```json
[
  {
    "id": "cathay",
    "name": "國泰世華銀行",
    "officialDomains": ["cathaybk.com.tw", "cathay-cube.com.tw"],
    "cardListUrl": "https://www.cathaybk.com.tw/...",
    "batch": 1
  }
]
```

- `id`：銀行代號，對應 `data/banks/<id>.json` 的檔名與 `bankId`。
- `officialDomains`：官方網域清單（含子網域視為符合，例如白名單含 `cathaybk.com.tw` 時，`www.cathaybk.com.tw` 視為符合）。
- `batch`：1、2 或 3，對應 T05～T07 的分批。

## `data/banks/<銀行 id>.json`（T05～T07 產出）

```json
{
  "bankId": "cathay",
  "cardListUrl": "銀行官網信用卡列表 URL",
  "checkedAt": "2026-10-10",
  "coverage": [
    { "cardName": "CUBE 卡", "status": "included", "cardId": "cathay-cube" },
    { "cardName": "亞洲萬里通聯名卡", "status": "excluded", "reason": "哩程卡，本期不收錄" }
  ],
  "cards": [
    {
      "id": "cathay-cube",
      "name": "CUBE 卡",
      "verified": true,
      "sourceUrl": "卡片官方介紹頁",
      "pointValue": { "unit": "小樹點", "twdPerPoint": 1, "sourceUrl": "...", "checkedAt": "2026-10-10" },
      "rules": [
        {
          "id": "cathay-cube-general",
          "plan": "",
          "scope": { "type": "general" },
          "rate": 0.3,
          "rawReward": "0.3% 小樹點",
          "cap": null,
          "conditions": [],
          "validFrom": "2026-01-01",
          "validTo": null,
          "sourceUrl": "...",
          "checkedAt": "2026-10-10"
        },
        {
          "id": "cathay-cube-digital-l2",
          "plan": "玩數位方案 Level 2",
          "scope": { "type": "merchant", "merchants": ["蝦皮購物", "momo購物網"], "basis": "merchant-list" },
          "rate": 3,
          "rawReward": "3% 小樹點",
          "cap": { "amount": 1000, "unit": "point", "period": "month" },
          "conditions": ["需切換至玩數位方案", "需設定帳戶自動扣繳"],
          "validFrom": "2026-10-01",
          "validTo": "2026-11-30",
          "sourceUrl": "...",
          "checkedAt": "2026-10-10"
        }
      ]
    }
  ]
}
```

### 欄位規則

- `bankId`：必填，須與檔名（不含 `.json`）及 `issuers.json` 中的 `id` 一致。
- `checkedAt`（頂層）：本檔案（涵蓋清單）整理時的查閱日期，格式 `YYYY-MM-DD`。
- `coverage`：列出該銀行官網上**所有發行中**的信用卡，不限於收錄的卡。
  - `status`：`included` 或 `excluded`。
  - `cardId`：`included` 時必填，對應 `cards[].id`。
  - `reason`：`excluded` 時必填，中文說明（例如「哩程卡，本期不收錄」「純聯名權益卡」「已停發」「頁面為 PDF，無法確認回饋規則」）。
- `cards[].id`：全站唯一（跨銀行也不可重複），建議 `<銀行 id>-<卡片代稱>`。
- `cards[].verified`：布林，標記這張卡的資料是否已完整核對過官方頁（主管通過 T15 第二步後設為 `true`）。**沒有這個欄位視為 `false`**（草稿卡，尚未逐項核對）；有填時必須是布林值。推薦引擎（`recommend()`）與 `loadAllData()` **預設只使用 `verified === true` 的卡**，草稿卡仍保留在檔案中、會通過 `validate`，但不會出現在推薦清單裡。需要讓預覽頁或測試看到草稿卡時，呼叫端要明確加上 `includeUnverified: true` 選項（見下方「字串正規化規則」前的「`verified` 與草稿卡」一節），不會自動顯示。
- `cards[].sourceUrl`：卡片官方介紹頁，網域必須在該銀行 `officialDomains` 內。
- `cards[].pointValue`：若回饋為點數，填點數換算新台幣的規則；現金回饋可省略此欄位。
- `cards[].rewardUnit`（選填，字串）：這張卡回饋的單位。現金回饋類填「現金回饋」、刷卡金填「刷卡金」、點數填點數名稱（有 `pointValue` 時必須與 `pointValue.unit` 一致；原文錯字照正確寫法，例：台新Point）。原文只寫「回饋」、使用者自選單位等判斷不了的不填。由 `node scripts/reward-unit.mjs --write` 產生。
  - 規則層可另填 `rules[].rewardUnit`，只在該條規則單位跟卡不同時用（例：樂虎卡指定通路回 tigerpoints）。
- `cards[].networks`（sprint 018，選填）：這張卡有哪些卡組織，`visa`、`mastercard`、`jcb`、`amex`、`unionpay` 的陣列，照官網原文填，查不到不填。有 2 個以上，加卡時才問使用者是哪一個。
- `cards[].rules`：每張卡至少一條 `scope.type === "general"` 的規則。
  - `id`：全站唯一，建議 `<卡片 id>-<說明>`。
  - `plan`：方案或等級名稱，單一方案的卡可填空字串 `""`。
  - `scope.type`：
    - `general`：一般消費，無需其他欄位。
    - `category`：`scope.categories` 為 `categories.json` 中的 id 陣列。只有在官方是以行業別或 MCC 判定時才能用 `category`；官方若是列出具體商家名單，不可用 `category` 放大範圍，應改用 `merchant`。建議填 `scope.basis: "mcc"` 註明判定依據；`precheck` 會把沒有 `basis` 的 `category` 規則列為疑點（不是 `validate` 的硬性錯誤，因為既有資料尚未全部補上）。
    - `merchant`：`scope.merchants` 為官方公告上的商家名稱陣列（照官方寫法，比對時經由 `merchants.json` 別名表解析）；`scope.basis` 為 `mcc` 或 `merchant-list`。
  - `scope.excludeMerchants`（選填，字串陣列）：只用於 `category` 與 `general` 規則。填官方明列不適用的商家名稱（照官方寫法，經 `merchants.json` 名稱／別名解析）；查詢的商家屬於名單時，該規則不適用，引擎改用同卡其他適用規則（例如 general）。`validate` 要求每個名稱都對得到 `merchants.json`（verified 卡）。例：`"scope": { "type": "category", "categories": ["supermarket"], "basis": "mcc", "excludeMerchants": ["全聯"] }`
  - `scope.excludeRegions`／`scope.onlyRegions`（選填，地區分類 id 陣列：japan、korea、thailand、singapore、americas、europe）：只用於 `categories` 含 `overseas` 的規則。查地區分類（例如搜「歐洲」）時，引擎會把只標 `overseas` 的規則也納入比對；官方明列不含某地區填 `excludeRegions`（例：`["europe"]`），官方限定某些地區才適用填 `onlyRegions`。`excludeRegions` 可整區排除；`onlyRegions` 只列「分類名稱與關鍵字」都完整涵蓋的地區（例如 americas 含「美洲」「america」關鍵字，官方只含美加就不能列）。地區只被部分涵蓋（例如只含歐洲四國、美加）時，不要列進 `onlyRegions`（寧可不顯示，也不能對不在名單內的國家給錯的回饋率）。查「海外」本身不受這兩欄影響。
  - `network`（sprint 018，選填）：這條規則只限某個卡組織（值同 `networks`）。使用者選了卡組織（`cardpick:card-choice`），不同卡組織的規則就跳過；沒選照全部算。
  - `rate`：換算成新台幣後的回饋百分比數字（`3` 代表 3%）。點數回饋需先用 `pointValue.twdPerPoint` 換算成等值 % 再填入；`rawReward` 保留官方原文寫法（例如「3% 小樹點」），供人工核對。
  - `cap`：`null` 代表無上限；否則為 `{ amount, unit, period }`：
    - `unit`：`TWD` 或 `point`。
    - `period`：`month`、`quarter`、`billing-cycle`、`campaign`、`year`、`per-transaction` 之一。
  - `baseRate`（sprint 012，選填數字）：不受上限的基本回饋 %（例：基本 1%＋加碼 3%、上限只算加碼，填 `1`）。`0`＝上限套整個回饋率；不填＝未確認（引擎照舊 min(rate×金額, cap)）。介於 0 和 `rate` 之間。回饋（元）＝ baseRate×A ＋ min((rate−baseRate−Σsub.rate)×A, cap) ＋ Σ min(sub.rate×A, sub.cap)，基本與加碼並行。原文只說「超過上限改以一般 1% 計」這類接力寫法不建模型，不填。由 `scripts/split-base-rate.mjs` 產生（`--write` 寫回），判斷不了的寫在該腳本的覆寫表。
  - `subCaps`（sprint 012，選填）：`[{ rate, cap: { amount, unit, period } }]`，加碼裡另有自己上限的部分（例：滙豐 Live+ 通路加碼 3% 上限 888 點、自動扣繳加碼 1% 另有 200 點）。只能出現在有 `cap` 且有 `baseRate` 的規則，且 baseRate＋Σsub.rate ≤ rate。
  - `conditions`：中文短標籤陣列，沒有條件則為 `[]`（畫面上不顯示）。
  - `conditionTags`（sprint 010）：字串陣列，標出這條規則要滿足哪幾類條件才拿得到。列舉 `asset`（資產、存款、大戶、特定帳戶或身分資格）、`autopay`（自動扣繳／授扣）、`ebill`（電子帳單）、`newcard`（新戶、首刷）、`plan`（切換或選擇方案）、`quota`（限量、名額）、`register`（登錄、連結會員、綁定指定 App 或支付）、`spend`（消費金額門檻或任務；單筆門檻須大於 500 元）。**依字母排序、不重複**，沒有則為 `[]`。verified 卡每條規則都必填，`validate` 會檢查。由 `scripts/tag-conditions.mjs` 產生（`--write` 寫回），關鍵字判斷不了的寫在該腳本的覆寫表。
  - `capGroup`（選填，字串）：同一組共用上限的規則填同一個名稱。本期只定義、不填資料。
  - `validFrom`：`YYYY-MM-DD`，或 `null`（代表官方頁沒有寫明起日，引擎視為已生效）。**只有官方真的沒寫起日時才能填 `null`，不得自行編造或推算起日**；官方若有寫起日（即使只是活動公告日），一律照官方填寫。
  - `validTo`：`null` 代表官方未載明結束日；否則為 `YYYY-MM-DD`，且不得早於 `validFrom`（`validFrom` 為 `null` 時不檢查此項）。
  - `sourceUrl`：必填，網域必須在該銀行 `officialDomains` 內（含子網域）。
  - `checkedAt`：必填，`YYYY-MM-DD`，實際查閱官方頁面的日期。
  - `sourceType`（v2.4）：`"official"`（沒寫視為 official）或 `"third-party"`。官方規則照上面 `sourceUrl` 的白名單規則；第三方規則見下。
  - 第三方規則（`sourceType: "third-party"`）：
    - `sourceUrl`：必填，必須是 https，**不檢查官方網域白名單**。
    - `sourcePublishedAt`：必填，`YYYY-MM-DD`，文章發布或更新日；不得晚於 `checkedAt`，且距 `checkedAt` 不超過 90 天。
    - `secondSourceUrl`、`secondSourcePublishedAt`：選填，但有填就要兩個都填；第二來源必須是 https、網域與 `sourceUrl` 不同，日期規則同上。
    - `sourceNote`：選填，兩來源數字不一致時的說明。
    - 期間要涵蓋整理日：`validFrom` 若有值不得晚於 `checkedAt`，`validTo` 若有值不得早於 `checkedAt`。
    - 例外：官方已公告、起日在整理日之後的規則（例：2027-01-01 起），填 `"announcedAhead": true`（只限 `sourceType` 為官方），`validFrom` 才可晚於 `checkedAt`；引擎照 `validFrom` 到期才生效，之前不會被推薦。
    - v2.1 的 `officialUnavailableReason` 與「一定要 2 個來源」不再必填。
  - 引擎推薦結果會帶出 `sourceType`、`sourcePublishedAt`、`secondSourceUrl`、`secondSourcePublishedAt`（沒有的為 `null`，`sourceType` 預設 `official`）。`npm run freshness` 另列「第三方文章日期超過 90 天」，`npm run coverage` 另印 verified 卡中全官方來源與含第三方規則的張數。
  - `verified: true` 在 v2.4 的意思是「整理完成、可以推薦」，有沒有核對過官方看規則的 `sourceType`。

## `merchants.json`（T08 產出）

```json
[{ "id": "pxmart", "name": "全聯", "aliases": ["全聯福利中心", "PX Mart"], "category": "supermarket" }]
```

- `id`：全站唯一。
- `aliases`：別名陣列，比對時與 `name` 一起視為相同商家（正規化後比對，見下）。
- `category`：所屬類別 id，用於「類別」規則比對與推測類別顯示。必須是 `categories.json` 的 id，且不可為 `general`。
- `overseas`（選填，布林）：`true` 代表真海外商家（台灣沒有門市，例如 Harrods）。未標＝境內。只有標了 `overseas` 且類別是日本／韓國等地區分類的商家，查詢時才會套泛用海外（`overseas` 類別）規則。台灣也有門市的日韓品牌（HANDS、Loft、ABC-MART 等）要改成它在台灣的實際類別，不要留在地區分類。
- `name` 放品牌通稱（例如「星巴克」），英文名、官方全名、常見簡稱放 `aliases`；英文品牌（Starbucks、FamilyMart、Carrefour 等）也要收，供附近商家（OpenStreetMap 店名）比對。
- 同一家的不同寫法合併成一筆，不要拆成兩個商家；同一個正規化名稱不能同時出現在兩個商家。
- `npm run validate` 會檢查：id 不重複、category 有效、正規化名稱不重複；並檢查 verified 卡的 `merchant` 規則商家名稱都對得上（名稱或別名）。對不上時列出「銀行檔／卡片／規則 id／商家名」並 exit 1，請在這裡補商家或別名。草稿卡（未 verified）不檢查。

## `category-keywords.json`（T08 產出）

```json
{ "coffee": ["咖啡", "cafe", "coffee"], "gas": ["加油站", "加油"] }
```

- 鍵為 `categories.json` 的 id（`general` 除外），值為關鍵字陣列，每個類別至少 3 個關鍵字。
- 鍵的順序就是比對優先順序（查詢字串含任一關鍵字即判定該類別，先中先贏），所以較具體的類別排前面、泛用的餐飲排後面。

## `verified` 與草稿卡（T14）

- 卡片的 `verified` 欄位（布林）標記資料是否已完整核對過官方頁；缺少視為 `false`（草稿卡）。
- `src/engine/data-loader.mjs` 的 `loadAllData()` 與 `src/engine/recommend.mjs` 的 `recommend()`，預設（`includeUnverified` 不傳或為 `false`）只會回傳／使用 `verified === true` 的卡；草稿卡不會出現在推薦清單中，但仍完整保留在 `data/banks/*.json` 檔案裡（`loadAllData()` 的回傳值不含被濾掉的草稿卡，只有檔案裡還留著）。
- 若預覽頁或測試需要看到草稿卡（例如核對尚未 `verified` 的資料），呼叫時明確傳入 `includeUnverified: true`：
  ```js
  const data = await loadAllData({ baseUrl: "data/", includeUnverified: true });
  const { recommendations } = recommend({ ..., cards: data.cards, includeUnverified: true });
  ```
  兩處都要傳才能讓草稿卡出現在結果中（`loadAllData` 控制資料是否攤平進 `cards`，`recommend` 再控制計算時是否納入）。

## 字串正規化規則（T02 實作，供資料整理時參考命名一致性）

比對商家名稱前，一律：全形轉半形、轉為小寫、移除空白與連字號（`-`）。例如「７－１１」「7-11」「711」正規化後相同。

## 日期格式

所有日期欄位（`checkedAt`、`validFrom`、`validTo`）皆為 `YYYY-MM-DD`（ISO 8601 日期），必須是合法日期（例如不可為 `2026-02-30`）。

## `osm-categories.json`（T18a）

```json
{ "amenity": { "cafe": "coffee" }, "shop": { "convenience": "convenience-store" } }
```

- 第一層是 OpenStreetMap 標籤鍵（`amenity`、`shop`、`tourism`），第二層是標籤值 → `categories.json` 的類別 id。
- 供 `src/engine/nearby.mjs` 的 `parseNearby` 在店名對不到商家庫時，依 OSM 類型推測類別（`category-guess`，`by: "osm-tag"`）。對不到的店為 `general`。
- 類別 id 必須存在於 `categories.json`（`test/nearby.test.mjs` 會檢查）。

## `point-rules.json`（sprint 014 T02）

「我的卡」頁的點數規則卡資料，第一批 6 種點數。邏輯在 `src/mycards/point-rules.mjs`（`pointRuleCards` 依使用者的卡去重輸出）；格式檢查在 `scripts/validate.mjs` 的 `validatePointRules`。

```json
{
  "checkedAt": "2026-11-30",
  "rules": [{
    "id": "cathay-xiaoshudian",
    "unit": "小樹點",
    "name": "國泰小樹點（信用卡）",
    "checkedAt": "2026-11-30",
    "sourceUrl": "https://…",
    "pointValue": { "twd": 1, "text": "1 點 = 1 元", "evidence": "official" },
    "uses": [{ "text": "即時折抵：1 點折抵 1 元", "evidence": "official" }],
    "miles": {
      "available": true,
      "programs": [{ "airline": "長榮", "points": 380, "miles": 1000, "costPerMile": 0.38, "from": "2027-01-01", "to": "2027-12-31", "evidence": "official" }],
      "items": [{ "text": "…", "evidence": "inferred" }]
    },
    "expiry": { "rule": { "kind": "per-batch", "years": 3, "monthBased": true }, "items": [{ "text": "…", "evidence": "official" }] }
  }]
}
```

- `unit`：必須等於某張卡的 `rewardUnit`（卡層或規則層）；不重複。
- `sourceUrl`：https 網址；`null` 只給還沒有官網原句的規則（現金回饋），這種規則底下不能有 `official`。項目可有自己的 `sourceUrl` 蓋過規則層的。
- `sourceLabel`：選填。官方來源只是某張卡的範例時寫明（例：`"玉山 U Bear 範例"`），我的卡頁連結顯示「官方來源（玉山 U Bear 範例）」；沒寫就顯示「官方來源」。
- `evidence`：`official`（官方頁讀到）或 `inferred`（推測，畫面要寫「未經官方確認」）。每個 `pointValue`、`uses[]`、`miles.items[]`、`miles.programs[]`、`expiry.items[]` 都要有。
- `miles.programs[]`：`points` 點換 `miles` 哩，`from`／`to` 是方案期間；`costPerMile` ＝ `pointValue.twd × points ÷ miles`（驗證會對），不知道或不顯示填 `null`。
- `expiry.rule`（給第二期到期提醒用，可程式判斷）：`kind` 為 `per-batch`（每筆各自算，帶 `years`／`months`／`days`，`monthBased: true` 表示以月計、算到該月月底）、`all-at-once`（`days` 天、`from: "last-earn"` 從最後一次獲得起算，全部一起到期）或 `none`（不會到期）。
- 資料裡沒有的單位（例：現金積點、OPENPOINT）由 `pointRuleCards` 輸出 `status: "pending"`「這種點數的用法還沒整理」。

## `savings-days.json`（sprint 014 T04）

蝦皮省錢攻略頁（`/guide/shopee/`）的近期省錢日。邏輯在 `src/guide/model.mjs` 的 `buildSavingsModel`；格式檢查在 `scripts/validate.mjs` 的 `validateSavingsDays`。

```json
[{ "name": "雙 12 領券", "start": "2026-11-14", "end": "2026-12-12", "dataDate": "2026-12-01", "sourceUrl": "https://shopee.tw/blog/1212-sale/", "note": "（可選）" }]
```

- `start`、`end`：YYYY-MM-DD，`start` ≤ `end`；單日活動兩個一樣。
- `dataDate`：查官方頁的日期；`sourceUrl`：https 網址（官方頁）。
- 過濾：`end` < 今天的不顯示（訖日當天仍顯示），建置時與瀏覽器各算一次。「下一個省錢日」＝還沒結束的第一筆（依 `start` 排）；名稱含「領券」且進行中的，會帶進第 1 步。

## 文章清單 `guides.json`（sprint 015 T06）

攻略中心的文章清單（頂層是陣列）。檢查在 `scripts/validate.mjs` 的 `validateGuides`；文章內文放 `content/guides/<slug>.md`（T07）。

```json
[{ "merchantId": "shopee", "slug": "shopee", "type": "channel", "title": "…", "summary": "一句話摘要", "tags": ["蝦皮"], "keywords": ["shopee"], "checkedAt": "2026-12-04", "relatedCards": ["cathay-shopee"], "sources": ["https://…"] }]
```

- `slug`：網址代號 `/guide/<slug>/`，小寫英數加連字號，不重複，發布後不改。
- `type`：只能是 `points`（點數攻略，哩程用標籤）、`channel`（通路攻略）、`card-change`（換卡攻略）、`news`（活動快訊）。
- `title`、`summary` 非空；`tags`、`keywords` 字串陣列（可空）；`checkedAt`：最後核對日 YYYY-MM-DD。
- `relatedCards`：卡 id 陣列，每個都要在 `data/banks/` 存在；`sources`：官方來源 https 網址，至少 1 個。
- `merchantId`（可選）：商家攻略頁（`build-guides.mjs`、即時區塊）用，要是 `merchants.json` 的 id；蝦皮那筆保留。

## 優惠 `offers.json`（sprint 015 T06）

```json
{ "schemaVersion": 1, "items": [{ "id": "shopee-1212-2026", "title": "…", "type": "news", "merchants": ["shopee"], "cards": [], "startDate": "2026-11-14", "endDate": "2026-12-12", "sourceUrl": "https://shopee.tw/blog/1212-sale/", "checkedAt": "2026-12-04", "keywords": ["蝦皮", "雙12"] }] }
```

- `id`：小寫英數加連字號，不重複；`type` 目前只有 `news`（活動快訊）；`title` 非空；`keywords` 字串陣列。
- `startDate`、`endDate`、`checkedAt`：YYYY-MM-DD；`endDate` 不早於 `startDate`。
- `merchants`、`cards`：陣列（可空），裡面的 id 要在 `merchants.json`、`data/banks/` 存在。
- `sourceUrl`：銀行或商家官方的 https 網址，內容要對得上標題與日期。
- 過期判斷：`endDate` 早於今天才算過期（結束日當天仍顯示）；優惠不單獨成頁。

## 搜尋索引 `search-index.json`（建置產物，不手寫）

`scripts/build-search-index.mjs` 在建置時寫到 `dist/search-index.json`（`build-public.mjs` 會呼叫；`--today=YYYY-MM-DD` 可覆寫建置日，預設台灣時間今天）。

```json
{ "schemaVersion": 1, "builtFor": "2026-12-04", "guides": [{ "slug", "type", "title", "summary", "tags", "keywords", "checkedAt" }], "offers": [{ "id", "title", "merchants", "cards", "startDate", "endDate", "sourceUrl", "keywords" }] }
```

- `guides`：`guides.json` 每篇的搜尋欄位；`offers`：`endDate >= builtFor` 的優惠（還沒開始的也收，畫面標「X 月 X 日開始」）。
- 瀏覽器載入後在本機比對，不送伺服器；`schemaVersion` 不是 1 時畫面要顯示「資料更新中」。

## 卡面圖 `card-images.json` 與 `card-images/`（sprint 015 T15）

```json
{ "schemaVersion": 1, "items": [{ "cardId": "cathay-cube", "file": "cathay-cube.webp", "sourceUrl": "https://www.cathay-cube.com.tw/…/cards", "sourceType": "bank", "fetchedAt": "2026-12-04", "imageUrl": "https://…/CUBE Card.png", "note": "（可選）取哪個配色、有無裁切" }] }
```

- 老闆 2026-12-02 核准用銀行卡面圖：先抓銀行官網，官網沒有才拿競品（Money101、卡優）。圖不自己畫、不連外站，存在 `data/card-images/<cardId>.webp`。
- `cardId`：要在 `data/banks/` 存在，不重複；`file`：`<cardId>.webp`，檔案要在 `data/card-images/`。
- `sourceUrl`：找到這張圖的頁面（https，必填，供人工比對）；`sourceType`：`bank`（銀行官網）或 `competitor`（競品）；`fetchedAt`：抓取日 YYYY-MM-DD。
- `imageUrl`、`note`：可選，不驗；`imageUrl` 是原圖網址，`note` 記取了哪個配色或裁切。
- 圖檔規格：寬 320、高 202（約 1.586:1）、WebP、每張約 20KB 內。直式卡面加 `--rotate` 轉 90 度成橫式；轉檔用 `node scripts/make-card-image.mjs <來源檔> <cardId> [--crop 左,上,寬,高] [--rotate]`。
- `faces`（sprint 018，選填）：同一張卡有多款卡面時才寫，至少 2 款；`[{ id, name, file, network?, sourceUrl?, imageUrl?, fetchedAt? }]`。第一款就是預設卡面，`file` 要跟外層 `file` 一樣；其他款檔名 `<cardId>--<款 id>.webp`。`network`：這款卡面印了哪個卡組織（例如 CUBE 三款），選卡面就等於選卡組織。加卡時多款卡面才多一步讓使用者挑。
- 檢查在 `scripts/validate.mjs` 的 `validateCardImages`。畫面還沒使用這些圖（之後由攻略文章與近期優惠用）；沒有圖的卡，畫面要用 `--sunken` 方塊加銀行簡稱代替。

## 熱門卡基本資料 `card-basics.json`（sprint 018）

```json
{ "schemaVersion": 1, "checkedAt": "2026-12-08", "cards": [{ "cardId": "cathay-cube", "sourceUrl": "https://www.cathaybk.com.tw/…/cube", "rewardsUntil": "2026-12-31", "annualFee": ["官網原文…"], "applyUrl": "https://…" }] }
```

- 看卡彈窗用的介紹（年費、回饋總覽、方案、權益、申辦條件、辦卡）。目前收熱門 20 張，選法記在總部 `sprints/018-cardpick-new-layout/card-basics-raw.md`。
- 文字欄位 `annualFee`（年費）、`feeWaiver`（免年費條件）、`highlights`（回饋總覽）、`plans`（方案）、`perks`（權益）、`eligibility`（申辦條件）：都是非空字串陣列，**每句都是官網原文，一字不改**；官網沒寫或讀不到就不放這個欄位，畫面也不顯示。
- `sourceUrl`：這些原文出自哪一頁；`applyUrl`（選填）：官網辦卡網址。兩個都要是 https，網域在該卡銀行的 `officialDomains` 內（含子網域）。找不到官方辦卡網址就不放，畫面不放辦卡鈕。
- `rewardsUntil`（選填）：回饋總覽、方案引用的活動最早到期日 `YYYY-MM-DD`；過了這天畫面不顯示 `highlights`、`plans`。
- 畫面要拿辦卡網址一律叫 `src/ui/apply-link.mjs` 的 `applyLink(basics, cardId, 來源頁)`，不要直接讀 `applyUrl`（之後換分潤連結只改那裡）。
- 檢查在 `scripts/validate.mjs` 的 `validateCardBasics`；逐字核對官網用總部 `sprints/018-cardpick-new-layout/scripts/check-basics.mjs`。
