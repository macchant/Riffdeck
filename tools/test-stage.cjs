// Synthetic charts and a simulated screen wake lock. No external requests.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(4000);
    await page.addInitScript(()=>{
      localStorage.setItem('riff.mobileSettingsTip.v1','1');
      window.locks=0;
      Object.defineProperty(navigator,'wakeLock',{value:{async request(){
        window.locks++;
        const lock=new EventTarget();
        lock.release=async()=>{window.locks--;lock.dispatchEvent(new Event('release'))};
        return lock;
      }}});
    });
    await page.route('**/*',r=>r.request().resourceType()==='document'?r.fulfill({path:'index.html'}):r.abort());
    await require('./workspace-assets.cjs')(page);
    await page.goto('http://localhost:8123/?library=personal');
    await page.evaluate(async()=>{
      const content=['Verse 1','Chorus','Verse 2','Bridge'].map((name,i)=>
        '['+name+']\n'+Array.from({length:28},(_,j)=>'[Am]Row '+i+'-'+j+' [G]a long test line with words [Dm]and a final word').join('\n')
      ).join('\n');
      state.library=[{id:'a',title:'The first song with a very long title',artist:'The Touring Musicians',content,key:'Am',bpm:92},{id:'b',title:'Long title for the next song',content,key:'D',bpm:120}];
      state.prefs.transpose={b:1};
      loadSong('a');
      await document.fonts.ready;
    });
    await page.evaluate(()=>{
      const pending=new Set();
      state.metro.ctx={currentTime:0,destination:{},createOscillator(){
        const osc={frequency:{},connect(){},start(){pending.add(osc)},stop(t){if(t===undefined)pending.delete(osc)}};
        return osc;
      },createGain(){return {connect(){},gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}}}}};
      dom.btnMetro.click();
      loadSong('b');
      if(pending.size!==1)throw Error('old click scheduled after song switch');
      dom.btnMetro.click();
      if(pending.size)throw Error('click scheduled after stop');
      state.metro.ctx=null;
      loadSong('a');
    });
    const click=q=>page.click(q);
    const press=k=>page.keyboard.press(k);
    const visibleLine=()=>page.evaluate(()=>{
      const top=dom.tabPanel.getBoundingClientRect().top;
      return [...dom.uiTabs.children].findIndex(n=>n.getBoundingClientRect().bottom>top);
    });
    assert.equal(await page.evaluate(()=>window.locks),0);
    await page.evaluate(()=>dom.tabPanel.scrollTop=2107);
    await page.waitForTimeout(100);
    const before=await visibleLine();
    assert(before>5);
    await click('#btn-more-ctrls');
    await click('#btn-zoom-up');
    await click('#mobile-settings form button');
    assert.equal(await visibleLine(),before);
    await click('#stage-toggle');
    assert.equal(await page.evaluate(()=>window.locks),1);
    assert.equal(await page.getAttribute('#stage-lock','aria-pressed'),'true');
    assert.match(await page.innerText('#next-meta'),/(Eb|D#) · 120 BPM/);
    for(const [width,height] of [[320,568],[390,844],[844,390],[768,1024],[1024,768],[1440,900],[390,844]]) {
      await page.setViewportSize({width,height});
      await page.waitForTimeout(120);
      const metrics=await page.evaluate(()=>{
        const dock=document.querySelector('.dock');
        const rect=q=>document.querySelector(q).getBoundingClientRect();
        const hits=['#stage-lock','#stage-toggle','#section-jump','#btn-scroll-play','#prev-track','#next-track',
          ...(innerWidth<=900?['#quick-slower','#quick-faster']:['#btn-scroll-down','#btn-scroll-up'])];
        const title=rect('#ui-title'), artist=rect('#ui-artist');
        const singleLine=[dom.uiTitle,dom.uiArtist].every(el =>
          el.clientWidth>0 && el.clientHeight<=parseFloat(getComputedStyle(el).lineHeight)+1);
        const header=singleLine && title.right<=artist.left && artist.right<=rect('#pill-key').left &&
          getComputedStyle(dom.uiTitle).color!==getComputedStyle(dom.uiArtist).color;
        return {header,overflow:dock.scrollWidth-dock.clientWidth,blocked:hits.filter(q=>{
          const r=rect(q);
          return !r.width || !document.querySelector(q).contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        })};
      });
      assert.deepEqual(metrics,{header:true,overflow:0,blocked:[]},width+' '+JSON.stringify(metrics));
      assert(Math.abs(await visibleLine()-before)<=1,'anchor lost at '+width+': '+await visibleLine()+' vs '+before);
      assert(!await page.isVisible('#btn-video'));
    }
    await click('#btn-scroll-play');
    await page.evaluate(()=>dom.uiTabs.querySelector('[data-guitar]').click());
    for(const key of ['e','v','s','=','['])await press(key);
    assert.deepEqual(await page.evaluate(()=>[state.scrolling,state.transpose,currentSong().bpm,!!document.querySelector('dialog[open],.modal-overlay.active')]),[true,0,92,false]);
    await click('#quick-faster');
    assert.equal(await page.innerText('#quick-value'),'4/10');
    await page.selectOption('#section-jump','2');
    await page.waitForTimeout(100);
    assert.equal(await page.inputValue('#section-jump'),'2');
    await press('PageDown');
    assert.equal(await page.inputValue('#section-jump'),'3');
    await press('ArrowRight');
    assert.equal(await page.innerText('#ui-title'),'Long title for the next song');
    assert.equal(await page.isVisible('#ui-artist'),false);
    assert.equal(await page.evaluate(()=>state.stageLocked),true);
    await press('l');
    assert.equal(await page.getAttribute('#stage-lock','aria-pressed'),'false');
    await press('Escape');
    assert.equal(await page.evaluate(()=>window.locks),0);
    await click('#btn-scroll-play');
    await click('#quick-faster');
    await click('#btn-scroll-play');
    assert.equal(await page.evaluate(()=>window.locks),0);
    assert.deepEqual(errors,[]);
    console.log('PASS stage lock, wake lifecycle, section and song pedals, zoom, rotation, quick speed and next song');
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
