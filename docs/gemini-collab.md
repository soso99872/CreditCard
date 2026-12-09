# Gemini 協作做法（省 token 版）

> 2026-12-09 寫。依據：Google 官方文件（下方連結，2026-12-09 讀）＋「我的點數」頁兩次實測（紀錄：`design-proposals/neon-test/README.md`）。
> 工具：`node C:/agent/tools/gemini-gen.mjs design|image ...`（付費金鑰，一天上限 30 次），花費用 `node C:/agent/tools/gemini-spend.mjs` 看。總部的用法說明在 `C:\sideProject\company\ui-guidelines.md` 第 32～33 行。
> 這份先放在刷哪張；別的產品也用得到，之後要不要搬到總部 `company/` 由老闆決定。

## 1. 什麼事交給 Gemini

| 交給它 | 不要交給它 |
|---|---|
| 單一畫面的**方向稿**（單檔 HTML），當成給老闆挑的其中一張 | 直接改產品程式、把它的 HTML 搬進產品（只當參考稿） |
| 生圖：封面、底圖（字和數字由程式疊） | 卡片回饋、點數價值這類**一定要正確的資料**：沒給的它會自己編（實測 2 把台新 Point 的「最划算」編成換超商餐飲券） |
| 同一個需求出 2～3 個不同版面來比較 | 整站健檢、改規格、判斷規則對不對（它看不到 repo，只能看我們塞給它的東西） |

## 2. 提示怎麼寫（實測過）

1. **只給設計 token，不給 DESIGN.md 全文**。直接從 `styles.css` 的 `:root` 抽一張約 12 行的表：顏色（每個寫用途）、卡色、陰影、字級、圓角，再加一句風格。
   - 原因：DESIGN.md 約 4.9 萬位元組，輸入多了約 17 倍，而且裡面有舊段落。實測 1 照全文做，用的是**舊的藍色主色**（DESIGN.md 第 2 節還沒跟上 018 的墨綠色票）；實測 2 只給 token 表，配色、膠囊按鈕、四格分頁都對。
2. **功能條列要寫出每一格的真實內容**，不要只寫欄位名。只寫「最划算用法」，它就會自己編內容。
3. **結尾固定一句**：「只輸出 HTML，不解釋。單一畫面、不要 JavaScript、不要外部資源。每張卡片最多 N 行字。」（實測 2 的頁面字數 701，實測 1 是 1,091、原稿 1,041）
4. 範本：`design-proposals/neon-test/prompts/`（`features.txt`＋`tokens.txt` 合成 `b-short.txt`）。換頁面時照這兩段重寫。

## 3. 錢花在哪（重點：思考 token）

官方價格（[定價頁](https://ai.google.dev/gemini-api/docs/pricing)，每百萬 tokens，美元）：

| 模型 | 輸入 | 輸出（**含思考**） | 快取讀取 |
|---|---|---|---|
| gemini-4-neon | 3.00 | 15.00 | 0.15（只有隱式快取） |
| gemini-3.8-flash | 0.75 | 3.75（2027-01-01 起漲成 1.50／7.50） | 0.075 |
| gemini-3.5-flash-lite | 0.30 | 2.50 | 0.03 |

實測（gemini-4-neon，同一頁需求；1 美元＝32 台幣）：

| | 總 tokens | 輸入（推算） | 輸出含思考（推算） | 花費 | 花多久 |
|---|---|---|---|---|---|
| 1 長提示（DESIGN.md 全文） | 43,174 | 約 15,900 | 約 27,200 | 約 NT$14.6 | 201 秒 |
| 2 精簡提示（token 表＋功能條列） | 18,861 | 約 900 | 約 17,900 | 約 NT$8.7 | 115 秒 |

輸入、輸出怎麼來的：`gemini-gen.mjs` 只印總 tokens，所以用 `gemini-spend.mjs` 前後的花費差，加上總 tokens，兩條式子解出來（花費只到 0.1 元，誤差約 ±300 tokens）。

**結論**：精簡提示把輸入省掉 9 成以上，但錢主要花在輸出，輸出裡又以思考為主。每張方向稿預估：
- 現在的工具（思考預設 high）：約 **NT$9／張**。
- 再省的辦法（**都還沒試**；要改 `gemini-gen.mjs`，那是阿福的工具，要老闆同意）：
  - 設 `thinking_level: "low"`（Neon 最低只能 low，不能關）。官方建議用這個壓成本，不要用 `max_output_tokens` 硬切：硬切會拿到半截 HTML，而且照樣收錢（[thinking 文件](https://ai.google.dev/gemini-api/docs/thinking)）。〔推測〕輸出可以再少一截，品質要實測。
  - 換 gemini-3.8-flash：同樣的 token 數約 NT$2；設計品質還沒比過。
- 隱式快取（[caching 文件](https://ai.google.dev/gemini-api/docs/caching)）：Gemini 4 預設開，命中的部分只收 5%，門檻 4,096 tokens。做法是把不變的部分（token 表、規則）放最前面，`thinking_level` 與 system instruction 每次一樣。精簡提示只有約 900 tokens，**不到門檻，用不上**；只有同一天連出好幾張、而且共用一大段開頭時才有意義。
- System instruction（`system_instruction` 欄位）一樣算輸入 token（[tokens 文件](https://ai.google.dev/gemini-api/docs/tokens)），不會比較便宜，好處只有方便固定開頭、吃到快取。

## 4. 收到稿之後要做的

- 用本機 http server 開（file:// 會被擋），playwright-cli 截 390 與 1280／1440。全頁截圖時，固定在底部的分頁列會出現在圖中間，這是截圖造成的，不是稿的問題。
- 對照 `styles.css` 的 `:root`（不要只看 DESIGN.md）檢查：有沒有自己發明顏色、字有沒有小於 12px、按鈕是不是膠囊、分頁名稱對不對、**資料是不是它編的**。
- 回報寫明哪張是 Gemini 出的、這次花多少（`gemini-spend.mjs` 前後各跑一次相減）。
