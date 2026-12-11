# DESIGN.md：刷哪張（cardpick）

這份文件定義「刷哪張」長什麼樣子。所有介面改動都照這裡的變數與元件做；要新增樣式時先延伸既有的，真的要新增就寫進來。
通用規則（無障礙、手機、表單、AI 味）在總部的 `company/ui-guidelines.md`，這裡不重複。

T12-2b（2026-10-15）：老闆改選**風格提案 D「錢包」**（`design-proposals/d-wallet.html`，組長做的，參考 Apple 錢包），取代原本選定的 C（第 0～1 版見 git 歷史）。本文件整份改寫，全面套用 D。

- 產品類型：工具型 App（輸入商家 → 看推薦清單），單頁
- 主題：只有淺色。暫不做深色模式（PRD 未要求）
- CSS：`styles.css`，顏色與字體一律用 `:root` 變數（見第 2、3 節），不寫死色碼或字級堆疊在個別規則裡；例外見第 2、3 節末段說明
- 畫面：`index.html`；動態產生的元素在 `src/ui/app.mjs`（一律 `createElement` + `textContent`，不用 `innerHTML` 塞資料）
- 可測的純邏輯抽成 `src/ui/` 下的小模組（`card-color.mjs`、`bank-name.mjs` 等），各自有對應的 `test/ui-*.test.mjs`

## 1. 風格一句話

介面本身安靜中性，顏色主要留給「卡」：每張卡用 `bankColor()` 的色條或小方塊代表。品牌主色只點在「最划算」小標與第 1 名回饋率。sprint 012 T08 起結果改成方向 B（`design-proposals/012/B.html`，參考 lifehunter.net 的「結論一句＋比較表」）：第 1 名卡名是全頁最大的字、底下一行試算金額，要注意放旁邊白框；其餘名次是滿寬比較表，點一列展開看條件。原本的實體卡面＋收據＋卡堆（風格 D「錢包」）已拿掉。

## 2. 顏色

介面本身（背景、面板、文字、邊框）一律用下列 `:root` 變數，不寫死色碼。

| 用途 | 變數 | 值 | 用在哪裡 |
|---|---|---|---|
| 背景 | `--bg` | `#f2f1ee` | 頁面底色 |
| 面板 | `--surface` | `#ffffff` | 搜尋框、金額欄、收據、對話框、建議清單 |
| 內凹底 | `--sunken` | `#e8e6e1` | 查詢範圍切換底、類別快選鈕、各種中性橫幅、我的卡片清單項目 |
| 主要文字 | `--text` | `#1b1b1a` | |
| 次要文字 | `--text-2` | `#57554f` | 副標、說明文字、次要連結 |
| 最淡文字 | `--text-3` | `#6e6b62` | 檢核日期、頁尾、空狀態（主管 2026-10-16 退件建議：原 `#8b887f` 在 `--bg` 底上對比約 3.1，調深到對比 4.7 以上） |
| 分隔線 | `--hairline` | `rgba(27,27,26,.08)` | 收據裡的虛線分隔、icon-button hover 底 |
| 焦點框 | `--focus` | `#1b1b1a` | 一般元素的 `:focus-visible` 外框（搜尋框例外，用 `--brand`） |
| 品牌主色 | `--brand` | `#1f55c9` | 主要按鈕 `.btn`（含「查這裡」過期時）、第 1 名收據回饋率 `.rate` 與「最划算」小標文字、搜尋框聚焦外框。白字在上面對比 6.56；在 `--bg` 上 5.81。老闆 2026-11-25 參考 bubugrow 加；色相（藍）跟 `--warn`（橘）、`--error`（紅）、`--gain`（綠）分開 |
| 品牌淺底 | `--brand-soft` | `#e3eafa` | 只給「最划算」小標底（`--brand` 字在上面 5.44）。不整片上色、不上卡面、不上情境入口 |
| 回饋金額 | `--gain` | `#1d7a48` | 只用在「約可拿回 N 元」 |
| 錯誤 | `--error` / `--error-bg` / `--error-line` | `#8a1f11` / `#fdecea` / `rgba(138,31,17,.28)` | 資料載入失敗橫幅（唯一需要用色警示的地方） |

**卡片顏色不是 `:root` 變數，是 JS 依銀行動態算出來的**（老闆 2026-10-15 決定，取代原本「全部統一色相、只用明度分名次」的第一版做法）：

- 公式與色相表在 `src/ui/card-color.mjs`：8 個固定色相 `[178, 212, 335, 150, 248, 24, 290, 5]`，飽和度與明度固定 `hsl(h 36% 30%)`。
- 配色依據是**這次推薦結果裡銀行第一次出現的順序**：第 1 名的銀行用第一個色相，同一家銀行永遠同色，不同銀行不同色；超過 8 家銀行就循環使用。用完整推薦清單（不是被「預設前 10 名」截斷後的子集）算順序，這樣按「顯示全部」展開更多卡片時，已經在畫面上的卡片顏色不會跟著變。
- 這 8 個色相在 `hsl(h 36% 30%)` 下，白字對比全部在 6 以上（已用公式驗算，見 `src/ui/card-color.mjs` 的測試）。
- 之後要換色盤，只改 `src/ui/card-color.mjs` 的 `CARD_HUES` 這一個陣列。

規則：
- 顏色只有三處：「卡」（卡面 `.card-face`：有圖用官網卡面，沒圖是 `bankColor()` 銀行色卡，見第 5 節「卡面圖」）、品牌色（只上面表列的幾處）、狀態色（錯誤紅、新鮮度橘、回饋金額綠）；查詢面板、情境入口、橫幅一律中性灰黑。
- 草稿、資料核對中兩種狀態刻意不上色（`--sunken` + `--text-2`），不跟錯誤（紅）混在一起，不拿品牌色或錯誤紅來表示——這兩種狀態是「還沒核對完」，不是「出問題」。
- 綠色（`--gain`）只表示「拿到的回饋金額」，不拿來表示成功、推薦或好壞。

**不走 `:root` 變數、保留字面值的例外**（照抄 d-wallet.html 本來就有的用法，不是自己發明）：
- sprint 012 T08 拿掉實體卡面、卡堆後，原本的 `#333` 保底、卡面白字、金色晶片漸層、卡堆白色焦點框都已刪除；（sprint 016 起 `.card-dot` 已由 `.card-face` 取代。）

## 3. 字體與字級

- 單一字體堆疊 `--font`：`-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif`，不分標題內文（照抄 d-wallet.html，沒有另外分標題字體）。系統字，不載入網路字型。
- 字級比例 1.25，16px 基準：

| 變數 | 值 | 用在哪裡 |
|---|---|---|
| `--fs-caption` | 0.75rem | 檢核日期、頁尾、標籤、空狀態 |
| `--fs-small` | 0.875rem | 內文、按鈕、提示文字、收據內文 |
| `--fs-body` | 1rem | 一般內文基準 |
| `--fs-title` | 1.75rem | `.hero-title`（第一屏大標「這筆刷哪張最划算？」h1，28px、字重 700；sprint 009 T07） |
| `--fs-brand` | 1.0625rem | `.brand-name`（品牌列「刷哪張」，17px、字重 700） |
| `--fs-h3` | 1.25rem | 卡面卡名、對話框標題、icon-button 符號 |
| `--fs-h2` | 1.5625rem | 目前保留，尚無元件使用 |
| `--fs-display` | 3rem | 第 1 名回饋率 `.rate`，全頁最大的數字 |

