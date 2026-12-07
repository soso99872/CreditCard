// 方向 A「答案＋也可以刷」：電腦左答案、右欄第 2～6 名；手機答案下面馬上接 3 張，再接細節。
const top = D[0];
const alts = D.slice(1).map((d, k) => `
  <li><span class="a-rank num">${k + 2}</span>${face(k + 1)}
    <div class="a-mid"><b>${d.bank} ${d.name}</b><small class="${d.need ? "" : "ok"}">${d.need ? "要先符合：" + d.need : d.easy}</small></div>
    <div class="a-rate"><strong class="num">${d.rate}</strong><small class="num">${d.nt}</small></div></li>`).join("");
return mount(`
  #dv{display:grid;grid-template-columns:minmax(0,1fr) 420px;gap:48px;align-items:start;padding-top:8px}
  #dv .a-q{margin:0;color:var(--text-2);font-size:var(--fs-small)}
  #dv .a-head{display:flex;gap:28px;align-items:center;margin:6px 0 18px}
  #dv .a-head .dv-face{width:200px;flex:none}
  #dv .a-big{margin:0;font-size:64px;font-weight:800;line-height:1;color:var(--gain);letter-spacing:-.02em;white-space:nowrap}
  #dv .a-big small{font-size:18px;font-weight:700;margin-left:6px;letter-spacing:0}
  #dv h2{margin:10px 0 4px;font-size:var(--fs-h3)}
  #dv .a-get{margin:0;color:var(--text-2)}
  #dv dl{margin:0 0 20px;display:grid;gap:10px}
  #dv dl>div{background:var(--surface);border-radius:12px;padding:14px 16px;box-shadow:var(--shadow-surface)}
  #dv dt{font-size:var(--fs-small);color:var(--text-2);margin-bottom:4px;font-weight:600}
  #dv dd{margin:0;line-height:1.6}
  #dv dl>div.warn{background:#fdf3e1;box-shadow:none;border:1px solid #f0d9a8}
  #dv dl>div.warn dt{color:var(--warn)}
  #dv aside{background:var(--surface);border-radius:16px;box-shadow:var(--shadow-surface);padding:18px 18px 10px}
  #dv aside h3{margin:0 0 2px;font-size:var(--fs-body)}
  #dv aside p.sub{margin:0 0 8px;font-size:var(--fs-caption);color:var(--text-3)}
  #dv aside ol{list-style:none;margin:0;padding:0}
  #dv aside li{display:grid;grid-template-columns:16px 64px minmax(0,1fr) auto;gap:12px;align-items:center;padding:12px 0;border-top:1px solid var(--line)}
  #dv .a-rank{color:var(--text-3);font-size:var(--fs-small);font-weight:700}
  #dv .a-mid{display:grid;gap:3px;min-width:0}
  #dv .a-mid b{font-size:var(--fs-small)}
  #dv .a-mid small{font-size:var(--fs-caption);color:var(--warn);line-height:1.45}
  #dv .a-mid small.ok{color:var(--gain)}
  #dv .a-rate{text-align:right;display:grid}
  #dv .a-rate strong{color:var(--gain);font-size:var(--fs-h3)}
  #dv .a-rate small{font-size:var(--fs-caption);color:var(--text-2);white-space:nowrap}
  #dv .a-all{display:block;padding:12px 0 6px;border-top:1px solid var(--line);font-weight:600;color:var(--brand);text-decoration:underline}
  @media (max-width:899px){
    #dv{grid-template-columns:1fr;gap:20px}
    #dv .a-main{display:contents}
    #dv .a-ans{order:1}#dv aside{order:2;padding:14px 14px 6px}#dv .a-detail{order:3}
    #dv aside li:nth-child(n+4){display:none}
    #dv .a-head{gap:14px}#dv .a-head .dv-face{width:120px}
    #dv .a-big{font-size:52px}
    #dv aside li{grid-template-columns:14px 52px minmax(0,1fr) auto;gap:10px}
    #dv dl{margin-bottom:0}#dv .a-detail dl{margin-bottom:16px}
    #dv .dv-cta{flex-wrap:nowrap}#dv .dv-cta .btn{min-width:0;flex:1}
  }`, `
  <div class="a-main">
    <div class="a-ans">
      <p class="a-q">在星巴克刷 NT$800，最划算的是</p>
      <div class="a-head"><div><p class="a-big num">${top.rate}<small>${top.unit}</small></p>
        <h2>${top.bank} ${top.name}</h2><p class="a-get">這筆拿到 ${top.get}</p></div>${face(0)}</div>
      <dl>
        <div><dt>要先符合</dt><dd>${top.need}</dd></div>
        <div class="warn"><dt>這家店要注意</dt><dd>${top.warn}</dd></div>
      </dl>
    </div>
    <div class="a-detail">
      <dl>
        <div><dt>為什麼是 ${top.rate}</dt><dd>${top.why}；${top.cap}</dd></div>
      </dl>
      <div class="dv-cta"><button class="btn btn-ghost">加到我的卡</button><button class="btn">怎麼拿到 ${top.rate}</button></div>
    </div>
  </div>
  <aside><h3>也可以刷這幾張</h3><p class="sub">由高到低，金額是這筆 NT$800 約拿多少</p><ol>${alts}</ol>
    <a class="a-all" href="#">看全部 ${restCount}</a></aside>`);
