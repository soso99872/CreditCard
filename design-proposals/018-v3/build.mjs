// 刷哪張 v3 設計圖：全站同一套亮色調（暖白底＋墨綠主色），文字分段、內部訊息不上畫面
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { recommend } from "file:///C:/sideProject/products/cardpick/src/engine/index.mjs";
const D="C:/sideProject/products/cardpick/data/";
const j=f=>JSON.parse(readFileSync(D+f,"utf8"));
const cards=[];for(const f of readdirSync(D+"banks")){const b=JSON.parse(readFileSync(D+"banks/"+f,"utf8"));for(const c of (b.cards||[])) if(c.verified) cards.push({...c,bankId:c.bankId||b.bankId||b.id||f.replace(".json","")});}
const imgs=Object.fromEntries(j("card-images.json").items.map(i=>[i.cardId,i.file]));
const bankName=Object.fromEntries(j("issuers.json").map(i=>[i.id,i.name.replace(/\(台灣\)|商業儲蓄銀行|國際商業銀行|商業銀行|銀行/g,"")]));
const HUES=[178,212,335,150,248,24,290,5];const hue={};let hi=0;const col=b=>`hsl(${hue[b]??=HUES[hi++%8]} 30% 34%)`;
const ctx={merchants:j("merchants.json"),categoryKeywords:j("category-keywords.json"),categories:j("categories.json")};
const toR=x=>({id:x.cardId,name:x.cardName,bank:bankName[x.bankId]||x.bankId,bankId:x.bankId,rate:x.rateText,cap:x.capText,est:x.estimatedAmount,img:imgs[x.cardId]});
const rec=(q,amt=1000,ids=null)=>recommend({query:q,selectedCategoryId:null,cards,...ctx,cardIds:ids,today:"2026-12-06",amount:amt}).recommendations.map(toR);
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const IMG="file:///C:/sideProject/products/cardpick/data/card-images/";
const face=(r,st="")=>{const s=st?` style="${st}"`:"";return r.img?`<div class="face"${s}><img src="${IMG}${r.img}" alt=""></div>`:`<div class="face fb" style="--c:${col(r.bankId)};${st}"><span class="chip"></span><b>${esc(r.bank)}</b><small>${esc(r.name)}</small></div>`};
const pick=id=>{const c=cards.find(c=>c.id===id);return c&&{id,name:c.name,bank:bankName[c.bankId]||c.bankId,bankId:c.bankId,img:imgs[id]}};

const SHOPS=["全聯","蝦皮","7-ELEVEN","星巴克","Uber Eats","momo","家樂福","中油"];
const tiles=SHOPS.map(q=>({q,top:rec(q)[0]})).filter(t=>t.top);
const pl=rec("全聯");const top=pl[0];
const MINE=["cathay-cube","esun-unicard","taishin-richart","kgi-eslite","hsbc-liveplus"];
const mine=MINE.map(pick).filter(Boolean);
const mineBest=rec("全聯",1000,mine.map(m=>m.id))[0];
const sp=rec("蝦皮");

// 使用者看的條件：手寫成「回饋怎麼來／要做的事／上限／不算」四段（設計圖示範；正式版要從資料轉）
const PLAIN={
 "kgi-eslite":{from:"基本 0.3% ＋ 自動扣繳加碼 2%",todo:["卡費設定用凱基銀行帳戶自動扣繳"],cap:"加碼每月最多 400 點，約刷 20,000 元就到頂",no:["繳保費"]},
 "hsbc-liveplus":{from:"基本 0.88% ＋ 購物加碼 3% ＋ 自動扣繳加碼 1%",todo:["卡費設定用滙豐帳戶自動扣繳"],cap:"購物加碼每月最多 888 點，約刷 29,600 元就到頂",no:["綁 LINE Pay、街口付款只有 0.88%"]},
};
const P=PLAIN[top.id];

