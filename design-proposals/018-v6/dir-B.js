// 方向 B「比較表」：上面一句話答案，下面排名表當主角（第 1 列標最划算）；手機每列變一張小卡。
const top = D[0];
const rows = D.map((d, i) => `
  <li class="${i ? "" : "best"}"><span class="b-rank num">${i ? i + 1 : "最划算"}</span>
    <div class="b-card">${face(i)}<b>${d.bank}<br>${d.name}</b></div>
    <div class="b-get"><strong class="num">${d.rate}</strong><small class="num">${d.nt}</small></div>
    <div class="b-need"><em>要先符合</em>${d.need ? d.need : `<span class="ok">${d.easy}</span>`}</div>
    <div class="b-warn"><em>要注意</em>${d.warn || '<span class="none">—</span>'}</div></li>`).join("");
return mount(`
  #dv{padding-top:8px}
  #dv .b-ans{display:flex;align-items:flex-end;justify-content:space-between;gap:24px;margin-bottom:18px}
  #dv .b-ans p{margin:0;font-size:var(--fs-h3);line-height:1.5;max-width:640px}
  #dv .b-ans p b{color:var(--gain)}
  #dv .b-head,#dv li{display:grid;grid-template-columns:72px 240px 120px minmax(0,1fr) minmax(0,.9fr);gap:20px;align-items:center}
  #dv .b-head{padding:0 20px 8px;font-size:var(--fs-caption);color:var(--text-3);font-weight:600}
  #dv ol{list-style:none;margin:0;padding:0;background:var(--surface);border-radius:16px;box-shadow:var(--shadow-surface);overflow:hidden}
  #dv li{padding:14px 20px;border-top:1px solid var(--line);font-size:var(--fs-small);line-height:1.55}
  #dv li:first-child{border-top:0}
  #dv li.best{background:var(--brand-soft)}
  #dv .b-rank{font-weight:700;color:var(--text-3)}
  #dv li.best .b-rank{color:var(--surface);background:var(--brand);border-radius:999px;padding:3px 10px;font-size:var(--fs-caption);justify-self:start}
  #dv .b-card{display:grid;grid-template-columns:72px 1fr;gap:12px;align-items:center}
  #dv .b-get{display:grid}
  #dv .b-get strong{font-size:var(--fs-h2);color:var(--gain);line-height:1.1}
  #dv li.best .b-get strong{font-size:2.25rem}
  #dv .b-get small{color:var(--text-2);font-size:var(--fs-caption)}
  #dv em{display:none;font-style:normal}
  #dv .b-need{color:var(--text)}
  #dv .b-warn{color:var(--warn)}
  #dv .ok{color:var(--gain)}#dv .none{color:var(--text-3)}
  #dv .b-all{display:inline-block;margin-top:12px;font-weight:600;color:var(--brand);text-decoration:underline}
  @media (max-width:899px){
    #dv .b-ans{flex-direction:column;align-items:stretch}
    #dv .b-ans p{font-size:var(--fs-body)}
    #dv .b-head{display:none}
    #dv ol{background:none;box-shadow:none;display:grid;gap:10px;overflow:visible}
    #dv li{grid-template-columns:minmax(0,1fr) auto;gap:8px 12px;background:var(--surface);border:0;border-radius:14px;box-shadow:var(--shadow-surface);padding:12px 14px}
    #dv .b-rank{grid-column:1/-1}
    #dv .b-card{grid-template-columns:56px 1fr}
    #dv .b-need,#dv .b-warn{grid-column:1/-1}
    #dv em{display:inline;color:var(--text-3);margin-right:6px}
    #dv li:not(.best) .b-warn:has(.none){display:none}
    #dv .dv-cta{flex-wrap:nowrap}#dv .dv-cta .btn{min-width:0;flex:1}
  }`, `
  <div class="b-ans"><p>在星巴克刷 NT$800，最划算的是 <b>${top.bank} ${top.name} ${top.rate}</b>，這筆拿到${top.get}，前提是你是元大鑽石會員。</p>
    <div class="dv-cta"><button class="btn btn-ghost">加到我的卡</button><button class="btn">怎麼拿到 ${top.rate}</button></div></div>
  <div class="b-head"><span>名次</span><span>卡</span><span>這筆 NT$800</span><span>要先符合</span><span>這家店要注意</span></div>
  <ol>${rows}</ol>
  <a class="b-all" href="#">看全部 ${restCount}</a>`);
