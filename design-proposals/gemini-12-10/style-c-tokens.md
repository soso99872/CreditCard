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