const CSS=`*{box-sizing:border-box;margin:0;padding:0}
:root{--bg:#f6f4ef;--card:#fff;--ink:#17181b;--mute:#6b6a64;--line:#e7e3da;--acc:#0e6b50;--acc-soft:#e6f1ec;--acc-ink:#0b5540;--warn:#9a5b12}
body{font-family:-apple-system,"Segoe UI","PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif;-webkit-font-smoothing:antialiased;background:var(--bg);color:var(--ink);min-height:100vh;line-height:1.5}
ul,ol{list-style:none}
.face{aspect-ratio:1.586;border-radius:12px;overflow:hidden;position:relative;box-shadow:0 1px 2px rgba(0,0,0,.1),0 8px 22px -10px rgba(0,0,0,.3)}
.face img{width:100%;height:100%;object-fit:cover;display:block}
.fb{background:linear-gradient(135deg,var(--c),color-mix(in oklab,var(--c),#000 30%));color:#fff;padding:9% 8%;display:flex;flex-direction:column;justify-content:flex-end}
.fb b{font-size:.8em;letter-spacing:.04em;position:absolute;top:9%;left:8%}.fb small{font-size:.62em;opacity:.85;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.chip{position:absolute;left:8%;top:38%;width:15%;aspect-ratio:1.3;border-radius:3px;background:linear-gradient(135deg,#e8d39a,#b8965a)}
.wrap{max-width:1180px;margin:0 auto;padding:14px 18px 100px}
.top{display:flex;align-items:center;justify-content:space-between;gap:12px}
.logo{font-weight:800;letter-spacing:.08em;font-size:17px;display:flex;align-items:center;gap:8px}.logo i{width:22px;height:15px;border-radius:4px;background:var(--acc);display:inline-block}
.ibtn{width:40px;height:40px;border-radius:50%;border:1px solid var(--line);background:#fff;display:grid;place-items:center;font-size:16px;color:var(--mute)}
.tab{position:fixed;left:0;right:0;bottom:0;background:rgba(255,255,255,.96);border-top:1px solid var(--line);display:flex;justify-content:space-around;padding:8px 0 16px;font-size:11px;color:var(--mute)}
.tab div{display:flex;flex-direction:column;align-items:center;gap:2px;min-width:64px}.tab i{font-style:normal;font-size:19px}.tab .on{color:var(--acc);font-weight:700}
.dnav{display:none}
.search{background:#fff;border:1px solid var(--line);border-radius:14px;padding:13px 15px;color:#8b887f;font-size:16px;display:flex;gap:10px;align-items:center}
.scrim{position:fixed;inset:0;background:rgba(23,24,27,.42)}
.sheet{position:fixed;left:0;right:0;bottom:0;background:#fff;border-radius:22px 22px 0 0;padding:10px 20px 26px;max-height:88vh;overflow:hidden;box-shadow:0 -12px 40px rgba(0,0,0,.16)}
.grab{width:40px;height:5px;border-radius:3px;background:#dcd8cf;margin:0 auto 14px}
.sh{display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;gap:10px}.sh h2{font-size:19px}.sh .x{flex:none;font-size:14px;color:var(--mute);border:1px solid var(--line);border-radius:999px;padding:6px 12px}
.btn{display:block;text-align:center;background:var(--acc);color:#fff;border-radius:14px;padding:14px;font-weight:700;font-size:15px}
.btn.ghost{background:#fff;color:var(--ink);border:1px solid var(--line)}
.note{font-size:12px;color:var(--mute)}
.pill{display:inline-block;padding:3px 9px;border-radius:999px;background:var(--acc-soft);color:var(--acc-ink);font-size:12px;font-weight:700}
.kv{display:grid;gap:0;background:#fff;border:1px solid var(--line);border-radius:16px;overflow:hidden}
.kv>div{display:grid;grid-template-columns:76px 1fr;gap:10px;padding:12px 14px;border-top:1px solid #f0ede6;font-size:14px}.kv>div:first-child{border-top:0}
.kv dt{color:var(--mute);font-size:13px;padding-top:1px}.kv dd b{font-weight:700}
.kv .no dd{color:var(--warn)}
.chips{display:flex;gap:8px;overflow:hidden}.chips span{flex:none;padding:8px 14px;border-radius:999px;font-size:14px;background:#fff;border:1px solid var(--line)}.chips .on{background:var(--acc);color:#fff;border-color:var(--acc);font-weight:700}
.toggle{width:46px;height:28px;border-radius:999px;background:#d9d5cc;position:relative;flex:none}.toggle i{position:absolute;left:3px;top:3px;width:22px;height:22px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.25)}.toggle.on{background:var(--acc)}.toggle.on i{left:21px}
.ph{border:1.5px dashed #c9c3b6;border-radius:14px;background:repeating-linear-gradient(135deg,#f1eee7 0 10px,#ece8df 10px 20px);display:grid;place-items:center;text-align:center;color:#8b857a;font-size:12px;padding:12px}
@media(min-width:900px){.tab{display:none}.wrap{padding:22px 40px 60px}
 .dnav{display:flex;gap:28px;font-size:14px;color:var(--mute)}.dnav .on{color:var(--acc);font-weight:700}
 .sheet{left:50%;top:50%;bottom:auto;right:auto;transform:translate(-50%,-50%);width:520px;border-radius:22px;max-height:86vh}.grab{display:none}}`;