- 回饋率、金額、序號、檢核日期一律加 `.num`（`font-variant-numeric: tabular-nums; letter-spacing: -0.01em;`）。
- 搜尋框 `.search input`（1.125rem）與金額欄 `.amount input`（1rem）不走上面的字級表，照抄 d-wallet.html 原本就沒有 tokenize 這兩處——它們是「這個輸入框該多大才好按、才不會在 iOS 聚焦時被放大」的實用考量，不是內容層級，所以沒有強制套進比例尺。

## 4. 間距、圓角、層次

- 版面寬度（sprint 012 T08）：手機單欄最大 440px；768～959px 主欄 640px 置中。≥ 960px：`.app` 最大 1120px（內距 32px，1440 視窗內容約 1056px，同 lifehunter 約 1088px 的內容欄），整頁靠同一條左邊線。首頁（`.is-home`，還沒查詢）：頁首照舊撐滿 1120 容器（品牌靠左、我的卡片靠右），大標、搜尋、地圖連結、情境入口、快捷、頁尾收成 720px 一欄**置中**，大標上方 `clamp(24px, 9vh, 96px)`、大標與快捷標題置中、chip 與頁尾置中排（sprint 012 T11，老闆嫌「窄窄一條靠左、右邊空一大片」）；查詢後（`.is-searching`）`.app` 變 grid：960～1199 頁首一列、搜尋＋工具列一列；≥ 1200 頁首用 `display: contents`，品牌、搜尋、金額、範圍、開關、我的卡片併成頂端一列。答案區 `.answer` 左 `1fr`、右要注意白框 440px（沒有要注意時單欄），下面比較表滿寬。
- 間距：區塊之間用 `.app` 本身的 `gap: 20px`（flex column）；查詢面板內部各列 `gap: 10px`；卡堆項目內距、收據內距照各元件既有的 px 值（照抄 d-wallet.html，沒有另外抽成變數——這些是單一元件內部的構圖細節，不是跨元件共用的系統值）。
- 圓角：搜尋框／收據／卡面 16px；對話框 20px；查詢範圍切換、金額欄、建議清單、卡堆項目、我的卡片清單項目 12～14px；按鈕一律 999px（膠囊）；icon-button 50%（圓形）。
- 層次：只用陰影表達層次，不用邊框（`--shadow-surface` 給面板、`--shadow-card` 給實體卡與對話框），跟 d-wallet.html 一致；錯誤橫幅例外，用 `box-shadow: inset 0 0 0 1px var(--error-line)` 畫一圈內縮的警示框，不是傳統 `border`。

## 5. 元件

