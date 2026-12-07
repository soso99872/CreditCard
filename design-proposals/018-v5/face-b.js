// 方向 B：加卡時，這張卡有多款就多一步「你的是哪一張？」大圖選；之後在單張卡彈窗用「換卡面」回到同一步（注入示意，不改正式程式）
// 用法：在 products/cardpick 執行 playwright-cli run-code --filename=design-proposals/018-v5/face-b.js（本機 PORT=8188 node scripts/server.mjs）
async page => {
  const W = 390;
  const CUBE = 'https://www.cathay-cube.com.tw/content/dam/cub-aem-cs/Image/Personal/product/credit-card/digicard/cube/';
  await page.setViewportSize({ width: W, height: 844 });
  await page.goto('http://localhost:8188/my-cards/');
  await page.evaluate(() => localStorage.setItem('cardpick:my-cards', JSON.stringify(['esun-unicard','hsbc-liveplus','kgi-eslite','ctbc-allme'])));
  await page.reload();
  await page.waitForSelector('.wall-card');
  await page.click('#add-card-btn');
  await page.waitForSelector('#add-card-dialog[open]');
  await page.evaluate((CUBE) => {
    const faces = [['V_signature', 'Visa'], ['M_Titanium', 'Mastercard'], ['JCB_precious', 'JCB']];
    const dlg = document.getElementById('add-card-dialog');
    dlg.querySelector('h2').textContent = '你的 CUBE 卡是哪一張？';
    dlg.querySelector('.field').remove();
    dlg.querySelector('#card-search-results').remove();
    const box = document.createElement('div');
    box.innerHTML = `<style>
      .fb-sub{margin:0 0 14px;font:400 14px system-ui;color:#5f6b65}
      .fb-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
      .fb-opt{border:1.5px solid #e7e3da;background:#fff;border-radius:14px;padding:8px 8px 10px;font:600 14px system-ui;color:#1d2a24;text-align:center;cursor:pointer}
      .fb-opt img{display:block;width:100%;aspect-ratio:1.586;object-fit:cover;border-radius:8px;margin-bottom:8px;box-shadow:0 2px 6px rgba(0,0,0,.12)}
      .fb-opt.on{border-color:#0b5540;box-shadow:0 0 0 2px #0b5540 inset;color:#0b5540}
      .fb-skip{display:block;margin:16px auto 4px;background:none;border:0;font:500 14px system-ui;color:#0b5540;text-decoration:underline;min-height:44px}
      .fb-note{margin:0;text-align:center;font:400 12px system-ui;color:#5f6b65}
    </style>
    <p class="fb-sub">國泰世華 CUBE 卡有 3 種卡面，回饋都一樣。選你手上那張，各頁就顯示它。</p>
    <div class="fb-grid">${faces.map(([f, n], i) => `<button type="button" class="fb-opt${i === 0 ? ' on' : ''}"><img src="${CUBE}${f}.png" alt="">${i === 0 ? '✓ ' : ''}${n}</button>`).join('')}</div>
    <button type="button" class="fb-skip">不確定，先用預設卡面</button>
    <p class="fb-note">之後在卡片裡按「換卡面」可以改</p>`;
    dlg.append(box);
  }, CUBE);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `../../sprints/018-cardpick-new-layout/shots/direction-face-B-${W}.png` });
}
