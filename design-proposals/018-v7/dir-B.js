// 方向 B「側板＋分頁」：電腦右側滑出 480 寬側板（左邊原頁還看得到）；手機整頁，頂端固定卡名與辦卡鈕。內容分三頁籤，預設「最好用」
const tab = (on, t) => `<button role="tab" aria-selected="${on}" class="b-tab${on ? " on" : ""}" type="button">${t}</button>`;
const top = OWN
  ? `<div class="b-top"><button class="v7-link b-back" type="button" aria-label="返回">←</button><div class="b-tt"><b>CUBE信用卡</b><small>國泰世華・JCB</small></div></div>`
  : `<div class="b-top"><button class="v7-link b-back" type="button" aria-label="返回">←</button><div class="b-tt"><b>CUBE信用卡</b><small>國泰世華</small></div><a class="btn btn-primary b-apply" href="#">去辦卡</a></div>`;
const out = mount(`
  #v7 .b-box{position:absolute;top:0;bottom:0;right:0;background:var(--bg);overflow:auto;display:flex;flex-direction:column}
  #v7 .b-top{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:8px;background:var(--bg);padding:8px 16px;border-bottom:1px solid var(--hairline)}
  #v7 .b-back{width:44px;font-size:20px;color:var(--text)}
  #v7 .b-tt{display:grid;flex:1;min-width:0}
  #v7 .b-tt small{color:var(--text-2);font-size:var(--fs-caption)}
  #v7 .b-apply{min-height:44px;display:flex;align-items:center;padding:0 18px;text-decoration:none;white-space:nowrap}
  #v7 .b-hero{display:grid;grid-template-columns:150px minmax(0,1fr);gap:16px;align-items:center;padding:20px 20px 4px}
  #v7 .b-hero .v7-choice{flex-direction:column;align-items:flex-start;gap:0}
  #v7 .b-tabs{position:sticky;top:61px;z-index:1;display:flex;gap:4px;background:var(--bg);padding:12px 20px 0;border-bottom:1px solid var(--hairline)}
  #v7 .b-tab{flex:1;min-height:44px;border:0;background:none;font:inherit;font-size:var(--fs-small);color:var(--text-2);border-bottom:2px solid transparent;cursor:pointer}
  #v7 .b-tab.on{color:var(--text);font-weight:700;border-bottom-color:var(--text)}
  #v7 .b-panel{padding:20px;display:grid;gap:20px}#v7 .b-panel[hidden]{display:none}
  @media (min-width:800px){#v7 .b-box{width:480px;box-shadow:-12px 0 32px -12px rgba(0,0,0,.3)}#v7 .v7-scrim{background:rgba(27,27,26,.16)}}
  @media (max-width:799px){#v7 .b-box{left:0;width:auto}#v7 .b-hero{grid-template-columns:120px minmax(0,1fr)}}
`, `
  <aside class="b-box" role="dialog" aria-modal="true" aria-label="CUBE信用卡">
    ${top}
    <div class="b-hero">${img(FACE)}<div>${OWN ? choice : worth}</div></div>
    <div class="b-tabs" role="tablist">${tab(true, "最好用")}${tab(false, "回饋與方案")}${tab(false, "年費權益")}</div>
    <div class="b-panel" role="tabpanel">
      <section><h3>在你常去的店</h3><ul class="v7-best">${bestRows}</ul></section>
      ${OWN ? `<div>${steps}${cta}</div>` : ""}
    </div>
    <div class="b-panel" role="tabpanel" hidden>
      <section><h3>回饋總覽</h3>${overview}</section>
      <section><h3>方案怎麼切</h3>${plans}</section>
    </div>
    <div class="b-panel" role="tabpanel" hidden>
      <section><h3>年費</h3>${fee}</section>
      <section><h3>權益</h3>${perks}</section>
    </div>
  </aside>`);
// 頁籤切換（截圖腳本點第 2、3 個頁籤）
const tabs = [...document.querySelectorAll("#v7 .b-tab")], panels = [...document.querySelectorAll("#v7 .b-panel")];
tabs.forEach((t, i) => t.addEventListener("click", () => tabs.forEach((x, k) => { x.classList.toggle("on", k === i); x.setAttribute("aria-selected", k === i); panels[k].hidden = k !== i; })));
return out;