| 元件 | class / id | 長相與用法 |
|---|---|---|
| 頁首（品牌列） | `.app-header`（`.app-title`：`.brand-name` + `#checked-at`；右側 `#open-my-cards-btn`） | 小品牌列（sprint 009 T07）：左「刷哪張」17px／700＋同一行小字核對日（取全部資料裡最新的 `checkedAt`，寫「M/D 核對」；超過 14 天橘色加「・可能已更新」、45 天以上紅色加「・可能過期」，見 `checkedAtBadge`）；右側原本的「我的卡片 N」文字鈕已併進共用導覽（見「導覽」一節，sprint 014 T01）。資料載入失敗時日期隱藏 |
| 第一屏大標 | `.hero-title`（`#hero-title`，`h1`） | 「這筆刷哪張最划算？」28px／700，只在空狀態露出；查詢後（`.app.is-searching`）改成視覺隱藏、螢幕閱讀器仍讀得到，讓出第一屏給結果 |
| 情境入口 | `.scenario-row`（`#scenario-list`）、`.scenario-card` | 空狀態搜尋框下 4 張等寬小卡「超商／網購／加油／海外（入口與結果標題用同一詞，海外也含海外網購）」（類別 `convenience-store`、`online-shopping`、`gas`、`overseas`，資料裡沒有就不顯示；清單在 `quick-picks.mjs` `SCENARIOS`）：白底＋`--shadow-surface`、14px 圓角、80px 高、26px 線條圖示（stroke SVG，`aria-hidden`）＋14px／600 字。點了＝查該類別，跟點 chip 同一條路徑。中性色，不上品牌色 |
| 載入中提示 | `#loading-hint` | 資料還沒載入完成前顯示「載入中…」，載入成功或失敗後都會隱藏 |
| 錯誤橫幅 | `.banner.banner-error`（`#load-error`，`role="alert"`） | 資料載入失敗時取代查詢區；唯一用紅色的狀態 |
| 草稿提示橫幅 | `.banner.banner-neutral`（`#draft-banner`） | 網址帶 `?draft=1` 時固定顯示，中性灰黑 |
| 資料核對中橫幅 | `.banner.banner-neutral`（`#checking-banner`） | 資料載入成功、但目前沒有任何張 verified 卡時顯示（不是 `?draft=1`），取代開發者文案「請確認資料目錄…」；查詢功能仍可用，只是結果一定是空的（主管 T14 建議） |
| 搜尋區 | `<form class="query" id="query-form">` | T19 拆成兩塊：搜尋框＋建議清單（這個 form，有結果時手機上 sticky）、其餘條件（`.query-tools`，見下）。拆成兄弟元素是因為 sticky 只在父層範圍內有效 |
| 查詢條件 | `.query-tools`（`#query-tools`） | 單欄 grid，由上到下：快捷區（未輸入時）→ 工具列（查詢範圍＋金額）→ 比對提示 → 類別快選（找不到商家時）；`margin-top:-10px` 抵銷 `.app` 的 gap，維持與搜尋框 10px |
| 搜尋框 | `.search`（`#query-input`） | 白底圓角 16px、陰影，左側圖示，label 視覺隱藏（`sr-only` 手法）；有輸入時右側出現清除鈕 `.search-clear`（44×44 點擊範圍、16px × 圖示，清空後焦點回輸入框）；原生清除叉叉關掉避免重複 |
| 搜尋列固定 | `.has-result .query`（< 960px）、`.is-stuck` | 有結果時手機與平板搜尋列 `position: sticky; top: 0`，`--bg` 底，用負 margin 抵消內距，沒固定時位置與原本相同；捲動超過 24px 加 `.is-stuck`（底線＋淡陰影）。桌機雙欄第一屏本來就看得到，不固定 |
| 常用商家／最近查詢 | `.quick-section`、`.quick-group`、`.quick-label`、`.chip-row`、`.quick-chip`（`#quick-list`、`#recent-list`） | 只在未輸入時顯示，由上到下：情境入口、最近查詢、常用商家（只放商家：全聯、7-11、全家、星巴克、蝦皮、麥當勞；加油、海外在情境入口）（有查詢就收起，把第一屏留給結果）。`.quick-chip` 是白底（`--surface`）＋陰影膠囊、44px 高、600 粗；點一下直接出結果（商家用名稱查，類別直接依類別查）。「最近查詢」（`.quick-chip--recent`）最多 5 筆、存 localStorage、可「清除」，用 `--sunken` 凹底＋時鐘小圖示跟「常用」的浮起白底分開。常用清單在 `src/ui/quick-picks.mjs`，資料裡沒有的商家或類別不顯示 |
| 附近商家入口 | `#nearby-btn.nearby-link` | 空狀態搜尋框下一行小文字連結「或用地圖找附近的店」（定位針線條圖示＋底線文字，44px 高點擊範圍）；查詢後隱藏（`.is-searching`），點開附近商家面板，規則見「附近商家面板（T18b）」一節 |
| 商家即時建議 | `.suggestion-list`（`#merchant-suggestions`） | 搜尋框**正下方、文件流內**展開，不是絕對定位覆蓋——這樣才不會蓋住下面的查詢範圍、金額欄位（主管 T17 建議）。最多 8 筆，商家與類別一起列：類別排前面（最多 3 筆），項目左側多一顆 `.suggestion-kind`「類別」小標籤（`--sunken` 底、caption）；點了直接查詢並收起 |
| 工具列 | `.controls`（`#query-controls`） | 金額、查詢範圍、「只看無腦刷」開關。手機：金額＋範圍並排、開關自己一列；≥ 768 三個排一列（150px／220px／auto，≥ 960 查詢後 140／200／auto）。空狀態不顯示，查詢出結果後才出現 |
| 查詢範圍 | `.segmented`（fieldset + radio） | 「我的卡片／全部卡別」雙格切換，選中格白底＋陰影，照抄 d-wallet.html |
| 金額欄 | `.amount` | `NT$` 字樣＋數字輸入，白底圓角陰影；焦點環畫在外層 `.amount`（`:focus-within`），不是 input 本身（d-wallet.html 原本的做法，見第 2 節例外） |
| 我的卡片管理 | `<dialog id="my-cards-dialog" class="my-cards-dialog">` | 原生 `<dialog>`＋`showModal()`，20px 圓角、陰影、半透明深色 `::backdrop`；內容：已加入張數、清單（`.chip-item`）、搜尋加卡（`.field` + `.search-results`）。原生 `<dialog>` 自帶 Esc 關閉與焦點鎖定，另有右上角 `.icon-button` 關閉鈕（PRD 6.1「我的卡片管理改成抽屜或對話框」） |
| 比對提示 | `.hint`（`#match-hint`） | 小字，說明輸入被比對成哪個商家或類別 |
| 類別快選鈕 | `.category-quick-picker`、`.category-quick-list`、`.category-quick-btn`、`.category-more-btn` | 查無商家、也推測不出類別時顯示在一般消費排行上方的膠囊按鈕（目前共 21 顆）。< 768px 預設只顯示 6 顆常用類別（超商、量販超市、咖啡、餐飲、外送、加油），其餘收在「更多類別」後面；≥ 768px 全部展開、不顯示「更多類別」。目前選到的類別若剛好屬於被收起來的那批，面板會自動強制展開（不會讓使用中的選項被藏起來）；「一般消費」本身是保底狀態、不畫成按鈕，不算在這個規則裡 |
| 加卡提示 | `.banner.banner-inline`（`#empty-my-cards`） | 「我的卡片」是空的、而且已經查詢時才顯示（空狀態不顯示，T07）；一行小字＋文字鈕（`.link-button`），不是橫幅底色。文案分兩種（主管 T17 建議）：真的沒加過卡顯示「『我的卡片』還沒有加入任何卡片」；已加過卡但目前全部看不到（例如存的是草稿卡 id、沒開 `?draft=1`）顯示「你加入的卡片目前還沒通過核對、暫時看不到」 |
| 結果標題 | `.result-title`（`#result-title`） | 「在 {商家}，刷這張」／「依名稱推測的 {類別}，刷這張」／「依你選的 {類別}，刷這張」／「找不到符合的類別，以一般消費排序」，依 `match.type` 決定。從附近商家點進來、類別是系統推測的（`state.via`）改寫成「依店家類型推測 {店名} 為 {類別}，刷這張」／「{店名} 對不到商家，以一般消費排序」，輸入框放店名，不寫「你選的」 |
| 第 1 名：答案 | `.answer`（`#top`）、`.answer-lead`、`.answer-kicker`（`#best-tag`＋`#result-title`）、`.answer-main` | 由上到下：`.best-tag`「最划算」＋結果標題（「在 X，刷這張」）→ `.answer-name` 卡名（手機 `--fs-title`、≥ 960 `--fs-display`，前面 64px 卡面 `.card-face`，sprint 016）→ `.answer-gain` 試算「刷 NT$X」＋「回饋約 …」兩段（`--gain`，手機 `--fs-h3`、≥ 960 `--fs-h2`；兩段各是 inline-block＋`word-break: keep-all`，先在兩段之間換行，回饋那段太長才在空格處換行）→ `.answer-meta`「銀行・回饋率（`--brand` 粗體）＋單位・上限」，有門檻再加 `.row-flag`「有條件」與「需要：…／需切換：方案」→ `.tag-list` 條件 chip。sprint 012 T11 起不放說明小字、理由、檢核日期、看原文（老闆 2026-11-26：「使用者不需要知道資料怎麼來 怎麼算」）。`#gated-hint`：開關開、而且有有條件的卡實拿比第 1 名高時，一顆 `.link-button`「關掉「只看無腦刷」可看 N 張有條件、回饋更高的卡」，點了直接關開關（`betterGatedCount()`），焦點移到 `#result-title` |
| 第 1 名：要注意 | `.answer-notice`（`#answer-notice`，`aside`） | 白底 16px 圓角＋`--shadow-surface`，`h3`「要注意」＋`.notice-list`：每條兩欄（4.3em 標籤欄＋文字欄，換行對齊文字），`.kind-tag`「必須」實心、「可選」「會變少」空心。沒有條目整塊隱藏。說明類（info）放答案的小字，講來源的（source，例：「第三方稱…」）不顯示 |
| 其他選擇：比較表 | `.rest`（`#rest`）、`.rest-title`（右邊 `#rest-count`「N 張・依刷 NT$X 實拿排序」）、`.rest-cols`（表頭，≥ 768 才出現）、`.stack > li > details > summary` | 標題下 2px `--text` 粗線，每列 `--hairline` 分隔線。欄位用 `.rest` 的 `--cols` 變數，表頭與每列共用：手機「名次｜卡片｜回饋率｜箭頭」兩行（試算 `.row-amt` 在卡名下一整行）；≥ 768 加「刷 NT$X」欄；≥ 960 再加「上限」欄 `.row-cap`。卡片格 `.row-card`：`.card-face--sm` 48px 卡面（sprint 016）＋卡名（16px 粗）＋小字銀行、`.row-flag`「有條件」、`.row-need`（整段一起換行）。每列 `<details>`：hover 白底、按下 `--sunken`、`:focus-visible` 外框，展開整列浮成白卡（`--surface`＋`--shadow-surface`）、箭頭轉 180°，回饋率格 `.row-rate` 下一行 `.row-unit` 單位（`--fs-caption`／600／`--text-2`）。內容 `.row-body`：`.cap-line` 上限一行（≥ 960 收合列已有上限欄，展開不再重複）、「要注意」＋`.notice-list`。不放理由、檢核日期、看原文（T11） |
| 第 1 名換人動畫 | `.answer-main.is-fresh` | 查詢換了（或第 1 名換了）才播：答案從上方工具列方向落下 8px、淡入，320ms `--ease-out`；輸入金額重算同一張卡不重播 |
| 攻略中心換內容動畫 | `.drop-in`（guide.css、`src/guide/drop-in.mjs` 的 `dropIn(node)`） | 搜尋結果區換內容、種類篩選換文章清單時播：同「第 1 名換人動畫」（上方 8px 落下＋淡入、320ms、`--ease-out`），`prefers-reduced-motion` 關掉；首頁搜尋之後也用這個 class。日期條 `.hub-days`：≥ 640 flex 置中，每格 110～160px，過期格藏掉不會被拉寬 |
| 比較表動畫 | `.stack.is-in` / `.stack.dealt` | 捲到畫面內才一列列滑上來（8px、260ms，每列間隔 30ms，封頂第 8 列，總長約 500ms），說明「清單換了、順序重排了」；有兜底 `.dealt`；展開用 `::details-content` 的 `block-size` 過渡；`prefers-reduced-motion` 全關 |
| 一條清單與開關（sprint 012） | `#only-direct`（`.switch`）、`.row-flag`、`.kind-tag`、`.tag-list` | 結果是一條清單：第 1 名答案、「其他選擇」比較表，沒有分組標題。`.switch`「只看無腦刷」在頂端工具列（`.controls` 內），44px 高，關＝空心軌道＋灰圓點，開＝`--text` 實心軌道＋白圓點，不用品牌色。**預設開**（沒記過選擇時）；使用者切換後存 localStorage（`cardpick:only-direct`），下次沿用。開＝只列 group 是 direct 的列；關＝每張卡只留實拿最高那列（可能是有門檻的），全部依實拿由高到低，有門檻的那列加「有條件」小標籤；第 1 名永遠是清單第 1 列，切換時立即重算。清單前 10 名，「顯示全部」展開。開關開、沒有無腦刷的卡時 `#top-notice` 顯示「沒有無腦刷的卡，都要先達成條件」。沒填金額時用排序同一個類別預設金額算試算行（app 多呼叫一次 recommend，排序不變）。`.tag-list` 條件 chip（`--sunken` 底）列在第 1 名試算下方 |
| 結果底部找附近 | `#nearby-result-btn.nearby-link`（在 `.result-foot`） | 同「附近商家入口」的小連結樣式，文字「找附近的店」，查詢後顯示在結果底部（`.is-searching` 時仍顯示），點了直接開地圖 |
| 相關攻略與優惠 | `.related`（`.related-link`） | 結果下方清單，標題 2px 粗線。每列：類型小標＋標題（`.related-name`，底線）＋列尾提示。**可點要不靠 hover 就看得出來**：站內攻略列尾 ›，優惠（外連、另開新分頁）列尾「官網 ↗」且 aria-label 補「官網，另開新分頁」；按下（`:active`）底色 `--hairline`、底線加粗 |
| 顯示全部 | `.link-button`（`#show-all-btn`） | 推薦清單預設只算進前 10 名（含第 1 名），超過才顯示 |
| 空狀態 | `.empty-hint`（`#results-empty-hint`） | 三種情境共用同一個元素、文字各自不同：還沒輸入查詢（有常用快捷時不顯示這行，快捷本身就是引導；沒有快捷才顯示「輸入商家或選類別，立刻看推薦。」）、查到了但沒有任何卡符合（「找不到符合的信用卡回饋…」，資料核對中時改「資料正在核對中，暫時沒有可推薦的卡片。」） |
| 按鈕：主要 | `.btn` | 實心膠囊，底色 `var(--brand)`、字色 `var(--surface)`（整個介面唯一的「強烈」按鈕；2026-11-25 老闆改，原本用中性墨色），用在「查這裡」（地圖過期時）這類主要動作 |
| 按鈕：次要 | `.btn-small` | `--sunken` 底的小膠囊，用在「加入」「移除」這類清單項目裡的動作，固定 44px 高（觸控目標） |
| 按鈕：文字 | `.link-button` | 無底線框、底線文字，用在「顯示全部」「更多類別／收起類別」 |
| 按鈕：圖示 | `.icon-button` | 44×44px 圓形，`--sunken` 底，只有符號（如「×」），用在對話框關閉鈕 |
| 我的卡片項目 | `.chip-item` | 左卡名、右「移除」小按鈕；跟卡面的金色 `.chip`（EMV 晶片裝飾）是不同元件，刻意改名避免混淆 |
| 搜尋結果項目 | `.card-search-item` | 左「銀行　卡名」、右「加入／移除」小按鈕 |
| 頁尾 | `.app-footer`、`.footer-more`（`<details>`） | 收合時一行「實際回饋以銀行公告為準。」＋ⓘ 圖示（`<summary>`，44px 高、鍵盤 Enter／Space 可開合）；展開只有一句（回饋、活動期間與上限以各銀行官方公告為準。）；≥ 960 首頁置中。全站免責只在這裡（老闆 2026-11-25）。手機首頁（`.app.is-home`）頁尾用 `min-height: calc(100dvh + 120px)` 推到第一屏下面 |

