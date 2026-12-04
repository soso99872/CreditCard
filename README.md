# 刷哪張（cardpick）

輸入消費商家或類別，依全台發卡銀行官方公布的回饋規則推薦信用卡。詳見 `../PRD.md`。

## 環境需求

- Node.js 24 以上（找卡與我的卡純用內建模組；攻略中心用 Astro 建置，建置前要先 `npm ci`）

## 附近商家（地圖）

按「附近商家」才載入本機的 Leaflet（`vendor/leaflet/`）、OpenStreetMap 圖磚與 Overpass API 查附近店家，全部免金鑰；頁面載入時不發任何地圖請求。

台灣境內（含澎湖、金門、馬祖）先讀 `data/merchants-geo.json`（事先抓好的「商家庫有的店」位置，約 130KB gzip）查 300 公尺內的店，1 秒內出結果，狀態列會寫資料日期；範圍內查無、在國外、檔案載入失敗才退回 Overpass 輪替。清單底部「查更多店家（含小店）」按了才走 Overpass。

### 更新商家位置檔

```bash
npm run build:merchants   # 約 1～3 分鐘（一次向 Overpass 抓全台約 10 萬筆店家，再只留對得到商家庫的）
```

什麼時候跑：`data/merchants.json` 新增商家或別名後、以及每週一次（店家開關會變）。overpass-api.de 常 502，腳本會依序換下一台；全部失敗會印出各台錯誤並不寫檔。跑完會印筆數、各商家前 10 名與檔案大小（目標 gzip ≤ 300KB），把更新後的檔案一起 commit。

## 資料格式

見 `data/SCHEMA.md`。

## 指令

在本目錄（`product/`）下執行：

```bash
npm start           # 啟動靜態伺服器（預設 http://localhost:8080/，可用 PORT 環境變數改埠號）
npm test            # 執行單元測試（node --test）
npm run validate    # 驗證 data/ 下的資料（必填欄位、網域白名單、id 重複、日期格式等）
npm run precheck    # 資料疑點預檢（可能違反資料整理檢查清單的規則），交主管檢核前先跑
npm run freshness   # 列出檢核日期過舊（>90 天）或即將到期（14 天內）的規則
npm run coverage    # 印出涵蓋清單彙總（銀行數、收錄／未收錄卡數與原因）
npm run build:merchants  # 重抓 OSM 產生 data/merchants-geo.json（見「附近商家」）
```

`validate`、`freshness`、`coverage` 都可以加參數指定資料目錄，方便對 fixture 測試：

```bash
npm run validate -- test/fixtures/valid
npm run freshness -- test/fixtures/freshness --today=2026-10-10
npm run coverage -- test/fixtures/valid
```

- `validate`：資料完整時 exit code 0；有問題時 exit code 1，並印出檔名、卡片 id、規則 id 與原因。除了 `data/banks/*.json` 本身的欄位，也會檢查：
  - `data/issuers.json` 本身的結構（必須是陣列；`id` 唯一且為小寫英數與連字號；`name` 非空；`officialDomains` 為非空字串陣列且不含 `http(s)://` 或路徑；`cardListUrl` 須是合法 `https` URL，且網域要在自己的 `officialDomains` 內；`batch` 必須是 1、2 或 3）。這項檢查不需要 `data/banks/` 存在也會執行。
  - `data/banks/` 有資料但 `data/issuers.json` 不存在，或某銀行的 `bankId` 不在 `issuers.json` 內，都視為錯誤（無法確認官方網域白名單）。
- `precheck`：啟發式檢查，列出「疑點」（例如原文提到登錄但 conditions 沒寫、原文有結束日但 `validTo` 為 null、原文提到指定通路卻用 category）與「提示」（只有一般消費的卡）。預設一律 exit 0；加 `--strict` 時有疑點就 exit 1。可用 `--bank dbs,hsbc` 只看指定銀行。
- `freshness`：可用 `--today=YYYY-MM-DD` 指定「今天」，方便寫可重現的測試；不指定則用系統當天日期。
- `coverage`：統計 `issuers.json` 銀行數、各銀行收錄／未收錄卡片數，以及未收錄原因清單。

### 攻略分享圖（og:image）

`node scripts/make-og.mjs [slug…]` 依 `data/guides.json` 產生 `public/og/<slug>.png`（1200×630）。需要全域 `@playwright/cli`（`npm i -g @playwright/cli`）與本機 Chrome；不加專案依賴，Cloudflare 建置不跑它（Linux 沒中文字型）。**新增或改標題的攻略要跑一次並 commit PNG**（`npm test` 會檢查每篇都有 PNG）。

## 目錄結構

```
product/
  data/
    SCHEMA.md              資料格式說明
    categories.json         類別清單
    issuers.json            發卡銀行與官方網域白名單（T04）
    merchants.json          商家庫與別名（T08）
    category-keywords.json  類別關鍵字（T08）
    banks/<銀行id>.json      每家銀行的卡片與規則（T05～T07）
  scripts/
    lib.mjs                 共用工具（日期、網域、資料載入）
    validate.mjs            資料驗證
    precheck.mjs            資料疑點預檢
    freshness.mjs           保鮮報告
    coverage.mjs            涵蓋清單彙總
    server.mjs              靜態伺服器（npm start）
  src/                      推薦引擎與網頁介面（T02、T03）
  test/
    fixtures/               測試用假資料
    tools.test.mjs           scripts/ 的單元測試
```
