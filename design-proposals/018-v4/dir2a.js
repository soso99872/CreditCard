// 方向 2A：金額下面兩組分段切換，一眼看到目前套用哪個
async page => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('http://localhost:8188/?q=' + encodeURIComponent('全聯') + '&scope=all&amount=1000');
  await page.waitForSelector('#result-title');
  await page.evaluate(() => {
    const seg = (a, b, on) => `<span style="display:inline-flex;background:#efece4;border-radius:999px;padding:3px;flex:1">${[a, b].map((t, i) => `<button type="button" style="flex:1;border:0;border-radius:999px;padding:8px 6px;font:600 13px system-ui;white-space:nowrap;${i === on ? 'background:#0b5540;color:#fff' : 'background:transparent;color:#555'}">${t}</button>`).join('')}</span>`;
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:8px;margin:10px 18px 0';
    row.innerHTML = seg('全部的卡', '我的卡', 0) + seg('無腦刷', '含要做事的', 0);
    document.getElementById('amount-chips').after(row);
    const q = document.getElementById('result-title');
    q.innerHTML = q.textContent.replace('，', '，<b style="color:#0b5540">全部的卡・只算無腦刷</b>，');
  });
  await page.waitForTimeout(400);
  await page.screenshot({ path: '../../sprints/018-cardpick-new-layout/shots/direction-2A-390.png' });
}
