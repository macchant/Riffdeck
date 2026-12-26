// Run from the repo root with Playwright and Chromium installed.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    const page = await browser.newPage({serviceWorkers:'block'});
    page.setDefaultTimeout(5000);
    const errors = [], requests=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.on('dialog',d=>d.accept());
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.host==='localhost:8123' && ['/','/personal-sync.js'].includes(url.pathname)) {
        return route.fulfill({path:url.pathname==='/'?'index.html':'personal-sync.js'});
      }
      if (/firebase|firestore|googleapis.*identity/.test(url.href)) requests.push(url.hostname);
      return route.abort();
    });
    await require('./workspace-assets.cjs')(page);
    await page.goto('http://localhost:8123/?library=personal');
    await page.waitForSelector('#backup-open:not([hidden])',{state:'attached'});
    await page.evaluate(()=>{
      localStorage.setItem('riff.library','[{"id":"band-only","title":"Band song"}]');
      saveSong({title:'Local song',id:'p',content:'[C]test',youtube_id:'abcdefghijk',language:'ja',romanization:'test'},true);
      saveSetlist({id:'l',name:'Local list',songIds:['p']},true);
      favorites.add('p');
      saveFavorites();
    });
    await page.click('#library-actions summary');
    await page.click('#backup-open');
    await page.waitForSelector('#backup-list option',{state:'attached'});
    const download=page.waitForEvent('download');
    await page.click('#backup-download');
    const file=await (await download).path();
    const data=JSON.parse(fs.readFileSync(file,'utf8'));
    assert.equal(data.personalSongs[0].favorite,true);
    assert.equal(data.personalSongs[0].youtube_id,'abcdefghijk');
    assert.equal(data.setlists.length,1);
    assert(!JSON.stringify(data).includes('band-only'));
    await page.click('#backup-close');
    for (let i=0;i<10;i++) await page.evaluate(n=>saveSong({...state.library[0],title:'Edit '+n},true),i);
    await page.click('#library-actions summary');
    await page.click('#backup-open');
    await page.waitForFunction(()=>document.querySelectorAll('#backup-list option').length===8);
    await page.selectOption('#backup-list',{index:1});
    await page.click('#backup-restore');
    await page.waitForFunction(()=>state.library[0].title==='Edit 8');
    await page.setInputFiles('#backup-file',file);
    await page.waitForFunction(()=>state.library[0].title==='Local song');
    await page.reload();
    await page.waitForSelector('#backup-open:not([hidden])',{state:'attached'});
    assert.deepEqual(await page.evaluate(()=>[currentSong().title,currentSong().youtube_id,favorites.has('p'),state.setlists[0].songIds[0],state.db]),['Local song','abcdefghijk',true,'p',null]);
    await page.click('#library-actions summary');
    await page.click('#backup-open');
    // Let history finish updating the shared status before testing file rejection.
    await page.waitForSelector('#backup-list option',{state:'attached'});
    await page.setInputFiles('#backup-file',{name:'band.json',mimeType:'application/json',buffer:Buffer.from('{"songs":[]}')});
    await page.waitForFunction(()=>document.getElementById('backup-status').textContent.includes('failed'));
    assert.equal(await page.evaluate(()=>state.library.length),1);
    assert.deepEqual(requests,[]);
    assert.deepEqual(errors,[]);
    console.log('PASS local history, 8-version rotation, full file restore, favorites, setlist order and isolation');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