### 來源說明（sprint 012 簡化）

不再標示第三方整理、未核對官方、文章日期（老闆 2026-11-26）。sprint 012 T11 起卡上也不放「看原文」連結與「核對於 日期」（老闆 2026-11-26 11:40「卡片不用註明 計算結果對就好」）；條件句裡講來源的括號、講本站怎麼算的尾句由 `visibleCondition()`（`src/ui/condition-kind.mjs`）拿掉，說明類（info）條件不上畫面。頁首資料新鮮度燈、頁尾「實際回饋以銀行公告為準」照舊。畫面上不寫換人原因、不寫死金額字樣。

### 回饋單位（sprint 012 T11）

老闆 2026-11-26：「回饋請寫清楚是回饋小樹點還是linepoint 還是現金回饋」。規則在 `src/ui/reward-text.mjs`（有測試），第 1 名與比較表同一套：

- 單位來源：規則層 `rewardUnit` 優先，其次卡層；都沒有就不寫（不猜）。`pointValue.twdPerPoint` 只在 `pointValue.unit` 跟這個單位相同時才用。排名照引擎的等值新台幣，不動。
- 回饋率：「1% 現金回饋」「3% 小樹點」；點數不是 1 點 1 元時寫「1.5% 等值活利積分」（回饋率是換算成新台幣的 %）。
- 試算（全站一致）：現金類、沒單位「回饋約 NT$Y」；點數知道 1 點值多少「回饋約 Z 小樹點（約 NT$Y）」；點數不知道 1 點值多少「回饋約 NT$Y 等值小樹點」（不猜點數）。
- 到上限（T11 補件）：不寫進回饋那句的括號，後面接一個小字標 `.gain-cap`「已達上限」，樣子同要注意的 `.kind-tag`（`--sunken` 膠囊、`--text-2`、`--fs-caption`、600、不換行），第 1 名與比較表同一個；放不下時整個標換到下一行，不會只剩括號掉下去。條件、門檻、上限這類「修飾答案」的東西一律用這種灰膠囊，綠字只留給金額本身。
- 比較表試算欄寬：768～959 為 240px、960～1199 為 280px、≥ 1200 為 300px（「回饋約 800 現金積點（約 NT$800）」＋「已達上限」一行放得下）；回饋率欄文字靠右，各列的 % 對齊同一條線；卡名下的「需切換／需要」整段 `keep-all`，只在空白、分號處斷。「等值」接英文單位時空一格（等值 LINE POINTS）。
- 要注意：手機（< 768）超過 3 條先收起，下面 `.link-button.notice-more`「再看 N 條」，點了全開、焦點移到第 4 條；≥ 768 全部列出、按鈕不出現。
- 手機搜尋列固定在頂端時 `html { scroll-padding-top: 88px }`，鍵盤焦點捲動不會停在搜尋列底下。

