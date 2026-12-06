// 方向 2B：篩選膠囊（像 Money101 篩選列）＋「已排除幾張」提示條
async page => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('http://localhost:8188/?q=' + encodeURIComponent('全聯') + '&scope=all&amount=1000');
  await page.waitForSelector('#result-title');
  await page.evaluate(() => {
    const chip = (icon, t, on) => `<button type="button" style="display:inline-flex;align-items:center;gap:6px;border:1.5px solid ${on ? '#0b5540' : '#d8d3c6'};border-radius:999px;padding:8px 14px;font:600 14px system-ui;background:${on ? '#e3f0ea' : '#fff'};color:${on ? '#0b5540' : '#444'}">${icon} ${t}</button>`;
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:8px;margin:12px 18px 0;align-items:center';
    row.innerHTML = '<span style="font-size:13px;color:#666">篩選</span>' + chip('✓', '只看無腦刷', true) + chip('＋', '只看我的卡', false);
    document.getElementById('amount-chips').after(row);
    const n = (document.getElementById('gated-hint-btn').textContent.match(/\d+/) || ['2'])[0];
    const bar = document.createElement('p');
    bar.style.cssText = 'margin:10px 18px 0;padding:10px 14px;border-radius:12px;background:#fff6e0;color:#6b4e00;font-size:13px;display:flex;justify-content:space-between;gap:8px';
    bar.innerHTML = `<span>已先排除 ${n} 張要做事才有的卡</span><b style="white-space:nowrap">一起看 ›</b>`;
    row.after(bar);
    document.getElementById('gated-hint').hidden = true;
  });
  await page.waitForTimeout(400);
  await page.screenshot({ path: '../../sprints/018-cardpick-new-layout/shots/direction-2B-390.png' });
}
