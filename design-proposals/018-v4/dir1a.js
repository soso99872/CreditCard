// 用法：playwright-cli run-code --filename=dir1.js（先設 globalThis 變數無效，改由 page.evaluate 帶參數）
async page => {
  const variant = 'A';
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('http://localhost:8188/my-cards/');
  await page.evaluate(() => localStorage.setItem('cardpick:my-cards', JSON.stringify(['cathay-cube','esun-unicard','hsbc-liveplus','kgi-eslite','ctbc-allme'])));
  await page.reload();
  await page.waitForSelector('.wall-card');
  await page.evaluate(() => { const b = document.querySelectorAll('.wall-card')[0]; b.click(); if (!document.querySelector('dialog[open]')) b.click(); });
  await page.waitForSelector('#card-panel[open], dialog[open]');
  await page.addStyleTag({ path: 'design-proposals/018-v4/card-back.css' });
  await page.evaluate((variant) => {
    const host = document.getElementById('panel-face');
    const front = host.querySelector('.card-face');
    const bank = document.getElementById('panel-bank').textContent;
    host.classList.add('v4-stage');
    host.innerHTML = `<div class="v4-card"><div class="v4-side v4-front"></div><div class="v4-side v4-back"><div class="stripe"></div><div class="sign"></div><div class="cvv">123</div><div class="bank">${bank}</div><div class="demo">示意卡背</div></div></div>`;
    host.querySelector('.v4-front').append(front, Object.assign(document.createElement('div'), { className: 'v4-glare' }));
    const card = host.querySelector('.v4-card');
    const after = document.createElement('div');
    if (variant === 'A') {
      card.style.transform = 'rotateX(10deg) rotateY(-32deg)';
      card.querySelector('.v4-glare').style.cssText = '--gx:78%;--gy:18%';
      after.innerHTML = `<div class="v4-shadow"></div><p class="v4-hint">↔ 用手指拖著轉，放開會轉回正面</p><p style="text-align:center;margin:8px 0 0"><button type="button" style="border:1px solid var(--line,#e7e3da);background:#fff;border-radius:999px;padding:8px 16px;font:600 14px system-ui;color:#0b5540">翻到背面</button></p>`;
    } else {
      card.style.transform = 'rotateY(152deg)';
      host.querySelector('.v4-back').insertAdjacentHTML('beforeend', '<div class="v4-glare" style="--gx:20%;--gy:80%"></div>');
      after.innerHTML = `<div class="v4-shadow"></div>
        <div style="display:flex;align-items:center;gap:10px;margin:10px 4px 0">
          <span style="font-size:12px;color:#666">0°</span>
          <div style="flex:1;height:4px;border-radius:2px;background:#e7e3da;position:relative"><div style="position:absolute;left:0;width:42%;height:100%;background:#0b5540;border-radius:2px"></div><div style="position:absolute;left:42%;top:50%;width:22px;height:22px;margin:-11px;border-radius:50%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.3)"></div></div>
          <span style="font-size:12px;color:#666">360°</span>
        </div>
        <div role="group" style="display:flex;justify-content:center;margin:12px 0 0"><span style="display:inline-flex;background:#efece4;border-radius:999px;padding:3px">
          <button type="button" style="border:0;background:transparent;border-radius:999px;padding:7px 18px;font:600 14px system-ui;color:#555">正面</button>
          <button type="button" style="border:0;background:#fff;border-radius:999px;padding:7px 18px;font:600 14px system-ui;color:#0b5540;box-shadow:0 1px 3px rgba(0,0,0,.15)">背面</button></span></div>
        <p class="v4-hint">拖卡片或拉滑桿轉，放開就停在那個角度</p>`;
    }
    host.after(after);
  }, variant);
  await page.waitForTimeout(700);
  await page.screenshot({ path: `../../sprints/018-cardpick-new-layout/shots/direction-1${variant}-390.png` });
}
