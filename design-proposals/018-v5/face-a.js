// 方向 A：單張卡彈窗裡，卡面下方一排小縮圖「你的是哪一張？」點了就換（注入示意，不改正式程式）
// 用法：在 products/cardpick 執行 playwright-cli run-code --filename=design-proposals/018-v5/face-a.js（本機 PORT=8188 node scripts/server.mjs）
async page => {
  const W = 390;
  const CUBE = 'https://www.cathay-cube.com.tw/content/dam/cub-aem-cs/Image/Personal/product/credit-card/digicard/cube/';
  await page.setViewportSize({ width: W, height: 844 });
  await page.goto('http://localhost:8188/my-cards/');
  await page.evaluate(() => localStorage.setItem('cardpick:my-cards', JSON.stringify(['cathay-cube','esun-unicard','hsbc-liveplus','kgi-eslite','ctbc-allme'])));
  await page.reload();
  await page.waitForSelector('.wall-card');
  await page.evaluate(() => { const b = document.querySelectorAll('.wall-card')[0]; b.click(); if (!document.querySelector('dialog[open]')) b.click(); });
  await page.waitForSelector('#card-panel[open]');
  await page.evaluate((CUBE) => {
    const faces = [['V_signature', 'Visa'], ['M_Titanium', 'Mastercard'], ['JCB_precious', 'JCB']];
    const pick = 1; // 示意：使用者選了第 2 款
    const img = document.querySelector('#panel-face img.card-face');
    if (img) img.src = CUBE + faces[pick][0] + '.png';
    const box = document.createElement('div');
    box.innerHTML = `<style>
      .fa-pick{margin:14px 0 4px}
      .fa-pick p{margin:0 0 8px;font:600 14px system-ui;color:#1d2a24}
      .fa-pick p span{font-weight:400;color:#5f6b65;font-size:13px}
      .fa-row{display:flex;gap:10px}
      .fa-opt{flex:1;border:1.5px solid #e7e3da;background:#fff;border-radius:12px;padding:6px 6px 8px;font:500 12px system-ui;color:#3b4641;text-align:center;min-height:44px;cursor:pointer}
      .fa-opt img{display:block;width:100%;aspect-ratio:1.586;object-fit:cover;border-radius:6px;margin-bottom:6px}
      .fa-opt[aria-pressed=true]{border-color:#0b5540;box-shadow:0 0 0 2px #0b5540 inset;color:#0b5540;font-weight:700}
    </style>
    <div class="fa-pick" role="group" aria-label="選卡面">
      <p>你的是哪一張？ <span>選了之後，各頁都顯示這張</span></p>
      <div class="fa-row">${faces.map(([f, n], i) => `<button type="button" class="fa-opt" aria-pressed="${i === pick}"><img src="${CUBE}${f}.png" alt="">${i === pick ? '✓ ' : ''}${n}</button>`).join('')}</div>
    </div>`;
    document.getElementById('panel-face').after(box);
  }, CUBE);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `../../sprints/018-cardpick-new-layout/shots/direction-face-A-${W}.png` });
}