### 附近商家面板（T18b）

入口是「常用」列尾的 `.quick-chip--nearby`（定位針圖示＋文字）。點開是 `<dialog class="nearby-dialog">`，手機（< 768px）全螢幕，地圖在上、狀態列與清單在下；≥ 768px 改成置中 960×720 的大視窗，左地圖、右 320px 清單。
- 標題列：`h2` 用 `--fs-h3`；關閉鈕 `.nearby-close` 是有字的深色膠囊（`--text` 底、`--surface` 字），44px 高，放右上，手機也找得到。
- 地圖：Leaflet＋OSM 圖磚（右下 © OpenStreetMap 貢獻者必須保留）；正中央 `.nearby-crosshair` 準星代表「查這裡」查的位置；縮放鈕放大到 44px。搜尋範圍圈用 `--text` 色（Leaflet 圖層限制只能寫色碼 `#1b1b1a`，與 `--text` 同值），店家點分三階（見下）。
- 圓點三階（`nearby-view.mjs` 的 `DOT_STYLE`）：有回饋資料的商家＝實心深色（`--text`，半徑 6、白邊）；推測類別＝空心（白底、`--text` 2px 邊，半徑 5）；查無對應＝淡灰小點（`#a9a69e`，半徑 3.5）。地圖右上 `.nearby-legend` 圖例、清單說明前的小點（`.nearby-item-sub::before`）用同一套，看清單就對得上地圖。滑過或聚焦清單項目，該點放大到半徑 10。
- 狀態列文字：引擎最多回 30 家（`MAX_RESULTS`），剛好 30 家寫「最近的 30 家（300 公尺內還有更多）」，少於 30 才寫「300 公尺內共 N 家」。
- 狀態列 `.nearby-bar`：左邊 `role=status` 說明，右邊按鈕。按鈕平常是次要（`--sunken`）；地圖拖離上次查詢位置、還沒查、或失敗要「重試」時改深色（`.is-stale`）提示該按。查詢中按鈕停用。
- 清單 `.nearby-item`：白色浮起卡（同 `--shadow-surface`），名稱＋距離一行、說明一行；對應到商家的說明用 `--text` 粗體，推測類別用 `--text-2`，查無對應用 `--text-3`。最小高 56px；清單自己捲動（`overscroll-behavior: contain`），標題列與地圖不跟著捲。
- 空狀態 `.nearby-empty`：凹底（`--sunken`）說明卡，涵蓋查詢中、還沒查、查無商家、失敗四種；清單為空時手機加 `.is-roomy` 讓地圖吃掉下半部，不留空白，有結果再縮回。
- 對話框遮罩：`--scrim`（`rgba(27,27,26,.32)`），「我的卡片」與附近商家共用。
- 動畫：只有按鈕、清單項目的 150ms 回饋；地圖縮放動畫在 `prefers-reduced-motion` 下關閉。

### 導覽（sprint 014 T01）

三個入口「找卡／攻略／我的卡」共用的頁首，`src/ui/site-nav.mjs` 的 `renderSiteNav({ current })` 產生（`index.html` 是靜態檔，頁首寫死，`test/ui-site-nav.test.mjs` 確認兩邊結構一致），樣式在 `nav.css`（在 `styles.css` 之後載入）。

| 元件 | class | 長相與用法 |
|---|---|---|
| 頁首 | `header.app-header.site-nav` | 左「刷哪張」`.brand-name`（連回找卡頁，44px 高）；找卡頁右側另有 `#checked-at` 核對日小膠囊（`--surface` 底） |
| 導覽 | `nav.site-nav-tabs`（`aria-label="主選單"`） | 手機：品牌一列，下面一條三等分的圓角分頁（`--sunken` 底），每顆 44px 高、圖示＋文字；電腦（≥ 1024）：一條細長橫列，品牌靠左、純文字導覽置中、核對日靠右，圖示隱藏，底部 `--hairline` 細線 |
| 目前頁 | `a[aria-current="page"]` | 手機：白底（`--surface`）＋`--shadow-surface` 的膠囊；電腦：字色 `--text`＋底部 2px 底線。其他頁字色 `--text-2` |
| 張數徽章 | `.badge`（`#toolbar-my-cards-count`） | 只在找卡頁（`live: true`）放在「我的卡」旁，`--text` 底小圓膠囊，沒有卡時隱藏 |

### 我的卡頁（sprint 014 T03；sprint 016 T02 改成卡片牆）

`/my-cards/`（`my-cards/index.html`、`src/mycards/page.mjs`），樣式 `mycards.css`（在 `styles.css`、`nav.css` 之後載入）；加卡對話框、按鈕沿用 `styles.css` 的 `.my-cards-dialog`、`.btn`、`.btn-small`、`.icon-button`；卡面用 `.card-face`（第 5 節「卡面圖」，`src/ui/card-face.mjs`）。「點數怎麼用」整區已拿掉，改成點卡看。

