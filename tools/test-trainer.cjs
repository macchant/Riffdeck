// Synthetic local songs, no Firebase or external network.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch();
 try {
  const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844}});
  const page=await ctx.newPage();
  page.setDefaultTimeout(5000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>r.request().resourceType()==='document'?r.fulfill({path:'index.html'}):r.abort());
  await require('./workspace-assets.cjs')(page);
  const base='http://localhost:8123/?library=';
  const personal='riff.trainer.v1.personal';
  await page.addInitScript(()=>{
    const song={id:'sample',title:'Demo',key:'C',content:'[C] [G] [Am] [D] [Em]'};
    localStorage.setItem('riff.personal.v1',JSON.stringify({songs:[song],setlists:[],japanImported:true}));
    localStorage.setItem('riff.library',JSON.stringify([{...song,content:'[F] [Bb]'}]));
    localStorage.setItem('riff.prefs',JSON.stringify({transpose:{sample:2}}));
  });
  await page.clock.install();
  const click=q=>page.locator(q).first().click();
  const open=async(scope,played=false)=>{
    await page.goto(base+scope);
    await page.waitForFunction(()=>!document.body.inert);
    await page.evaluate(()=>document.getElementById('btn-chord-library').click());
    if(played)await click('[data-mode=played]');
    await click('#train');
    await page.waitForSelector('#trainer .answers');
  };
  await open('personal');
  const ear=personal+'.ear';
  await click('[data-tab=ear]');
  for(let i=0;i<5;i++){
    assert.equal(await page.locator('#trainer .neck').count(),0);
    assert.equal(await page.locator('.ear-options button:disabled').count(),2);
    await click('.ear-play');
    await page.waitForSelector('.ear-options button:enabled');
    await page.keyboard.press('r');
    await page.keyboard.press('1');
    await page.waitForSelector('#trainer .neck');
    await page.keyboard.press('1');
    const shape=await page.getAttribute('#trainer .neck','aria-label');
    assert.match(await page.innerText('#trainer .feedback'),/major third/);
    await page.keyboard.press('2');
    assert.match(await page.innerText('#trainer .feedback'),/minor third/);
    assert.notEqual(await page.getAttribute('#trainer .neck','aria-label'),shape);
    await click('#trainer .primary');
  }
  assert.match(await page.innerText('#trainer h2'),/5 correct/);
  const savedEar=await page.evaluate(key=>localStorage.getItem(key),ear);
  assert.equal(JSON.parse(savedEar).total,5);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),personal),null);
  await click('[data-tab=quiz]');
  const initial=await page.evaluate(()=>localStorage.getItem('riff.personal.v1'));
  for(let i=0;i<5;i++){
    assert.equal(await page.locator('#trainer .answers button').count(),4);
    const correct=await page.evaluate(async()=>{
      const {trainingPool}=await import('/js/ui/trainer.js');
      const {buildChordIndex}=await import('/js/music/chord-index.js');
      const board=document.querySelector('#chord-library').firstElementChild.shadowRoot.querySelector('#trainer .neck');
      return trainingPool(buildChordIndex(state.library)).find(c=>board.getAttribute('aria-label').includes(c.shape.map(f=>f??'×').join(' '))).symbol;
    });
    const answers=await page.locator('.answers button').allTextContents();
    const j=answers.findIndex(a=>a.slice(1)===correct);
    assert(j>=0);
    await page.keyboard.press(String(i===0?(j+1)%4+1:j+1));
    await page.keyboard.press('2');
    assert.equal((await page.textContent('.answers .correct')).slice(1).trim(),correct);
    await click('#trainer .primary');
  }
  assert.match(await page.innerText('#trainer h2'),/4 \/ 5/);
  await click('#trainer .primary');
  assert.match(await page.innerText('#trainer .eyebrow'),/1 \/ 1/);
  await click('[data-tab=switch]');
  await page.locator('#trainer select').last().selectOption('0');
  assert.equal(await page.locator('#trainer .primary').count(),0);
  await page.locator('#trainer select').last().selectOption('1');
  await click('#trainer .primary');
  await page.clock.fastForward(30500);
  await page.fill('#trainer input','14');
  await click('#trainer .primary');
  assert.match(await page.innerText('#trainer .feedback'),/14/);
  assert.equal(await page.evaluate(()=>localStorage.getItem('riff.personal.v1')),initial);
  const saved=await page.evaluate(k=>localStorage.getItem(k),personal);
  assert.equal(JSON.parse(saved).total,5);
  await open('band',true);
  assert.deepEqual((await page.locator('.answers button').allTextContents()).map(s=>s.slice(1)).sort(),['C','G']);
  await click('.answers button');
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),personal),saved);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('riff.trainer.v1.band')).total),1);
  await click('[data-tab=ear]');
  await click('.ear-play');
  await click('.ear-options button:enabled');
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),ear),savedEar);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('riff.trainer.v1.band.ear')).total),1);
  await page.keyboard.press('Escape');
  await page.waitForSelector('#trainer[open]',{state:'hidden'});
  assert(await page.isVisible('#chord-library'));
  await open('personal');
  assert.match(await page.innerText('#trainer .record'),/4 of 5/);
  await click('[data-tab=switch]');
  assert.match(await page.innerText('#trainer .feedback'),/14/);
  assert.deepEqual(errors,[]);
  console.log('PASS quiz, retry, timing, pair record, original/played, storage isolation and reload');
 } finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
