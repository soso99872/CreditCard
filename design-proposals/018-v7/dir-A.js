// 方向 A「一頁看完」：電腦置中對話框兩欄（左卡面＋換卡面／辦卡，右內容）；手機底部抽屜、卡面縮成小圖放卡名旁，第一屏就看到最好用的店
const body = `
  ${worth}
  <section><h3>在你常去的店</h3><ul class="v7-best">${bestRows}</ul></section>
  <section><h3>回饋總覽</h3>${overview}</section>
  <section><h3>年費</h3>${fee}</section>
  <details><summary>方案怎麼切</summary>${plans}</details>
  <details><summary>其他權益</summary>${perks}</details>`;
return mount(`
  #v7 .a-box{position:absolute;background:var(--bg);overflow:auto}
  #v7 .a-body{display:grid;gap:20px}
  #v7 .a-body section{display:grid}
  @media (min-width:800px){
    #v7 .a-box{left:50%;top:50%;transform:translate(-50%,-50%);width:880px;max-height:calc(100vh - 64px);border-radius:20px;display:grid;grid-template-columns:300px minmax(0,1fr)}
    #v7 .a-side{position:sticky;top:0;align-self:start;padding:32px 0 32px 32px;display:grid;gap:14px}
    #v7 .a-main{padding:32px 40px 32px 36px;display:grid;gap:20px;align-content:start}
    #v7 .a-head-mobile{display:none}
    #v7 .v7-close{top:16px;right:16px}
  }
  @media (max-width:799px){
    #v7 .a-box{left:0;right:0;bottom:0;max-height:88vh;border-radius:20px 20px 0 0;padding:20px 20px 0}
    #v7 .a-side{display:none}
    #v7 .a-head-mobile{display:grid;grid-template-columns:104px minmax(0,1fr);gap:14px;align-items:center;padding-right:44px;margin-bottom:16px}
    #v7 .a-main{display:grid;gap:20px;padding-bottom:12px}
    #v7 .a-foot{position:sticky;bottom:0;background:var(--bg);padding:12px 0 calc(12px + env(safe-area-inset-bottom));border-top:1px solid var(--hairline)}
    #v7 .v7-close{top:14px;right:14px}
  }
`, `
  <div class="a-box" role="dialog" aria-modal="true" aria-labelledby="a-name">
    <button class="v7-close" type="button" aria-label="關閉">×</button>
    <div class="a-side">
      ${img(FACE)}
      ${choice}
      ${OWN ? "" : cta}
    </div>
    <div class="a-main">
      <div class="a-head-mobile">${img(FACE)}<div><h2>CUBE信用卡</h2><p class="v7-bank">國泰世華${OWN ? "・JCB" : ""}</p>${OWN ? `<button class="v7-link" type="button">換卡面</button>` : ""}</div></div>
      <div class="a-title"><h2 id="a-name">CUBE信用卡</h2><p class="v7-bank">國泰世華${OWN ? "・JCB" : ""}</p></div>
      <div class="a-body">${body}</div>
      ${OWN ? `<div class="a-foot">${steps}${cta}</div>` : `<div class="a-foot">${cta}</div>`}
    </div>
  </div>
  <style>@media (max-width:799px){#v7 .a-title{display:none}}@media (min-width:800px){#v7 .a-foot .v7-apply,#v7 .a-foot .v7-small{display:none}}</style>`);