| 元件 | class | 長相與用法 |
|---|---|---|
| 標題區 | `.page-title`、`.lede`、`.privacy` | h1「我的卡」`--fs-title`；一句短說明「點卡看回饋重點與點數用法。」；隱私一句放白底小膠囊 |
| 空狀態 | `.empty-box` | 白卡＋一段說明＋「加卡」`.btn`，0 張時顯示 |
| 卡片牆 | `ul.card-wall` › `li` › `button.wall-card[data-card-id]` | `grid-template-columns: repeat(auto-fill, minmax(150px, 1fr))`、間距 12px：390 寬 2 欄、768 寬 3 欄、1280 寬 6 欄。每張是白底按鈕（`--surface`＋`--shadow-surface`、14px 圓角、內距 8px）：小卡面（`.card-face--md` 撐滿格寬，比例 1.586:1）、卡名（`.wall-name`，`--fs-small` 粗體，最多 2 行）、回饋重點（`.wall-hl`，`--fs-caption`／`--text-2`，最多 2 行，如「海外 3.5%・一般 0.5%」）。hover／按下底色 `--sunken`；焦點環 2px `--focus`。`data-card-id` 是穩定的卡 id，焦點與動畫都靠它找回同一張卡。銀行色依「我的卡」清單裡銀行出現順序（`bankColorOrder`） |
| 加卡 | `.btn-small.add-more` | 牆下方「＋ 加卡」，開加卡對話框 |
| 卡片面板 | `dialog.card-panel` › `.panel-body` | `--bg` 底（內部規則卡維持白卡）。< 768px：貼底抽屜（全寬、上方 20px 圓角、最高 88dvh、內容可捲）；≥ 768px：置中彈窗（寬 min(520px, 100vw−32px)、20px 圓角、`--shadow-card`）。`.panel-body` 鋪滿 dialog，點到 dialog 本身＝點背景關閉。後面是 `--scrim` 遮罩 |
| 面板內容 | `.panel-bar`、`.panel-face`、`.panel-name`、`.panel-bank`、`.panel-highlight`、`.panel-source`、`.panel-remove` | 由上到下：上一張／下一張（`.btn-small`，走到頭停用；只有 1 張整組不出現）與靠右的關閉 `.icon-button`；大卡面（`.card-face--lg`）；卡名（`--fs-h3`）、銀行全名（`--text-2`）、回饋重點（粗體 `--text`）全部置中；有圖才有的「卡面來源」連結（`.pr-link`，新分頁、`rel="noopener noreferrer"`）；這張卡的規則卡（沿用下列 `.pr-*`）；最下面「移除這張卡」（`.btn-small`，字色 `--error`）。Esc、關閉鈕、點背景都能關；← → 切換上一張／下一張（在輸入欄裡不攔） |
| 焦點 | — | 開面板時焦點進面板第一個可按的鈕；關閉回牆上該張卡；移除後面板關閉、焦點落在原位置的下一張（最後一張就前一張），沒卡了回「加卡」鈕 |
| 點數規則卡 | `.pr-grid`、`.pr-card` | 面板裡這張卡用到的每種點數一張白卡（`--surface`＋`--shadow-surface`、16px 圓角、16px 內距）；h3 點數名稱（`--fs-h3`）。不再列「用到的卡」（面板已是這張卡） |
| 規則列 | `.pr-rows`、`.pr-row`、`.pr-label`、`.pr-value`、`.pr-note` | 每列上方 `--hairline` 分隔；label `--fs-caption`／`--text-3`，value 粗體 `--text`；≥ 768 label 與 value 並排（label 9em） |
| 標籤與連結 | `.pr-tag`、`.pr-src`、`.pr-link` | `.pr-tag` 是 `--sunken` 小膠囊（「未經官方確認」等）；`.pr-link` 底線連結，44px 高 |
| 還沒整理 | `.pr-pending` | 該種點數沒有資料時，一句話寫明還沒整理 |
| 機票小算式 | `.pr-calc`、`.pr-calc-grid`、`.pr-result` | `--sunken` 底的區塊，「填機票價值自己算」：選哩程方案、填機票省下的錢與要用的哩數，結果一行粗體（`aria-live`），輸入即出結果 |
| 面板操作列 | `.panel-bar`（`position: sticky; top: 0`） | 上一張／下一張／關閉那一列黏在面板（抽屜、彈窗）上緣，`--bg` 底，內容捲動時一直在手邊（sprint 016 T03）。面板或加卡對話框開著時 `html` 不能捲（`html:has(dialog[open]) { overflow: hidden; scrollbar-gutter: stable }`） |
| 進頁疊牌攤開 | `src/mycards/motion.mjs` `playIntro` | 同一個瀏覽分頁第一次進頁、有卡才播（`sessionStorage` 鍵 `cardpick:mycards-intro-played`，不新增 localStorage 鍵）：前 12 張疊在第一格，依序 40ms 錯開、460ms `--ease-out` 攤到各自位置（transform＋opacity，全長 900ms），第 13 張起在最後一張開始攤開時一起淡入（只 opacity，總長不變），不會先出現而讓上面空著；播放中點畫面、按鍵、滾輪就結束（動畫取消，卡都回到格子上）；0 張不播 |
| 加卡抽卡翻面 | `.draw`、`.draw-back`、`.draw-front`、`playDraw` | 在加卡對話框按「加入」→ 對話框關閉 → 畫面中央出現新卡背面（寬 min(220px, 60vw)，深色斜紋）0–180ms 縮放淡入 → 150–600ms 翻面（`rotateY`，`ease-in-out`）→ 500–860ms 亮光掃過（`.draw-front::after` 的 `translateX`＋`opacity`）→ 630–900ms 飛到牆上位置（translate＋scale，全長 900ms，留給慢手機的餘裕）。新卡接在牆尾，它的格子先 `opacity: 0` 留空（＝讓出的空位），落地後現身；前面的卡固定不動（新卡一律接牆尾，不做 FLIP 滑位）。點擊、按鍵、滾輪可打斷，直接到結束狀態。不做傾斜、跟隨滑鼠的反光 |
| 面板轉場 | `.card-panel[open]`、`playSwap` | 手機抽屜 300ms 從底部滑上（`cubic-bezier(0.32, 0.72, 0, 1)`），電腦彈窗 220ms 淡入＋`scale(.96→1)`，背景遮罩淡入；上一張／下一張時內容（卡面、卡名、銀行、重點、規則卡）一起從該方向滑入 16px＋淡入 180ms，不錯開。只做進場，關閉直接消失 |
| 減少動態效果 | `@media (prefers-reduced-motion: reduce)` | 全部不播：進頁、抽卡、抽屜／彈窗、上一張／下一張都直接顯示（動畫只在 `no-preference` 或 `motion.mjs` 檢查通過時才建立）。所有動畫只動 `transform`、`opacity` |

欄數決定：卡面最小可讀寬度約 150px（銀行簡稱 `--fs-small` 白字、卡名兩行不擠），所以用 auto-fill 讓欄數跟著寬度長，不寫死斷點；390 寬剛好兩欄（錢包感、一眼看到 4～6 張），1056px 內容欄 6 欄、30 張約 5 列。面板選抽屜／彈窗：手機貼底抽屜拇指好按、離牆近；桌面彈窗不離開上下文。動畫規格見上表（sprint 016 T03）。

### 蝦皮省錢攻略頁（sprint 014 T04）

`/guide/shopee/`（建置時 `scripts/build-guides.mjs` 產靜態頁，瀏覽器 `src/guide/guide.mjs` 用當天日期重算後重畫 `<main>`；畫面字串由 `src/guide/render.mjs` 產生，資料一律 `esc()`）。樣式在 `guide.css`（在 `styles.css`、`nav.css` 之後載入），按鈕 `.btn`、標籤 `.kind-tag` 沿用 `styles.css`。頁首用共用導覽（攻略為目前頁）。