const fix=`<script>for(const i of document.querySelectorAll(".face img")){const f=()=>{const W=i.naturalWidth,H=i.naturalHeight,c=document.createElement("canvas");c.width=W;c.height=H;const x=c.getContext("2d");x.drawImage(i,0,0);const d=x.getImageData(0,0,W,H).data;const bg=p=>d[p+3]<20||(d[p]>238&&d[p+1]>238&&d[p+2]>238);let l=0,r=W-1;const colBg=cx=>{for(let y=0;y<H;y+=2)if(!bg((y*W+cx)*4))return false;return true};while(l<W/2&&colBg(l))l++;while(r>W/2&&colBg(r))r--;const cw=r-l+1;if(cw<W*0.8&&cw<H){const o=document.createElement("canvas");o.width=H;o.height=cw;const y=o.getContext("2d");y.translate(H/2,cw/2);y.rotate(-Math.PI/2);y.drawImage(c,l,0,cw,H,-cw/2,-H/2,cw,H);i.onload=null;i.src=o.toDataURL()}};i.complete?f():i.onload=f}</script>`;
const page=(css,body,pop="")=>`<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${CSS}${css}</style><body>${body}${pop?`<div class="scrim"></div>${pop}`:""}${fix}</body></html>`;
const NAV=[["⌂","熟門熟路"],["⌕","找卡"],["▭","我的卡"],["☰","攻略"]];
const tabbar=on=>`<nav class="tab">${NAV.map(([i,t])=>`<div class="${t===on?"on":""}"><i>${i}</i>${t}</div>`).join("")}</nav>`;
const dnav=on=>`<div class="dnav">${NAV.map(([,t])=>`<span class="${t===on?"on":""}">${t}</span>`).join("")}</div>`;
const head=on=>`<div class="top"><div class="logo"><i></i>刷哪張</div>${dnav(on)}<div class="ibtn">◎</div></div>`;
const kv=p=>`<dl class="kv"><div><dt>回饋怎麼來</dt><dd>${esc(p.from)}</dd></div><div><dt>要做的事</dt><dd>${p.todo.map(esc).join("<br>")}</dd></div><div><dt>上限</dt><dd>${esc(p.cap)}</dd></div><div class="no"><dt>不算回饋</dt><dd>${p.no.map(esc).join("<br>")}</dd></div></dl>`;

// ===== 1 首頁：熟門熟路 =====
const homeCss=`.hello{margin-top:20px;font-size:28px;font-weight:800;letter-spacing:.02em}.hello span{display:block;font-size:15px;font-weight:500;color:var(--mute);margin-top:4px;letter-spacing:0}
.home .search{margin:16px 0 20px}
.row2{display:flex;justify-content:space-between;align-items:baseline;margin:0 2px 10px}.row2 b{font-size:16px}.row2 a{font-size:14px;color:var(--acc);font-weight:600}
.tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.t{background:#fff;border:1px solid var(--line);border-radius:18px;padding:12px 12px 14px;display:flex;flex-direction:column;gap:10px}
.t .m{font-weight:700;font-size:15px;display:flex;justify-content:space-between}.t .m small{color:#b3ae a3;color:#b0aba0;font-weight:400}.t .face{font-size:9px;border-radius:9px}
.t .rate b{font-size:24px;font-weight:800;color:var(--acc)}.t .rate small{display:block;font-size:12px;color:var(--mute);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.near{margin-top:14px;display:flex;align-items:center;gap:12px;background:var(--acc-soft);color:var(--acc-ink);border-radius:18px;padding:16px}
.near i{font-style:normal;font-size:22px}.near b{display:block;font-size:15px}.near span{font-size:13px;opacity:.8}.near em{margin-left:auto;font-style:normal;font-size:20px}
@media(min-width:900px){.hello{font-size:40px;margin-top:36px}.tiles{grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}.t{padding:16px}.t .face{font-size:12px}.home .search{max-width:560px}}`;
const homeBody=`<div class="wrap home">${head("熟門熟路")}
<div class="hello">熟門熟路<span>你常去的店，最划算的卡先排好了</span></div>
<div class="search">⌕ 今天要在哪裡刷？例如：全聯、蝦皮</div>
<div class="row2"><b>常去的店</b><a>編輯</a></div>
<div class="tiles">${tiles.map(t=>`<div class="t"><div class="m">${esc(t.q)}<small>›</small></div>${face(t.top)}<div class="rate"><b>${t.top.rate}</b><small>${esc(t.top.name)}</small></div></div>`).join("")}</div>
<div class="near"><i>◎</i><div><b>附近的店刷哪張</b><span>開地圖，身邊每間店一次看</span></div><em>›</em></div>
</div>${tabbar("熟門熟路")}`;

