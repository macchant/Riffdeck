// Run from the repo root with Playwright. No Firebase or YouTube network access.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
(async () => {
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'});
    const errors=[];
    let embeds=0;
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(3000);
    await p.route('**/*',r=>{
      const u = new URL(r.request().url());
      if(u.host==='localhost:8123' && u.pathname==='/') return r.fulfill({path:'index.html'});
      if(u.hostname==='www.youtube.com') {
        embeds++;
        return r.fulfill({body:'<html>Test video</html>',contentType:'text/html'});
      }
      return r.abort();
    });
    await require('./workspace-assets.cjs')(p);
    await p.goto('http://localhost:8123/?library=personal');
    const load=()=>p.evaluate(()=>{
      const song={id:'demo',title:'A Very Long Song Name',artist:'The Touring Musicians',key:'Am',bpm:96,
        youtube_id:'abcdefghijk',content:'[Verse 1]\n'+'[Am]Testing the [G]sample line\n'.repeat(40)};
      state.library=[song,{...song,id:'no-video',youtube_id:''}];
      loadSong('demo');
    });
    const tap=s=>p.locator(s).tap();
    const done=()=>tap('#mobile-settings form button');
    await load();
    await p.waitForSelector('#player-tip');
    assert.equal(await p.isVisible('#menu-tip'),false);
    await p.evaluate(async()=>{const {toast}=await import('/js/core/dom.js'); toast('Saved offline');});
    assert(await p.evaluate(()=>{
      const rect=s=>document.querySelector(s).getBoundingClientRect();
      return rect('#tab-panel').bottom <= rect('.toast-area').top &&
        rect('.toast-area').bottom <= rect('#player-tip').top &&
        rect('#player-tip').bottom <= rect('#btn-scroll-play').top;
    }));
    await tap('#player-tip-dismiss');
    await p.reload();
    await load();
    await p.waitForTimeout(750);
    assert.equal(await p.isVisible('#player-tip'),false);
    for (const width of [320,360,390,430,620]) {
      await p.setViewportSize({width,height:760});
      const header=await p.evaluate(()=>{
        const box=s=>document.querySelector(s).getBoundingClientRect();
        const left=box('#menu-toggle'),right=box('#tools-toggle');
        return [box('body>header').height,box('.brand').width>0,box('.brand-mark').width>0,
          left.top===right.top,right.width,right.height,box('#search-toggle').right<=right.left,
          box('#setlist-switcher-btn').right<=box('#search-toggle').left+1];
      });
      assert.deepEqual(header,[56,true,width>364,true,44,44,true,true]);
    }
    await p.setViewportSize({width:390,height:844});
    await tap('#search-toggle');
    assert(await p.isVisible('.sidebar.open'));
    assert.equal(await p.evaluate(()=>document.activeElement.id),'search-input');
    await p.fill('#search-input','long song');
    await tap('.song-row:first-child');
    assert.equal(await p.isVisible('#search-input'),false);
    assert.equal(await p.inputValue('#search-input'),'');
    await tap('#tools-toggle');
    assert.equal(await p.locator('#app-tools button:visible').count(),4);
    assert(await p.isVisible('#tools-chords'));
    assert.equal(await p.isVisible('#btn-share'),false);
    await p.keyboard.press('Escape');
    assert.equal(await p.isVisible('#app-tools'),false);
    await tap('#tools-toggle');
    await tap('#btn-theme');
    assert.equal(await p.isVisible('#app-tools'),false);
    await tap('#btn-more-ctrls');
    await tap('#btn-trans-up');
    assert.equal(await p.textContent('#ui-trans'),'+1');
    await tap('#btn-zoom-down');
    assert.equal(await p.textContent('#sheet-size output'),'90%');
    await tap('#btn-zoom-up');
    await tap('#btn-bpm-up');
    assert.equal(await p.textContent('#sheet-bpm output'),'97');
    await p.selectOption('#notation','both');
    await done();
    assert.equal(await p.isVisible('#ui-tabs .degree'),true);
    await tap('#btn-more-ctrls');
    await p.selectOption('#notation','chords');
    await p.keyboard.press('Escape');
    assert.equal(await p.isVisible('#mobile-settings'),false);
    await tap('#btn-video');
    await p.waitForFunction(()=>document.body.classList.contains('video-focus'));
    await p.waitForTimeout(350);
    assert.equal(embeds,1);
    for(const [width,height] of [[320,568],[360,640],[390,844],[430,932],[568,320],[844,390],[700,950],[768,1024],[900,1024]]){
      await p.setViewportSize({width,height});
      await p.waitForTimeout(120);
      const data=await p.evaluate(()=>{
        const rect=s=>document.querySelector(s).getBoundingClientRect();
        const chart=rect('#tab-panel'), player=rect('#ui-video'), dock=rect('.dock');
        return {width:innerWidth,height:Math.round(chart.height),side:chart.left>=player.right-1,
          lines:[...document.querySelectorAll('.line')].filter(el=>el.getBoundingClientRect().bottom<=chart.bottom).length,
          fits:document.documentElement.scrollWidth<=innerWidth && chart.bottom<=dock.top+1 &&
            rect('#ui-title').right<=rect('#ui-artist').left && rect('#ui-artist').right<=rect('#pill-key').left &&
            rect('#btn-video').right<=rect('.transport').left && rect('.transport').right<=rect('#btn-more-ctrls').left &&
            player.height>=200 && rect('#btn-more-ctrls').right<=innerWidth};
      });
      assert(data.fits && data.lines>=2,JSON.stringify(data));
      assert.equal(data.side,width>=700||width>height);
      await tap('#btn-more-ctrls');
      assert(await p.locator('#mobile-settings').evaluate(el=>el.scrollWidth<=el.clientWidth));
      await done();
    }
    await tap('#video-size');
    assert.equal(await p.isVisible('#tab-panel'),false);
    await tap('#video-size');
    assert.equal(await p.isVisible('#tab-panel'),true);
    await tap('#btn-more-ctrls');
    await p.setViewportSize({width:1280,height:820});
    await p.waitForSelector('.controls #btn-trans-up',{state:'visible'});
    assert.equal(await p.isVisible('#mobile-settings'),false);
    assert.equal(await p.isVisible('body>header'),true);
    assert.equal(embeds,1);
    await p.setViewportSize({width:390,height:844});
    await p.waitForSelector('#video-size');
    await tap('#btn-video');
    assert.equal(await p.isVisible('body>header'),true);
    assert.equal(await p.isVisible('#video-panel'),false);
    await tap('#stage-toggle');
    assert.equal(await p.isVisible('#btn-video'),false);
    await tap('#stage-lock');
    await tap('#btn-video');
    assert.equal(await p.isVisible('#video-panel'),true);
    await p.evaluate(()=>loadSong('no-video'));
    assert.equal(await p.isVisible('#video-panel'),false);
    await tap('#btn-video');
    assert.equal(await p.isVisible('body>header'),true);
    await tap('#btn-more-ctrls');
    await tap('#btn-edit');
    assert.equal(await p.isVisible('#editor-modal.active'),true);
    assert.equal(await p.isVisible('#mobile-settings'),false);
    assert.deepEqual(errors,[]);
    console.log('PASS mobile layout, settings, tip persistence, video focus, rotation, desktop and missing video');
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
