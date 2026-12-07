// 018 v6 方向圖共用：星巴克 $800（含要做事的卡）前 6 名，數字照 gen-data.mjs 產出的 data.json，文字改成使用者的話。
const D = [
  { bank: "元大", name: "鑽金智富icash聯名卡", rate: "11.2%", unit: "鑽金紅利", get: "約 90 鑽金紅利（約 NT$90）", nt: "約 NT$90", why: "一般 1.2% ＋ 餐飲加碼 10%",
    need: "元大鑽石會員：會員點數 3,000 點以上（點數來自元大貸款、理財）", warn: "開在百貨公司、飯店、賣場裡的星巴克不算餐飲加碼，只拿 1.2%", cap: "加碼一年最多 30,000 元，約刷 30 萬才會到頂" },
  { bank: "元大", name: "鑽金智富卡", rate: "11.2%", nt: "約 NT$90", need: "元大鑽石會員（同上一張）", warn: "百貨、飯店、賣場裡的店只拿 1.2%" },
  { bank: "中信", name: "uniopen 聯名卡", rate: "7%", nt: "約 NT$56", need: "當月在統一集團 5 個品牌各刷滿 $199，並連結 uniopen 會員", warn: "百貨、車站裡的星巴克可能認不出來；儲值不算" },
  { bank: "永豐", name: "現金回饋Green卡", rate: "5%", nt: "約 NT$40", need: "", easy: "不用門檻：設好電子帳單＋永豐帳戶自動扣繳就有" },
  { bank: "永豐", name: "DAWHO現金回饋卡", rate: "5%", nt: "約 NT$40", need: "大戶 PLUS：月平均資產 100 萬，當月還要換匯或下單台股" },
  { bank: "滙豐", name: "Live+現金回饋卡", rate: "4.88%", nt: "約 NT$39", need: "", easy: "不用門檻：卡費設滙豐帳戶自動扣繳", warn: "要直接刷卡，綁 LINE Pay 只有 0.88%" },
];
// 卡面：第 1 名用答案區的卡面，第 2 名起用「其他選擇」第 i-1 張的卡面（都是現有程式畫的）
const face = (i) => {
  const el = i === 0 ? document.querySelector("#answer-body .hero-face") : document.querySelectorAll("#stack button.alt")[i - 1]?.firstElementChild;
  const c = el ? el.cloneNode(true) : document.createElement("div");
  c.removeAttribute("id");
  const box = document.createElement("div");
  box.className = "dv-face";
  box.append(c);
  return box.outerHTML;
};
const restCount = document.querySelector("#rest-count")?.textContent.trim() || "";
const mount = (css, html) => {
  document.querySelector("#results").hidden = true;
  document.querySelector("#result-cta").hidden = true;
  const more = document.querySelector("#results-more");
  for (const s of more.children) s.hidden = true;
  const box = document.createElement("section");
  box.id = "dv";
  box.innerHTML = `<style>${css}
    #dv .dv-face{line-height:0}#dv .dv-face>*{width:100%!important;height:auto!important;max-width:none!important;margin:0!important;transform:none!important;box-shadow:none}
    #dv .dv-face .card-face,#dv .dv-face img{width:100%;height:auto;aspect-ratio:1.586;border-radius:8px;object-fit:cover}
    #dv .num{font-variant-numeric:tabular-nums}
    #dv .dv-cta{display:flex;gap:12px;flex-wrap:wrap}#dv .dv-cta .btn{min-width:180px}
  </style>${html}`;
  more.prepend(box);
  return { w: innerWidth, h: document.documentElement.scrollHeight };
};
