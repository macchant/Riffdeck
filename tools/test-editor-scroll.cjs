// From repo root, with Playwright and Chromium installed. No external requests.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    const page = await browser.newPage({serviceWorkers:'block'});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(4000);
    await page.route('**/*', r => r.request().url().startsWith('http://localhost:8123/')
      && r.request().resourceType() === 'document' ? r.fulfill({path:'index.html'}) : r.abort());
    await require('./workspace-assets.cjs')(page);
    await page.goto('http://localhost:8123/?library=personal');
    const content = '[C]test line\n'.repeat(160);
    await page.click('#btn-add-song');
    await page.fill('#edit-title','Fixture');
    await page.fill('#edit-content',content);
    const yt = page.locator('#edit-yt');
    await yt.fill('https://youtu.be/abcdefghijkx');
    await page.waitForTimeout(300);
    await page.keyboard.press('Backspace');
    assert.equal(await yt.inputValue(),'https://youtu.be/abcdefghijk');
    assert(await page.isVisible('#editor-modal.active'));
    await page.evaluate(()=>document.activeElement.blur());
    assert(await page.evaluate(()=>!document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'Backspace',bubbles:true,cancelable:true}))));
    await page.keyboard.press('n');
    assert.equal(await page.inputValue('#edit-title'),'Fixture');
    page.once('dialog', d=>d.dismiss());
    await page.keyboard.press('Escape');
    assert(await page.isVisible('#editor-modal.active'));
    await yt.fill('https://example.org/watch?v=abcdefghijk');
    await page.click('#editor-save');
    assert(await page.isVisible('#editor-modal.active'));
    await yt.fill('https://www.youtube.com/watch?v=abcdefghijk&t=5');
    await page.click('#editor-save');
    const id = () => page.evaluate(()=>currentSong().youtube_id);
    assert.equal(await id(),'abcdefghijk');
    await page.click('#library-actions summary');
    await page.click('#btn-import');
    await page.setInputFiles('#import-file',{name:'chart.json',mimeType:'application/json',
      buffer:Buffer.from(JSON.stringify({songs:[{title:'Fixture',content,youtube_id:''}]}))});
    await page.waitForSelector('#import-preview:not([hidden])');
    await page.selectOption('#import-dupes','overwrite');
    await page.click('#import-run');
    await page.reload();
    assert.equal(await id(),'abcdefghijk');
    assert.deepEqual(await page.evaluate(()=>['youtu.be/abcdefghijk','https://youtube.com/shorts/abcdefghijk',
      'https://youtube.com/live/abcdefghijk?si=test','https://www.youtube-nocookie.com/embed/abcdefghijk',
      'abcdefghijk'].map(extractYouTubeId)),Array(5).fill('abcdefghijk'));
    console.log('PASS editor, links, Backspace, draft and video preservation');

    for (const width of [1280,390,360,320]) {
      await page.setViewportSize({width,height:720});
      const metrics = await page.evaluate(()=>{
        const play = dom.btnScrollPlay.getBoundingClientRect();
        return [play.right <= innerWidth, play.left>=0, dom.btnScrollPlay.scrollHeight<=dom.btnScrollPlay.clientHeight+1];
      });
      assert.deepEqual(metrics,[true,true,true]);
      for(const [theme,idle,playing] of [
        ['dark','rgb(255, 196, 71)','rgb(237, 98, 38)'],
        ['light','rgb(109, 40, 217)','rgb(173, 64, 0)']
      ]) {
        const colors=await page.evaluate(theme=>{
          setTheme(theme);
          const chordColor=selector=>getComputedStyle(dom.uiTabs.querySelector(selector)).color;
          const result=[chordColor('.syl-chord')];
          startScroll();
          result.push(chordColor('.reading-active .syl-chord'),chordColor('.line:not(.reading-active) .syl-chord'));
          stopScroll();
          markPosition();
          return [...result,chordColor('.syl-chord'),dom.uiTabs.querySelectorAll('.reading-active').length];
        },theme);
        assert.deepEqual(colors,[idle,playing,idle,idle,0]);
      }
    }
    await page.click('#btn-scroll-play');
    await page.waitForFunction(()=>dom.tabPanel.scrollTop >= 10);
    await page.click('#btn-more-ctrls');
    await page.click('#btn-scroll-up');
    assert.equal(await page.innerText('#scroll-speed'),'4/10');
    await page.click('#mobile-settings form button');
    await page.click('#btn-scroll-play');
    const distance = await page.evaluate(()=>dom.tabPanel.scrollTop);
    assert(distance>=8 && distance<55);
    await page.reload();
    assert.equal(await page.textContent('#scroll-speed'),'4/10');
    const results = await page.evaluate(()=>{
      const panel=dom.tabPanel, rows=[];
      const raf=window.requestAnimationFrame,cancel=window.cancelAnimationFrame;
      let frame;
      window.requestAnimationFrame=f=>{frame=f;return 1;};
      window.cancelAnimationFrame=()=>{};
      for (const hz of [60,120,144]) {
        panel.scrollTop=0;
        state.scrollSpeed=1;
        startScroll();
        const top=dom.uiTabs.getBoundingClientRect().top;
        let maxError=0;
        for(let i=0;i<=hz;i++){
          frame(1000*i/hz);
          const distance=top-dom.uiTabs.getBoundingClientRect().top;
          maxError=Math.max(maxError,Math.abs(distance-8*i/hz));
        }
        rows.push({hz,maxError,distance:panel.scrollTop});
        stopScroll();
      }
      panel.scrollTop=0;startScroll();frame(0);
      panel.scrollTop=160;frame(60000);
      const jump=panel.scrollTop;
      panel.scrollTop=panel.scrollHeight;frame(60016);
      window.requestAnimationFrame=raf;window.cancelAnimationFrame=cancel;
      return {rows,jump,stopped:!state.scrolling};
    });
    console.log(results);
    assert(results.stopped && results.jump>=160 && results.jump<=161);
    for (const row of results.rows) assert(row.maxError < .05 && row.distance===8);
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
