# Style C 設計 token（Soso 12/10 貼來，Gemini／GPT 產的參考）

來源是 React + Tailwind 寫法；卡划算是純靜態網站（ESM .mjs、無框架），所以只取「數值」，不照搬框架程式碼。貼文在 Navbar 處被截斷（只到 Logo 按鈕），導覽列、篩選膠囊、結果列、彈窗／Bottom Sheet 的完整程式碼沒收到。

## 色彩
| 名稱 | 值 | 用途 |
|---|---|---|
| canvas | #f6f4ef | 暖米白主背景 |
| mint-soft | #e6f1ec | 薄荷綠區塊底 |
| mint-border | #cce0d6 | 薄荷綠微邊框 |
| brand | #0e6b50 | 深墨綠主色 |
| brand-hover | #0a523d | 主色 hover |
| gold | #d9a441 | 金色強調（只放勾、Best、選中） |
| gold-soft | #f7eed7 | 條件標籤淺金底 |
| gold-text | #7a5612 | 條件標籤深棕字 |
| ink-primary | #1c2622 | 主要內文 |
| ink-secondary | #5a6661 | 次要說明 |
| ink-muted | #87928d | 輔助／免責聲明 |
| line | #dfe5e1 | 預設細邊框 |
| surface | #ffffff | 卡片白底 |

## 字型
- 標題：Noto Serif TC 700（Georgia 備援）
- 內文：Noto Sans TC 400／500／700（系統字備援）
- 注意：原貼文用 Google Fonts 連線載入；上線前要確認載入方式（自託管或系統字備援），避免手機首屏變慢。

## 陰影
- card：0 2px 8px rgba(14,107,80,.04)
- modal：0 12px 32px rgba(28,38,34,.14)

## 導覽列（貼文有的部分）
- 頂部 sticky，高度桌機 64px／手機 56px，米白 95% 透明＋背景模糊，下緣細線。
- 內容最大寬 1120px。
- 左：貓咪吉祥物 32px＋「卡划算」襯線墨綠字；≥640px 才顯示「信用卡消費推薦」薄荷膠囊。
- 項目：熱門熟路、找卡、我的卡（帶張數 badge）、我的點數、攻略。（FAQ 在 activeTab 型別裡，但項目沒列。）

## 與現有設計的對照
- 色調與 12/09 選定的色調（#f6f4ef／#0e6b50／#e6f1ec／#d9a441）一致，這份只是補上完整 token。
- 導覽名稱「熱門熟路」「我的點數」要對照現有產品實際有的頁面，沒有的不加。

## 導覽列補充（12/10 第二段貼文）
- 桌機中間連結：gap 24px、text-sm medium；選中＝粗體墨綠字＋底部 3px 金色圓頂線；未選＝ink-secondary，hover 變 ink-primary。連結上下 padding 20px，讓底線貼住導覽列下緣。
- 項目帶 badge 時：金底白字圓膠囊，高 20px、最小寬 20px、粗體 12px。
- 右側：「常見問題」文字連結（只桌機）＋「登入」金底白字圓膠囊（px16 py6、粗體 14px、hover 透明度 .9）。
- 手機底部導覽：固定在底、高 60px、米白 95% 透明＋背景模糊、上緣細線；**不放「我的點數」**（只有桌機導覽有）；選中＝粗體墨綠字、未選＝ink-secondary，12px；badge 10px 金底白字。

## 篩選膠囊
- 圓角全圓、px14 py6、14px medium、不換行、gap 6px。
- 選中：墨綠底白字，前面加 ✓（12px）。
- 未選：白底、line 細邊框、ink-primary 字，hover 薄荷淺底（mint-soft 60%）。

## 條件標籤
- 圓角 6px、px8 py2、12px medium、淺金底（gold-soft）＋深棕字（gold-text）。

## 還沒收到
- 桌機置中彈窗／手機 Bottom Sheet 容器（ResponsiveModal）、卡片結果列：貼文又在這裡截斷，只有標題。照 18 張圖自己做。

## 彈窗容器（12/10 第三段貼文，補齊）
- 外層：fixed 全螢幕、z-50、遮罩 #1c2622 45% 透明；手機貼底（items-end）、桌機置中（md:items-center、外距 16px）。點遮罩關閉。
- 本體：米白底、最高 85vh、modal 陰影、flex 直向。手機只圓上角 20px（底部抽屜）；桌機最寬 580px、四角 20px。
- 手機頂端拖曳條：寬 40px、高 4px、line 色、距頂 10px；桌機不顯示。
- 標題列：下緣細線、padding 手機 20/16、桌機 24/16。標題粗體 18px（桌機 20px）墨色；副標 12px ink-secondary。右上圓形關閉鈕 32px，hover 薄荷底。
- 內容區：可捲動、padding 同標題列。
- 底部操作列（選用）：上緣細線、米白底、padding 14px，桌機下方圓角 20px。

## 空狀態卡
- 白偏米底 #faf9f5、圓角 16px、line 細邊框、card 陰影。手機：圖在上、文字置中；桌機：圖左文右、整體置中、間距 32px。
- 圖：拿計算機的橘貓，手機 96px／桌機 112px（現有資產有沒有這張貓，沒對照）。
- 標題粗體 18px；說明 14px ink-secondary；按鈕＝墨綠實心全圓＋「+」。

## 這份貼文有沒有用（Alfred 判斷）
- 有用：數值（尺寸、圓角、間距、遮罩色）可直接寫進 DESIGN.md，彈窗和空狀態照它做，全站一致。
- 沒用：React／Tailwind 寫法本身（產品是純靜態 .mjs）；`shadow-modal`、`shadow-card` 要換成上面陰影值。
- 缺：卡片結果列整段沒貼；彈窗的拖曳指示條只是裝飾，沒有真的拖曳關閉，手勢要不要做要另外決定。