| 元件 | class | 長相與用法 |
|---|---|---|
| 容器 | `.guide` | 最大 960px；內距 16（手機）／24（≥ 768）／32（≥ 960） |
| 標題區 | `.guide-intro`、`.guide-title`、`.guide-lead`、`.guide-updated` | h1「在蝦皮怎麼省最多」`--fs-title`；一句導言（`--text-2`）；一行 caption「刷卡回饋資料更新：日期」（`--text-3`）。≥ 768 標題區在左、下一個省錢日在右 |
| 下一個省錢日 | `.guide-next`、`.next-name`、`.next-when` | 白卡：小標、活動名（`--fs-h3`）、狀態（進行中・到 M/D 或 還有 N 天，`--brand` 粗體）＋起訖日；沒有未結束的活動就整塊不出現 |
| 四步驟 | `ol.steps` › `.step`、`.step-n`、`.step-title`、`.step-body` | 每步一張白卡（16px 圓角）：左上黑底圓形編號（36px，≥ 960 為 40px）＋標題 `--fs-h3`；內容一句粗體 `.step-rule` 加 `.step-list`（每列最少 44px、`--hairline` 分隔）。≥ 960 編號、標題、內容排成一列 |
| 來源連結 | `.src` | `--brand` 底線文字，44px 高，靠列尾；數字旁一律附來源 |
| 未確認標籤 | `.tag-unverified` | `--sunken` 小膠囊「未經官方確認」，沒有來源的數字旁用 |
| 一句＋按鈕 | `.pick`、`.pick-text`、`.pick-gain`、`.btn` | 第 3、4 步：一句話（回饋金額用 `--gain` 綠）＋ `.btn`；手機按鈕換到下一行，≥ 768 靠右同列 |
| 近期省錢日 | `.guide-days`、`.day-list`、`.day-note` | `--sunken` 區塊：每列名稱、起訖日、來源連結（不換行）；底下一行 caption 寫資料日；全部過期顯示「近期沒有整理到的活動」 |
| 頁尾 | `.guide-foot` | 一行 caption（`--text-3`）：疊加順序與回饋以官方為準 |

### 攻略中心首頁（sprint 015 T09）

`/guide/`（Astro `src/pages/guide/index.astro` 建置時產出 HTML；瀏覽器 `src/guide/hub-page.mjs` 只做搜尋、種類篩選、用台灣今天再濾過期；畫面字串與搜尋比對在 `src/guide/hub.mjs`，資料一律 `esc()`／textContent）。樣式在 `guide.css` 的 `.hub-*`，色碼字級全用 `styles.css` 變數，不新增色碼。

- 排法（方向 A 搜尋優先＋C 日期條）：置中 680px 的大標（≥960 用 `--fs-display`）、副標、搜尋框（pill、52px）、種類鈕（pill 44px、選中 `--text` 底白字、`aria-pressed`）、日期條，下面文章｜近期優惠兩欄（≥960 為 1.5fr｜1fr，手機疊一欄），區塊間距 32／48。
- 日期條 `.hub-days`：今天＋接下來最多 4 個有優惠開始或結束的日子，白底格、今天那格 `--text` 外框；手機兩欄、≥640 自動換欄，不橫捲。
- 文章卡：縮圖（引用 `/guide/<slug>/cover.svg`，比例固定 1200:300（4:1））、種類膠囊（`--brand-soft`／`--brand`）、標題粗體、摘要 `--text-2`、「本文 M/D 核對」`--text-3`；≥640 縮圖在左 200px。只有第一張縮圖不 lazy。
- 優惠：狀態膠囊（進行中 `--brand-soft`；還沒開始 `--sunken`＋「X 月 X 日開始」）＋「到 M/D」，標題整行連到官方來源（新分頁、rel noopener）。
- 沒文章的種類：點鈕後顯示「這類還沒有文章」。搜不到：「試試：LINE Points、蝦皮、換卡」。搜尋與種類鈕在沒有 JS 時是藏的（`hidden`），清單與優惠照常顯示。
- 核對日說法：頁首「卡片資料 M/D 核對」＝找卡頁用的卡片資料最近一次核對；文章「本文 M/D 核對」＝這篇自己的核對日。文章種類與核對日放在 h1 下面。

### 卡面圖（sprint 016）

共用模組 `src/ui/card-face.mjs`（`cardFace`／`cardFaceEl`／`cardFaceHtml`），共用樣式 `.card-face`（`styles.css`）。四處一起用：找卡第 1 名、比較表、攻略推薦卡、我的卡牆與面板。不要再回到大色塊卡面（sprint 012 T08 起取消）。
- 比例固定為信用卡的 1.586 : 1，6px 圓角（sm 4px、lg 12px）
- 尺寸：`.card-face--sm` 48px（比較表每列、攻略推薦卡，接在卡名前同一行，取代舊的 `.card-dot` 銀行色點）；找卡第 1 名卡名旁 64px（`.answer-name .card-face`）；`.card-face--md` 112px（我的卡牆，撐滿格寬）；`.card-face--lg` min(280px, 100%)（我的卡面板）
- 有圖：`<img>` 寫明 `width`、`height`、`loading="lazy"`；`alt` 寫「<銀行> <卡名> 卡面」
- 沒圖：同尺寸銀行色卡（銀行色底、白字粗體銀行簡稱，`.card-face--color`）；sm 放不下可讀的字，字只留給讀屏（`aria-label`）。銀行色與找卡頁同一套
- 標來源：有卡面圖的頁頁尾一行「卡面圖取自各銀行官網」。找卡頁 `.footer-credit` 常駐；攻略文章併進 `.guide-foot` 那句；我的卡頁併進 `.app-footer`；我的卡面板有圖的卡另有「卡面來源」連結到該卡 `sourceUrl`（新分頁）
- 圖片來源先用發卡銀行官網的卡面圖，官網沒有才用競品網站的（老闆 2026-12-02）；一律下載存在本機（`data/card-images/`，WebP 寬 320、≤ 20KB），建置時 `build-public.mjs` 一起複製到 `dist/data/card-images/`，不連外站圖；每張在 `data/card-images.json` 記來源網址與抓取日。卡面不自己畫、不用 AI 畫。找不到官網圖的卡就用銀行色卡，不硬湊

### 熟門熟路首頁（換皮 2026-12-11，照 `design-proposals/gemini-12-10/11.jpeg`）

- `.is-front`（只有熟門熟路，找卡頁沒有）：標題右邊放拿計算機的貓 `public/illustrations/cat-calculator.webp`（裝飾，`alt=""`），手機 84px 貼右上、標題區右邊留 96px；≥ 960 大標 2.75rem、副標與搜尋框（最寬 640px）置中，貓 128px 放在置中標題右邊
- 常用的店 `.tile`：白底、`--mint-border` 邊、`--r-card` 圓角、`--shadow-tile`；卡面小圖在左（手機 56px、≥ 960 92px），右邊店名 ›、回饋率（`--brand`，手機 20px、電腦 26px）、卡名（最多兩行，不截成「…」）。≤ 380px 店名改整行在上，免得「7-ELEVEN」被拆行
- 附近的店 `.nearby-card`：同一種白卡，左邊金色定位釘（`--gold-soft` 圓底、`--gold-text` 線）；≥ 960 寬 560px 置中、標題與說明同一行
- 動態：第一次畫格子時每格 `.rise` 由下往上淡入（`--i` 錯開 `--stagger`），回饋率從 0 滾到實際值（700ms，結束一定是原字串）；之後改名單、換金額重畫不再播。hover 上浮 2px＋墨綠邊，按下縮 0.98。`prefers-reduced-motion` 全部不播
- 本機 `npm start` 找不到的路徑會去 `public/` 找，跟正式建置（Astro 把 `public/` 搬到根目錄）同一個網址