const MORE=["全聯","蝦皮","7-ELEVEN","星巴克","Uber Eats","momo","家樂福","中油","全家","好市多","foodpanda","麥當勞","台灣大車隊","Netflix","高鐵","誠品"];
const popEdit=`<div class="sheet"><div class="grab"></div><div class="sh"><h2>常去的店</h2><span class="x">完成</span></div>
<p class="note" style="margin-bottom:12px;font-size:13px">點一下加入或拿掉，最多 8 間。已選 8 間。</p>
<div style="display:flex;flex-wrap:wrap;gap:8px">${MORE.map((m,i)=>`<span style="padding:9px 14px;border-radius:999px;font-size:14px;${i<8?"background:var(--acc);color:#fff;font-weight:600":"background:#fff;border:1px solid var(--line)"}">${i<8?"✓ ":"+ "}${m}</span>`).join("")}</div>
<div class="search" style="margin-top:16px">⌕ 找不到？搜尋其他店</div></div>`;

const near=[["全聯","民生東路店","120 m"],["7-ELEVEN","富錦門市","180 m"],["星巴克","民生門市","260 m"],["家樂福","便利購","410 m"]].map(([q,b,d])=>({q,b,d,top:rec(q)[0]}));
const popNear=`<div class="sheet" style="padding:0;height:88vh;max-height:88vh"><div style="height:38%;position:relative;background:
 linear-gradient(90deg,transparent 48%,#fff 48% 52%,transparent 52%),linear-gradient(0deg,transparent 30%,#fff 30% 34%,transparent 34%),linear-gradient(0deg,transparent 70%,#fff 70% 73%,transparent 73%),linear-gradient(90deg,transparent 18%,#fff 18% 20%,transparent 20%),#eae7e0">
 ${[[24,18],[60,42],[30,64],[70,16]].map(([x,y],i)=>`<span style="position:absolute;left:${x}%;top:${y}%;background:var(--acc);color:#fff;font-size:11px;font-weight:700;padding:4px 9px;border-radius:999px;box-shadow:0 2px 6px rgba(0,0,0,.2)">${esc(near[i].q)} ${near[i].top.rate}</span>`).join("")}
 <span style="position:absolute;left:50%;top:52%;width:16px;height:16px;border-radius:50%;background:#2f6fe4;border:3px solid #fff;transform:translate(-50%,-50%);box-shadow:0 0 0 8px rgba(47,111,228,.2)"></span>
 <span style="position:absolute;right:14px;top:14px;background:#fff;font-size:14px;border-radius:999px;padding:6px 12px;box-shadow:0 1px 4px rgba(0,0,0,.15)">關閉</span>
 <span style="position:absolute;left:50%;bottom:12px;transform:translateX(-50%);background:#fff;font-size:13px;font-weight:700;border-radius:999px;padding:7px 14px;box-shadow:0 1px 4px rgba(0,0,0,.15)">↻ 查這一帶</span></div>
<div style="padding:16px 20px"><div class="sh" style="margin-bottom:4px"><h2>附近的店</h2><span class="note">由近到遠</span></div>
${near.map(n=>`<div style="display:grid;grid-template-columns:72px 1fr auto;gap:12px;align-items:center;padding:10px 0;border-bottom:1px solid #f0ede7">${face(n.top,"font-size:6px;border-radius:6px")}<div style="min-width:0"><b style="font-size:15px">${esc(n.q)}</b> <span class="note">${n.b}・${n.d}</span><div class="note" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">刷 ${esc(n.top.name)}</div></div><b style="font-size:20px;color:var(--acc)">${n.top.rate}</b></div>`).join("")}
</div></div>`;

// ===== 2 結果頁：大卡（亮色舞台）=====
const resCss=`.stage{background:linear-gradient(180deg,var(--acc-soft) 0%,var(--bg) 100%);padding-bottom:8px}
.stage .wrap{padding-bottom:0}
.stage .search{margin-top:14px}.stage .search b{color:var(--ink)}.stage .search span{margin-left:auto;font-size:14px;color:var(--acc);font-weight:600}
.amt{margin-top:10px}
.hero{display:grid;gap:18px;margin-top:20px}
.q{color:var(--mute);font-size:14px}.big{font-size:54px;font-weight:800;line-height:1;margin-top:6px;color:var(--acc)}
.nm{font-size:19px;font-weight:800;margin-top:10px}.sub{color:var(--mute);margin-top:2px;font-size:14px}
.hero .face{font-size:22px;max-width:420px;margin:0 auto;width:88%;transform:rotate(-2deg);box-shadow:0 26px 50px -22px rgba(14,60,45,.55)}
.mine{margin-top:12px;background:#fff;border:1px solid var(--line);border-radius:14px;padding:12px 14px;font-size:14px;display:flex;justify-content:space-between;align-items:center;gap:10px}.mine b{color:var(--acc)}
.mob{order:-1}
h3{margin:22px 2px 10px;font-size:15px;font-weight:800}
.rail{display:flex;gap:12px;overflow:hidden}
.alt{flex:0 0 160px;background:#fff;border:1px solid var(--line);border-radius:16px;padding:10px}
.alt .face{font-size:11px;border-radius:9px}.alt p{margin-top:8px;font-size:12px;color:var(--mute);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.alt strong{display:block;font-size:20px;color:var(--acc)}
.cta{position:fixed;left:0;right:0;bottom:66px;padding:10px 18px;background:linear-gradient(transparent,var(--bg) 30%);display:grid;grid-template-columns:1fr 1.3fr;gap:10px}
@media(min-width:900px){.hero{grid-template-columns:1fr 1.05fr;align-items:center;gap:56px}.mob{order:0}.big{font-size:76px}.rail{overflow:visible}.alt{flex:1}.cta{position:static;padding:0;background:none;margin-top:16px;max-width:420px}.amt{max-width:560px}}`;
const resBody=`<div class="stage"><div class="wrap">${head("找卡")}
<div class="search">⌕ <b>全聯</b><span>換一間</span></div>
<div class="chips amt">${["300","1,000","3,000","10,000","其他金額"].map(a=>`<span class="${a==="1,000"?"on":""}">${a==="其他金額"?a:"$"+a}</span>`).join("")}</div>
<div class="hero"><div class="mob">${face(top)}</div><div><div class="q">在全聯刷 $1,000，最划算的是</div><div class="big">${top.rate}</div><div class="nm">${esc(top.name)}</div><div class="sub">${esc(top.bank)}・這筆約回饋 ${top.est} 元</div>
${mineBest?`<div class="mine"><span>你的卡裡最好：${esc(mineBest.name)}</span><b>${mineBest.rate}</b></div>`:""}
<div class="cta"><span class="btn ghost">加到我的卡</span><span class="btn">怎麼拿到 ${top.rate}</span></div></div></div></div></div>
<div class="wrap" style="padding-top:0;padding-bottom:170px"><h3>重點</h3>${kv(P)}
<h3>其他選擇</h3><div class="rail">${pl.slice(1,6).map((r,i)=>`<div class="alt">${face(r)}<p>第 ${i+2} 名・${esc(r.name)}</p><strong>${r.rate}</strong></div>`).join("")}</div></div>${tabbar("找卡")}`;

const popCond=`<div class="sheet"><div class="grab"></div><div class="sh"><h2>怎麼拿到 ${top.rate}</h2><span class="x">關閉</span></div>
<div style="display:grid;grid-template-columns:110px 1fr;gap:14px;align-items:center;margin-bottom:16px">${face(top,"font-size:9px")}<div><b style="font-size:16px">${esc(top.name)}</b><div class="note" style="margin-top:2px;font-size:13px">${esc(top.bank)}・${esc(P.from)}</div></div></div>
<ol style="display:grid;gap:10px">${[...P.todo,"結帳時直接刷這張卡"].map((c,i)=>`<li style="display:flex;gap:12px;background:var(--bg);border-radius:14px;padding:12px 14px;font-size:14px"><b style="flex:none;width:22px;height:22px;border-radius:50%;background:var(--acc);color:#fff;display:grid;place-items:center;font-size:12px">${i+1}</b><span>${esc(c)}</span></li>`).join("")}</ol>
<div style="margin:14px 2px;font-size:14px;display:grid;gap:6px"><div><span class="note" style="font-size:13px">上限</span>　${esc(P.cap)}</div><div style="color:var(--warn)"><span class="note" style="font-size:13px">不算</span>　${P.no.map(esc).join("、")}</div></div>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><span class="btn ghost">加到我的卡</span><span class="btn">看全聯攻略</span></div></div>`;

const popAmt=`<div class="sheet"><div class="grab"></div><div class="sh"><h2>這筆刷多少？</h2><span class="x">關閉</span></div>
<div style="font-size:44px;font-weight:800;text-align:center;margin:4px 0 4px">$ 2,480</div><p class="note" style="text-align:center;margin-bottom:12px;font-size:13px">金額會影響上限，刷越多差越多</p>
<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">${["1","2","3","4","5","6","7","8","9","00","0","⌫"].map(k=>`<span style="text-align:center;padding:12px 0;border-radius:12px;font-size:20px;background:var(--bg)">${k}</span>`).join("")}</div>
<div style="display:flex;justify-content:space-between;align-items:center;margin:14px 2px;padding:12px 0;border-top:1px solid var(--line)"><div><b style="font-size:15px">只看我的卡</b><div class="note" style="font-size:13px">${mine.length} 張</div></div><span class="toggle"><i></i></span></div>
<span class="btn">看結果</span></div>`;

// ===== 3 我的卡 =====
const myCss=`.hello{margin-top:20px;font-size:28px;font-weight:800}.hello span{display:block;font-size:15px;font-weight:500;color:var(--mute);margin-top:4px}
.stack{margin-top:20px}.stack .face{font-size:18px}.stack .s{margin-top:-48%}.stack .s:first-child{margin-top:0}
.add{margin-top:18px;background:var(--acc-soft);color:var(--acc-ink);border-radius:16px;padding:15px;text-align:center;font-size:15px;font-weight:700}
@media(min-width:900px){.hello{font-size:40px;margin-top:36px}.stack{display:grid;grid-template-columns:repeat(3,1fr);gap:22px}.stack .s{margin-top:0}.add{max-width:360px}}`;
const myBody=`<div class="wrap">${head("我的卡")}
<div class="hello">我的卡<span>${mine.length} 張・點一張，看它在哪裡最好用</span></div>
<div class="stack">${mine.map(m=>`<div class="s">${face(m)}</div>`).join("")}</div>
<div class="add">＋ 加一張卡</div></div>${tabbar("我的卡")}`;

const addList=["cathay-cube","cathay-shopee","esun-pi-wallet","esun-unicard","fubon-jcard","taishin-richart"].map(pick).filter(Boolean);
const popAdd=`<div class="sheet"><div class="grab"></div><div class="sh"><h2>加一張卡</h2><span class="x">完成</span></div>
<div class="search">⌕ 銀行或卡名，例如：國泰、CUBE</div>
<div class="chips" style="margin:12px 0">${["常見","國泰","玉山","台新","富邦","中信"].map((b,i)=>`<span class="${i?"":"on"}">${b}</span>`).join("")}</div>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">${addList.map(m=>`<div style="position:relative">${face(m,"font-size:9px;border-radius:9px")}<p style="font-size:12px;margin-top:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(m.name)}</p>${MINE.includes(m.id)?`<b style="position:absolute;right:6px;top:6px;width:24px;height:24px;border-radius:50%;background:var(--acc);color:#fff;display:grid;place-items:center;font-size:13px">✓</b>`:""}</div>`).join("")}</div></div>`;

const one=mine[0];
const oneBest=["全聯","蝦皮","7-ELEVEN","星巴克","Uber Eats","momo","家樂福","中油","全家","foodpanda"].map(q=>({q,r:rec(q,1000,[one.id])[0]})).filter(x=>x.r).sort((a,b)=>parseFloat(b.r.rate)-parseFloat(a.r.rate)).slice(0,4);
const popOne=`<div class="sheet"><div class="grab"></div><div class="sh"><h2>${esc(one.name)}</h2><span class="x">關閉</span></div>
${face(one,"font-size:16px;margin:0 8px")}
<p style="margin:16px 2px 4px;font-weight:800;font-size:15px">這張卡在哪裡最好用</p>
<div>${oneBest.map(x=>`<div style="display:flex;justify-content:space-between;padding:11px 2px;border-bottom:1px solid #f0ede7;font-size:15px"><span>${esc(x.q)}</span><b style="color:var(--acc)">${x.r.rate}</b></div>`).join("")}</div>
<div style="display:flex;justify-content:space-between;align-items:center;margin-top:16px;font-size:14px"><span class="btn ghost" style="padding:10px 16px">‹ 上一張</span><span style="color:#b3261e">移除</span><span class="btn ghost" style="padding:10px 16px">下一張 ›</span></div></div>`;

// ===== 4 攻略（參考 Money101：先給結論、目錄、分段步驟、常見問題放最後）=====
const gCss=`.hello{margin-top:20px;font-size:28px;font-weight:800}.hello span{display:block;font-size:15px;font-weight:500;color:var(--mute);margin-top:4px}
.g-search{margin:16px 0 12px}
.feat{background:#fff;border:1px solid var(--line);border-radius:20px;overflow:hidden;margin-top:14px}.feat .ph{border:0;border-radius:0;aspect-ratio:16/8}
.feat .in{padding:14px 16px 16px}.feat h2{font-size:19px;line-height:1.35;margin:6px 0 4px}.feat p{font-size:14px;color:var(--mute)}
.gl{display:grid;gap:10px;margin-top:12px}
.gi{display:grid;grid-template-columns:92px 1fr;gap:12px;background:#fff;border:1px solid var(--line);border-radius:16px;padding:10px;align-items:center}.gi .ph{aspect-ratio:1;font-size:10px;padding:4px}
.gi b{font-size:15px;line-height:1.35;display:block}.gi small{font-size:12px;color:var(--mute)}
@media(min-width:900px){.hello{font-size:40px;margin-top:36px}.gwrap{display:grid;grid-template-columns:1.3fr 1fr;gap:22px;align-items:start}.gl{margin-top:14px}}`;
const G=[["攻略","LINE Points 怎麼拿最多、怎麼用才不浪費","點數"],["到期提醒","12/31 到期：313 條回饋規則，你的卡在不在？","年底"],["換卡","明年換哪張？2027 回饋改版一次看","換卡"],["超商","7-ELEVEN、全家刷哪張：支付、集點一起算","超商"]];
const gBody=`<div class="wrap">${head("攻略")}
<div class="hello">攻略<span>在哪裡刷、怎麼疊最划算，一篇講完</span></div>
<div class="search g-search">⌕ 找攻略，例如：蝦皮、LINE Points</div>
<div class="chips">${["全部","網購","超商","點數","換卡","到期"].map((c,i)=>`<span class="${i?"":"on"}">${c}</span>`).join("")}</div>
<div class="gwrap"><div class="feat"><div class="ph">【待生圖 G-1】蝦皮攻略封面：手機購物車＋信用卡＋蝦幣，品牌墨綠色調</div><div class="in"><span class="pill">網購</span><h2>蝦皮怎麼省最多？刷哪張卡、什麼時候刷</h2><p>先領券、再用蝦幣，剩下刷 ${sp[0].rate} 的卡。四步做完，一單省最多。</p></div></div>
<div class="gl">${G.map(([t,h,p],i)=>`<div class="gi"><div class="ph">【待生圖 G-${i+2}】${p}縮圖</div><div><span class="pill">${t}</span><b style="margin-top:4px">${h}</b></div></div>`).join("")}</div></div>
</div>${tabbar("攻略")}`;

const STEPS=[
 ["先領平台券、免運券","結帳前，先把能領的券領起來。",["券能不能一起用，以結帳頁顯示為準","哪幾天券最多，看文末的省錢日"],"G-6：蝦皮 App「領券中心」位置示意（手機畫面，標出入口）"],
 ["再用蝦幣折抵","蝦幣 1 個折 1 元，但有上限。",["一筆最多折訂單金額的 25%","每 24 小時最多用 2,000 蝦幣","3 個月到期，先拿到的先扣"],"G-7：結帳頁「蝦幣折抵」開關示意"],
 [`剩下的刷 ${sp[0].name}`,`這張在蝦皮回饋 ${sp[0].rate}，刷 $1,000 約回 ${sp[0].est} 元。`,["卡費設定用滙豐帳戶自動扣繳","購物加碼每月最多 888 點，約刷 29,600 元就到頂","綁 LINE Pay、街口付款只有 0.88%，要直接刷卡"],null],
 ["拿到的點數怎麼花","每張卡的點數怎麼折、何時到期都不一樣。",["到「我的卡」點這張卡就看得到"],null],
];
const artCss=gCss+`.art{max-width:720px;margin:0 auto}
.crumb{font-size:13px;color:var(--mute);margin-top:16px}.art h1{font-size:25px;line-height:1.35;margin:8px 0 6px}
.meta{font-size:13px;color:var(--mute)}
.key{margin-top:14px;background:var(--acc-soft);border-radius:16px;padding:14px 16px}.key b{color:var(--acc-ink);font-size:14px}.key ol{margin-top:6px;display:grid;gap:4px;font-size:15px;counter-reset:k}.key li{counter-increment:k;display:flex;gap:8px}.key li::before{content:counter(k);flex:none;width:20px;height:20px;border-radius:50%;background:var(--acc);color:#fff;font-size:12px;display:grid;place-items:center;margin-top:2px}
.hero-ph{margin-top:14px;aspect-ratio:16/9}
.toc{margin-top:12px;display:flex;justify-content:space-between;align-items:center;background:#fff;border:1px solid var(--line);border-radius:14px;padding:12px 14px;font-size:14px}.toc span{color:var(--acc);font-weight:600}
.st{margin-top:22px}.st h2{font-size:19px;display:flex;gap:10px;align-items:center}.st h2 i{font-style:normal;flex:none;width:28px;height:28px;border-radius:50%;background:var(--ink);color:#fff;display:grid;place-items:center;font-size:14px}
.st .lead{margin-top:6px;font-size:16px;font-weight:600}.st ul{margin-top:8px;display:grid;gap:6px}.st li{font-size:15px;padding-left:16px;position:relative;color:#38383a}.st li::before{content:"";position:absolute;left:3px;top:10px;width:5px;height:5px;border-radius:50%;background:var(--acc)}
.st .ph{margin-top:12px;aspect-ratio:16/10}
.pickc{margin-top:12px;display:grid;grid-template-columns:120px 1fr;gap:14px;align-items:center;background:#fff;border:1px solid var(--line);border-radius:16px;padding:12px}.pickc .face{font-size:9px}.pickc b{font-size:22px;color:var(--acc)}
.faq{margin-top:26px}.faq h2{font-size:19px;margin-bottom:8px}.faq div{background:#fff;border:1px solid var(--line);border-radius:14px;padding:12px 14px;margin-top:8px;font-size:15px;display:flex;justify-content:space-between}
.end{margin-top:18px;font-size:12px;color:var(--mute)}`;
const artBody=`<div class="wrap">${head("攻略")}<div class="art">
<div class="crumb">攻略 › 網購</div>
<h1>蝦皮怎麼省最多？刷哪張卡、什麼時候刷</h1><div class="meta">12 月更新・3 分鐘看完</div>
<div class="key"><b>先看重點</b><ol><li>先領券，再用蝦幣折（最多折 25%）</li><li>剩下的刷 ${esc(sp[0].name)}，回饋 ${sp[0].rate}</li><li>直接刷卡，不要綁 LINE Pay、街口</li></ol></div>
<div class="ph hero-ph">【待生圖 G-5】流程圖：領券 → 蝦幣折抵 → 刷卡 → 點數折帳單（四格圖示，墨綠色調）</div>
<div class="toc">本文目錄・4 步＋常見問題<span>展開 ▾</span></div>
${STEPS.map(([h,lead,li,ph],i)=>`<section class="st"><h2><i>${i+1}</i>${esc(h)}</h2><p class="lead">${esc(lead)}</p>${i===2?`<div class="pickc">${face(sp[0])}<div><div class="note">蝦皮刷這張</div><b>${sp[0].rate}</b><div class="note">第二名 ${esc(sp[1].name)} ${sp[1].rate}</div></div></div>`:""}<ul>${li.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>${ph?`<div class="ph">【待生圖 ${ph.split("：")[0]}】${esc(ph.split("：")[1])}</div>`:""}</section>`).join("")}
<section class="faq"><h2>常見問題</h2>${["蝦皮用哪張卡回饋最高？","用蝦幣折抵後，刷卡還有回饋嗎？","蝦皮店到店付款可以刷卡嗎？"].map(q=>`<div>${q}<span>＋</span></div>`).join("")}</section>
<p class="end">實際回饋以銀行公告為準。</p>
</div></div>${tabbar("攻略")}`;

const popToc=`<div class="sheet"><div class="grab"></div><div class="sh"><h2>本文目錄</h2><span class="x">關閉</span></div>
<ol style="display:grid;gap:4px">${[...STEPS.map(s=>s[0]),"常見問題"].map((t,i)=>`<li style="display:flex;gap:12px;align-items:center;padding:12px 4px;border-bottom:1px solid #f0ede7;font-size:16px${i===0?";color:var(--acc);font-weight:700":""}"><b style="width:22px;color:var(--mute);font-size:13px">${i<4?i+1:"Q"}</b>${esc(t)}</li>`).join("")}</ol>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:16px"><span class="btn ghost">分享這篇</span><span class="btn">直接看第 3 步</span></div></div>`;

const out={
 "1-home":page(homeCss,homeBody),"1a-home-edit":page(homeCss,homeBody,popEdit),"1b-home-near":page(homeCss,homeBody,popNear),
 "2-result":page(resCss,resBody),"2a-result-cond":page(resCss,resBody,popCond),"2b-result-amount":page(resCss,resBody,popAmt),
 "3-mycards":page(myCss,myBody),"3a-mycards-add":page(myCss,myBody,popAdd),"3b-mycards-one":page(myCss,myBody,popOne),
 "4-guides":page(gCss,gBody),"4a-guide-article":page(artCss,artBody),"4b-guide-toc":page(artCss,artBody,popToc)};
for(const [k,v] of Object.entries(out)) writeFileSync(k+".html",v);
console.log("top",top.name,top.rate,"| sp",sp[0].name,sp[0].rate,sp[0].est,sp[1].name,sp[1].rate);
