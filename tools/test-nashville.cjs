const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try {
  const p=await browser.newPage({serviceWorkers:'block'});
  p.setDefaultTimeout(3500);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>r.request().url().startsWith('http://localhost:8123/?')?r.fulfill({path:'index.html'}):r.abort());
  await require('./workspace-assets.cjs')(p);
  await p.goto('http://localhost:8123/?library=personal');
  await p.evaluate(()=>localStorage.setItem('riff.personal.prefs',JSON.stringify({chartScale:1.45})));
  await p.reload();
  await p.evaluate(()=>{
    state.library=[{id:'1',title:'Study',key:'G',content:'[Verse]\n[G]line [D/F#]line [Em]line [Cmaj7]line\n[Riff]\n[Am7]line [D7]line'}];
    loadSong('1');
  });
  const chords=()=>p.locator('#ui-tabs .syl-chord').allTextContents();
  assert.deepEqual(await p.locator('#ui-tabs .section').allTextContents(),['Verse','Riff']);
  const buttons=p.locator('#ui-tabs button[data-guitar]');
  await buttons.nth(1).click();
  assert.equal(await p.textContent('#scale-title'),'D/F#');
  assert.equal(await p.textContent('#shape-frets'),'2 × 0 2 3 2');
  await p.click('#shape-next');
  assert.notEqual(await p.textContent('#shape-frets'),'2 × 0 2 3 2');
  await p.keyboard.press('Escape');
  assert.equal(await buttons.nth(1).evaluate(el=>el===document.activeElement),true);
  await buttons.nth(3).press('Space');
  assert.equal(await p.textContent('#scale-tones'),'C · E · G · B');
  await p.click('#scale-ref form button');
  const invalidShapes=await p.evaluate(()=>{
    const errors=[];
    for(const quality of chordIntervals.keys()) for(const root of SHARP_NOTES) {
      const symbol=root+quality;
      const chord=chartChord(symbol);
      const shapes=chartShapes(chord);
      if(!shapes.length) errors.push(symbol);
      for(const shape of shapes){
        const pitches=shape.flatMap((n,i)=>n===null?[]:[[40,45,50,55,59,64][i]+n]);
        const actual=new Set(pitches.map(n=>n%12));
        if(Math.min(...pitches)%12!==chord.bass || actual.size!==chord.tones.length ||
          !chord.tones.every(n=>actual.has(n))) errors.push(symbol);
      }
    }
    return errors;
  });
  assert.deepEqual(invalidShapes,[]);
  for(const theme of ['dark','light']){
    await p.evaluate(t=>setTheme(t),theme);
    const weights=await p.evaluate(()=>['.syl-chord','.syl-lyric'].map(selector=>
      getComputedStyle(document.querySelector('#ui-tabs '+selector)).fontWeight));
    assert.deepEqual(weights,['700','400']);
  }
  await p.selectOption('#notation','numbers');
  const expected=['1','5/7','6m','4maj⁷','2m⁷','5⁷'];
  assert.deepEqual(await chords(),expected);
  await p.click('#btn-trans-up');
  assert.deepEqual(await chords(),expected);
  await buttons.nth(1).click();
  assert.equal(await p.textContent('#scale-title'),'Eb/G');
  assert.equal(await p.isVisible('#scale-degrees'),false);
  await p.keyboard.press('Escape');
  await p.click('#pill-key');
  assert.equal(await p.isVisible('#scale-degrees'),true);
  assert.equal(await p.textContent('#scale-title'),'Ab major');
  assert.deepEqual(await p.locator('#scale-degrees strong').allTextContents(),['Ab','Bbm','Cm','Db','Eb','Fm','G°']);
  await p.locator('#scale-degrees button').last().click();
  assert.equal(await p.textContent('#scale-chord'),'Gdim');
  assert.equal(await p.textContent('#scale-tones'),'G · Bb · Db');
  const frets=await p.textContent('#shape-frets');
  await p.click('#shape-next');
  assert.notEqual(await p.textContent('#shape-frets'),frets);
  await p.keyboard.press('Escape');
  assert.equal(await p.isVisible('#scale-ref'),false);
  const failures=await p.evaluate(()=>{
    const bad=[];
    for(const root of new Set([...SHARP_NOTES,...FLAT_NOTES])) for(const suffix of ['','m']){
      const degrees=scaleDegrees(root+suffix);
      degrees.forEach((d,i)=>{
        const expected=[0,2,4].map(n=>degrees[(i+n)%7].pc).sort().join();
        for(const shape of guitarShapes(d)){
          const notes=shape.flatMap((f,s)=>f===null?[]:[([4,9,2,7,11,4][s]+f)%12]);
          if([...new Set(notes)].sort().join()!==expected) bad.push(d.chord);
        }
      });
    }
    return bad;
  });
  assert.deepEqual(failures,[]);
  await p.selectOption('#notation','roman');
  assert.deepEqual((await chords()).slice(0,3),['I','V/7','vi']);
  await p.selectOption('#notation','both');
  assert.deepEqual(await p.locator('.degree').allTextContents(),expected);
  await p.locator('.degree').first().click();
  assert.equal(await p.textContent('#scale-title'),'Ab');
  await p.keyboard.press('Escape');
  assert.deepEqual(await p.evaluate(()=>['Bb','C','Dm'].map(c=>numberedChord(c,numberKey('Dm')))),['4','5','6m']);
  await p.click('#stage-toggle');
  assert.equal(await p.isVisible('body>header'),false);
  await p.click('#stage-toggle');
  await p.evaluate(()=>{state.library[0].key='F#m'; state.transpose=0; renderTabs()});
  for(const [width,zoom,change] of [[1440,1,'down'],[390,1,'up'],[820,1,null],[320,1.1,null],[1440,.9,null]]){
    await p.setViewportSize({width,height:740});
    await p.waitForFunction(z=>Number(document.documentElement.style.getPropertyValue('--chart-scale'))===z,zoom);
    if(change) await p.evaluate(c=>document.getElementById('btn-zoom-'+c).click(),change);
    await p.click('#pill-key');
    assert.equal(await p.textContent('#scale-title'),'F# natural minor');
    assert.match(await p.textContent('#scale-base'),/1 = A/);
    assert.equal(await p.locator('#scale-ref').evaluate(el=>el.scrollWidth<=el.clientWidth && el.getBoundingClientRect().right<=innerWidth),true);
    await p.click('#scale-ref form button');
  }
  await p.evaluate(()=>{delete state.library[0].key;renderTabs()});
  assert.equal(await p.isDisabled('#pill-key'),true);
  assert.equal(await p.isDisabled('#notation'),true);
  assert.deepEqual(errors,[]);
  console.log('PASS Nashville, transpose, Roman, dual, stage, scale diagrams, responsive zoom and missing key');
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