### 攻略封面（sprint 015 T02）

- 站內縮圖（SVG 1200×300 橫條，建置時產生，只給 /guide/ 文章卡，文章頁頂不放）：左側 `--brand` 細條、該種類的 Lucide 圖示（`--brand` 線條，內嵌 path）、分類大字（`--text`，SVG 內字級 112）、可選大數字（`guide.coverStat.value`，`--brand`，字級 150，靠右；沒有就不畫）。**不放文章標題**（文章卡文字區已有標題，重複會囉嗦）。`coverStat` 只放不會過期的數字（例如固定的回饋率上限），會變的數字不放。背景 `--bg`，只用系統字，≤ 4KB，不放核對日或日期。文章卡上縮圖是 4:1 橫條，手機全寬約 90px 高，≥ 768px 寬 200px；SVG 內最小字級 ≥ 96，文章卡 200px 寬時實際約 ≥ 16px
- 兩版用途不同、不共用版面：分享圖 1200×630 含分類與完整標題（og:image，旁邊沒有標題；每行最多 13 字，在「？！，。」後斷行、不放會變的數字）。分享圖一律輸出 PNG 1200×630：Facebook、LINE、X 不吃 SVG；SVG 只用在站內縮圖。轉檔在組長本機預先產出 PNG 進 repo（本機有中文字型），不在 Cloudflare 建置時轉（Linux 建置環境沒中文字型會變豆腐字）；若改成建置時轉要加依賴與字型子集，列 T08 決定點，照 doubt-check
- 封面裡不畫卡面、不放人物插圖；小圖示用 Lucide（ISC）內嵌 SVG
- 小樣與理由：總部 `sprints/015-cardpick-guide-hub/visual-plan.md`

## 6. 版面

- 手機優先單欄；≥ 768px 主欄最大 640px 置中（sprint 009 T06）。下面這段 ≥ 960px 雙欄是 sprint 009 之前的舊規格，已取消（右側面板是 PRD 的後續版本），保留供之後做面板時參考：
  - 左欄（420px）：頁首 → 搜尋框 → 查詢條件 → 加卡提示橫幅 → 空狀態 → 第 1 名
  - 右欄（`1fr`）：卡堆，從查詢面板那一列開始、一路跟到第 1 名那一列，整個右欄只有這一塊內容
  - 橫幅（錯誤／草稿／資料核對中／載入中）跨滿兩欄，永遠在頁首正下方
  - 頁尾跨滿兩欄
- 由上到下（手機，空狀態）：品牌列（產品名＋核對日＋我的卡片文字鈕）→ 大標 → 搜尋框 → 地圖小連結 → 情境入口 → 最近查詢 → 常用商家；頁尾在第一屏下面。查詢後：品牌列 → 搜尋列（＋建議；sticky）→ 查詢條件（工具列＋比對提示＋類別快選）→ 加卡提示（一行小字） → 第 1 名（結果標題＋卡面＋收據）→ 其餘名次（卡堆＋顯示全部）→ 空狀態 → 相關攻略與優惠（有命中才出現，最多 3 筆）→ 頁尾
- 「我的卡片管理」移出常駐版面，改成對話框，由查詢面板裡的「我的卡片」按鈕開啟（PRD 6.1）
- T19（可用度）：目標是「開頁 → 看到該刷哪張」步驟最少。未輸入時第一屏就有常用快捷與最近查詢，點一下出結果（1 步）；有結果時快捷收起，第 1 名卡名、回饋率、理由在 375×812 與 1280×800 第一屏內（加卡提示橫幅壓成單行高度、「我的卡片」移到頁首、桌機上內距縮到 28px，才擠得進 1280×800）。見 sprints/001-cardpick/screenshots/T19/
- AC-18：查詢後第 1 屏（375px、1280px 皆同）就要看到第 1 名的卡名、回饋率、推薦理由，不用捲動——已用 playwright-cli 截圖驗證（見 sprints/001-cardpick/screenshots/T12-2b-r3-*）

## 7. 不要做

- 品牌色只用在第 2 節表列的地方（老闆 2026-11-25 改，原本「不要多開品牌色」）：不整片上色、不上卡面（卡面照舊 `bankColor()`）、不上情境入口底色、不用來表示好壞。介面其餘維持中性灰黑＋錯誤紅
- 卡面只放卡上本來就有的東西（銀行名、晶片、卡名），不要加漸層光暈、不要讓它看起來像廣告 banner；卡面材質感的極淡漸層（`.card` 的 `background-image`）是唯一例外，目的是讓色塊讀起來像塑膠卡而不是純色方塊
- 回饋率要跟條件放在一起：有條件的卡一定顯示條件標籤，不要只秀高回饋率
- 卡上不寫資料怎麼來、怎麼算（看原文、核對日期、上限是否含基本回饋、計算方式說明），只留使用者要的：卡名、銀行、回饋率＋單位、試算、上限一行、要注意、需切換方案、有條件（sprint 012 T11）
- 不猜回饋單位：資料沒有 `rewardUnit` 的卡不寫單位
- 排序只依實拿回饋、無腦刷的卡在前，不收業配、不加權（排序原則本身，不靠頁尾文字）：不要加「推薦」「熱門」徽章或任何會讓人以為有排序加權的視覺。第 1 名的「最划算」只是「無腦刷的卡裡實拿回饋最高」的白話，不是加權
- 草稿、資料核對中這兩種「還沒核對完」的狀態不要上色，跟錯誤（紅）用同一套視覺會讓使用者誤以為壞掉了

## 8. 已知與規範不一致（待排入下一期）

0. （sprint 016 已處理）卡面圖，見第 5 節「卡面圖」。目前 17 張有官網圖，其餘用銀行色卡。
1. 查詢的商家、範圍沒有反映在網址，重新整理後要重打（`?data=` 參數已經有，可以一起處理；PRD 沒要求，記為建議）。
2. （sprint 012 已取消）第三方來源標籤，見第 5 節「來源說明」。
3. 類別快選鈕的「手機收納 6 顆＋更多」邏輯已實作並通過單元測試與手動驗證，但目前 `preview/categories.json` 只有 15 個非一般消費類別（少了 T14 新增的 `cinema`／`korea`／`thailand`／`singapore`／`americas`／`europe` 6 個），無法用 `?data=preview` 直接看到完整 21 顆的畫面；正式 `data/categories.json` 已經是 21 顆，等 preview 資料同步後畫面就會自動對上，不需要再改 UI。
