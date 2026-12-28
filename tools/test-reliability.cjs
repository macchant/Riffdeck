const {chromium} = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch();
  try {
    const p = await browser.newPage({serviceWorkers:'block'});
    p.setDefaultTimeout(6000);
    const url = 'http://localhost:8123/';
    await p.route('**/*', r => r.request().resourceType() === 'document'
      ? r.fulfill({path:'index.html'}) : r.abort());
    await require('./workspace-assets.cjs')(p);
    const song = {id:'check',title:'Sample',artist:'Demo',key:'Eb',bpm:103,duration:'3:24',
      language:'ja',romanization:'demo',originalLyrics:'test',categories:['Rock'],
      youtube_id:'abcdefghijk',content:'[C]Old'};
    await p.addInitScript(seed => {
      if (localStorage.getItem('riff.personal.v1')) return;
      localStorage.setItem('riff.library',JSON.stringify([{id:'2',title:'Band',content:'[A]Band'}]));
      localStorage.setItem('riff.personal.v1',JSON.stringify({
        songs:[seed,{id:'2',title:'Second',content:'[Reff]\n[Eb]line [Ab]two\n'.repeat(80),key:'C'},
          {id:'3',title:'Other',artist:'One'},{id:'4',title:'Other',artist:'Two'}],
        setlists:[{id:'gig',name:'Gig',songIds:['check','2']}],japanImported:true
      }));
    },song);
    await p.goto(url+'?library=personal');
    await p.evaluate(()=>document.querySelector('#btn-import').click());
    await p.setInputFiles('#import-file',{name:'test.json',mimeType:'application/json',
      buffer:Buffer.from(JSON.stringify([{title:'Sample',artist:'Demo',content:'[G]New'},
        {title:'Sample',bpm:117,content:' '},{title:'Other',content:'Ambiguous'}]))});
    await p.waitForSelector('#import-preview');
    assert.match(await p.innerText('#import-preview'),/Multiple matches/);
    await p.selectOption('#import-dupes','overwrite');
    await p.click('#import-run');
    await p.waitForFunction(()=>state.library.some(s=>s.content==='[G]New'));
    const songs = await p.evaluate(()=>JSON.parse(localStorage.getItem('riff.personal.v1')).songs);
    const {updatedAt,...result} = songs.find(s=>s.id==='check');
    assert.deepEqual(result,{...song,bpm:117,content:'[G]New'});
    assert(!songs.some(s=>s.content==='Ambiguous'));
    await p.evaluate(async()=>{
      state.activeSetlistId='gig';
      renderAll();
      loadSong('2');
      (await import('/js/ui/chart.js')).setTranspose(7);
      document.querySelector('#stage-toggle').click();
    });
    assert.match(await p.innerText('#ui-tabs'),/Reff\s+Bb\s*line\s+Eb/i);
    await p.waitForTimeout(200);
    await p.evaluate(()=>dom.tabPanel.scrollTop=1200);
    await p.reload();
    await p.waitForFunction(()=>Math.abs(dom.tabPanel.scrollTop-1200)<3);
    assert.deepEqual(await p.evaluate(()=>[state.activeSetlistId,state.currentSongId,state.stageLocked,
      state.scrolling,state.metro.playing,state.transpose]),['gig','2',true,false,false,7]);
    await p.goto(url);
    assert.equal(await p.innerText('#ui-title'),'Band');
    assert.equal(await p.evaluate(()=>state.stageLocked),false);
    await p.goto(url+'?library=personal');
    assert.equal(await p.evaluate(()=>state.stageLocked),true);
    await p.evaluate(()=>{
      const key='riff.personal.v1', data=JSON.parse(localStorage.getItem(key));
      data.songs=data.songs.filter(s=>s.id!=='2');
      localStorage.setItem(key, JSON.stringify(data));
    });
    await p.reload();
    assert.equal(await p.evaluate(()=>state.stageLocked),false);
    assert.notEqual(await p.evaluate(()=>state.currentSongId),'2');
    console.log('PASS import patch, ambiguous titles, spelling, resume, isolation and missing song');
  } finally { await browser.close(); }
})();
