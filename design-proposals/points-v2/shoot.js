async page => {
  const out = [];
  for (const name of ['direction-b-claude']) {
    for (const w of [390,1440]) {
      await page.setViewportSize({width:w,height:900});
      await page.goto(`http://127.0.0.1:8765/design-proposals/points-v2/${name}.html`);
      const m = await page.evaluate(() => {
        for (const e of document.querySelectorAll('body *')) if (getComputedStyle(e).position==='fixed') e.style.position='static';
        const small=[...document.querySelectorAll('body *')].filter(e=>[...e.childNodes].some(n=>n.nodeType==3&&n.textContent.trim())&&parseFloat(getComputedStyle(e).fontSize)<12).length;
        return {sw:document.documentElement.scrollWidth, small, chars:document.body.innerText.replace(/\s/g,'').length};
      });
      await page.screenshot({path:`screenshots/${name}-${w}.png`, fullPage:true});
      out.push(`${name}-${w} ${JSON.stringify(m)}`);
    }
  }
  return out.join('\n');
}
