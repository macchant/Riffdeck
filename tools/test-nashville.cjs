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
  await p.goto('http://localhost:8123/?library=personal');
  await p.evaluate(()=>{
    state.library=[{id:'1',title:'Study',key:'G',content:'[Verse]\n[G]line [D/F#]line [Em]line [Cmaj7]line\n[Chorus]\n[Am7]line [D7]line'}];
    loadSong('1');
  });
  const chords=()=>p.locator('#ui-tabs .syl-chord').allTextContents();
  await p.selectOption('#notation','numbers');
  const expected=['1','5/7','6m','4maj⁷','2m⁷','5⁷'];
  assert.deepEqual(await chords(),expected);
  await p.click('#btn-trans-up');
  assert.deepEqual(await chords(),expected);
  await p.selectOption('#notation','roman');
  assert.deepEqual((await chords()).slice(0,3),['I','V/7','vi']);
  await p.selectOption('#notation','both');
  assert.deepEqual(await p.locator('.degree').allTextContents(),expected);
  assert.deepEqual(await p.evaluate(()=>['Bb','C','Dm'].map(c=>numberedChord(c,numberKey('Dm')))),['4','5','6m']);
  await p.click('#stage-toggle');
  assert.equal(await p.isVisible('body>header'),false);
  await p.click('#stage-toggle');
  await p.evaluate(()=>{delete state.library[0].key;renderTabs()});
  assert.equal(await p.isDisabled('#notation'),true);
  assert.deepEqual(errors,[]);
  console.log('PASS Nashville, transpose, Roman, dual, stage and missing key');
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
