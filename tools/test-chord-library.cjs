// Synthetic songs in two tabs on the same origin. No external service is contacted.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');

(async()=>{
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    const ctx = await browser.newContext({serviceWorkers:'block'});
    const personal = await ctx.newPage(), band = await ctx.newPage();
    const errors = [], requests = [];
    const url = 'http://localhost:8123/';
    for (const page of [personal,band]) {
      page.setDefaultTimeout(4500);
      page.on('pageerror',e=>errors.push(e.message));
      page.on('request',req=>requests.push(req.url()));
      await page.route('**/*',route=>route.request().resourceType()==='document'
        ? route.fulfill({path:'index.html'}) : route.abort());
      await require('./workspace-assets.cjs')(page);
      await page.route(url+'personal-sync.js',r=>r.fulfill({path:'personal-sync.js'}));
    }
    await personal.addInitScript(()=>{
      const song = {id:'same',title:'Local test',artist:'Solo',key:'G',
        content:'[Intro]\n[Cmaj7]Example [CM7]again\n[Verse 1]\n[D/F#]Test\n[Chorus]\n[CΔ7]Test [C13]Test'};
      const second = {id:'p2',title:'Other <img src=x>',key:'C',content:'[Verse]\n[Cmaj7]Test [G7]Test'};
      localStorage.setItem('riff.personal.v1',JSON.stringify({songs:[song,second],setlists:[],japanImported:true}));
      localStorage.setItem('riff.personal.prefs',JSON.stringify({transpose:{same:2}}));
      localStorage.setItem('riff.library',JSON.stringify([{...song,artist:'Group',title:'Band test',content:'[Chorus]\n[Bb]Test [Cmaj7]Test'}]));
      localStorage.setItem('riff.prefs',JSON.stringify({transpose:{same:-2}}));
    });
    await personal.goto(url+'?library=personal');
    await band.goto(url+'?library=band');
    await band.waitForFunction(()=>!document.body.inert);
    assert(!requests.some(r=>r.includes('chord-index.js') || r.includes('chord-library.js')));
    const snapshot = page=>page.evaluate(()=>({
      records:['riff.personal.v1','riff.library','riff.setlists','riff.prefs','riff.personal.prefs'].map(k=>localStorage.getItem(k)),
      song:state.currentSongId,offset:state.transpose,setlist:state.activeSetlistId,
      scroll:dom.tabPanel.scrollTop
    }));
    const before = await snapshot(personal);
    const root = p=>p.locator('#chord-library');
    const lib=root(personal),group=root(band);
    await personal.click('#btn-chord-library');
    await band.click('#btn-chord-library');
    await Promise.all([lib.locator('.neck').waitFor(),group.locator('.neck').waitFor()]);
    await group.locator('#query').fill('Cmaj7');
    await group.locator('#query').press('Enter');
    assert.equal(await group.locator('#scope').innerText(),'Band');
    assert.deepEqual(await group.locator('.track strong').allTextContents(),['Band test']);
    assert.equal(await lib.locator('#scope').innerText(),'Personal');
    assert.equal(await lib.locator('#used').innerText(),'2 songs with Cmaj7');
    assert.deepEqual(await lib.locator('.track strong').allTextContents(),['Local test','Other <img src=x>']);
    assert.equal(await lib.locator('img').count(),0);
    await group.locator('[data-mode=played]').click();
    assert.deepEqual(await group.locator('#chords b').allTextContents(),['Ab','Bbmaj7']);
    assert.equal(await group.locator('#used').innerText(),'0 songs with Cmaj7');
    assert.equal(await group.locator('.song').count(),0);
    assert.equal(await lib.locator('#used').innerText(),'2 songs with Cmaj7');
    await group.locator('#exit').click();

    const press = key=>personal.keyboard.press(key);
    await lib.locator('#next').click();
    assert.equal(await lib.locator('#pos').innerText(),'2 / 2');
    await lib.locator('#hear').click();
    assert.equal(await lib.locator('#hear').innerText(),'Stop sound');
    await lib.locator('.song').first().click();
    assert.equal(await lib.locator('#hear').innerText(),'Hear chord');
    assert.equal(await lib.locator('#which').innerText(),'Intro · 1 of 3');
    await lib.locator('#another').click();
    await lib.locator('#another').click();
    assert.equal(await lib.locator('#which').innerText(),'Chorus · 3 of 3');
    await press('Escape');
    assert.equal(await lib.locator('#pos').innerText(),'2 / 2');
    for (const key of ['k','n','-','ArrowRight','PageDown']) await press(key);
    assert.deepEqual(await snapshot(personal),before);
    await lib.locator('[data-mode=played]').click();
    assert.equal(await lib.locator('#used').innerText(),'1 song with Cmaj7');
    await lib.locator('#query').fill('E/G#');
    await press('Enter');
    assert.equal(await lib.locator('#symbol').innerText(),'E/G#');
    await lib.locator('#query').fill('D13');
    await press('Enter');
    assert.equal(await lib.locator('#symbol').innerText(),'D13');
    assert.equal(await lib.locator('.neck').count(),0);
    assert(await lib.locator('#hear').isDisabled());
    await lib.locator('#exit').click();
    assert.deepEqual(await snapshot(personal),before);

    await personal.click('#ui-tabs [data-guitar="Dmaj7"]');
    await personal.click('#explore-chord');
    await lib.locator('.neck').waitFor();
    assert.equal(await lib.locator('#symbol').innerText(),'Dmaj7');
    assert.equal(await lib.locator('[data-mode=played]').getAttribute('aria-pressed'),'true');
    await lib.locator('#exit').click();
    await personal.click('#stage-toggle');
    await personal.evaluate(()=>document.querySelector('#btn-chord-library').click());
    assert(!await lib.isVisible());
    await press('Escape');

    await personal.setViewportSize({width:390,height:844});
    await personal.click('#tools-toggle');
    await personal.click('#tools-chords');
    await lib.locator('#browse').click();
    await lib.locator('#query').fill('no matches');
    assert(await lib.locator('#empty').isVisible());
    await lib.locator('#query').fill('Cmaj7');
    await press('Enter');
    assert(!await lib.locator('#picker').isVisible());
    await lib.locator('#theme').click();
    for (const [width,height] of [[320,568],[390,844],[568,320],[760,800],[761,760],[768,1024],[900,600],[981,760],[1024,768],[1440,900]]) {
      await personal.setViewportSize({width,height});
      await personal.waitForTimeout(90);
      const overflow = await lib.locator('header,main,.hero,.instrument,.song,.top').evaluateAll(els=>
        els.filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.className||el.tagName));
      assert.deepEqual(overflow,[],width+': '+overflow);
    }
    await lib.locator('.song').first().click();
    await personal.evaluate(()=>{state.library=[];renderAll()});
    assert(!await lib.locator('#sheet').isVisible());
    assert.match(await lib.locator('#blank').innerText(),/Personal library is empty/);
    assert.equal(await lib.locator('.song').count(),0);
    await personal.evaluate(()=>{
      state.library=[{id:'same',title:'Updated',key:'A',content:'[Intro]\n[A7]'}];renderAll();
    });
    assert.equal(await lib.locator('#symbol').innerText(),'A7');
    assert.equal(await lib.locator('.track strong').innerText(),'Updated');
    await press('Escape');
    assert(!await lib.isVisible());
    assert.deepEqual(errors,[]);
    console.log('PASS Chord Library: isolation, lazy loading, transposition, matching, search, Stage, refresh and 10 layouts');
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
