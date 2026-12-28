// Exercise the deployed module paths and the real service worker under a Pages subpath.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const { chromium } = require('playwright');

const types = {
  html:'text/html', js:'text/javascript', css:'text/css', woff2:'font/woff2',
  png:'image/png', svg:'image/svg+xml', webmanifest:'application/manifest+json'
};
let slow = false, shellRequests = 0;
const server = http.createServer((req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  const file = path.slice('/Riffdeck/'.length) || 'index.html';
  if (!path.startsWith('/Riffdeck/') ||
      !/^(?:index\.html|sw\.js|personal-sync\.js|manifest\.webmanifest|(?:js\/(?:[\w-]+\/)?|styles\/|assets\/fonts\/|vendor\/|icons\/)[\w.-]+\.(?:js|css|woff2|png|svg))$/.test(file) ||
      !fs.existsSync(file)) return res.writeHead(404).end();
  if (slow && ['index.html','js/app.js','styles/mobile.css'].includes(file)) {
    shellRequests++;
    return setTimeout(() => res.writeHead(503).end(),3000);
  }
  res.setHeader('Content-Type', types[file.split('.').pop()]);
  res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'");
  if (file === 'js/core/config.js') return res.end('export const firebaseConfig = {};');
  fs.createReadStream(file).pipe(res);
});

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port + '/Riffdeck/';
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(7000);
    await page.addInitScript(() => {
      const song = {id:'demo',title:'Offline test',content:'[Verse]\n[C]Test',key:'C'};
      localStorage.setItem('riff.personal.v1', JSON.stringify({songs:[song],setlists:[],japanImported:true}));
      localStorage.setItem('riff.library', JSON.stringify([{...song,title:'Band test',content:'[Intro]\n[Bb]Test [Bb]line [G]sample'}]));
    });
    // Simulate an older release alongside an unrelated site's cache.
    await page.goto(base+'icons/icon.svg');
    await page.evaluate(async()=>{
      await caches.open('riffdeck-v3.0-ear-13.1');
      await caches.open('unrelated');
    });
    await page.goto(base + '?library=personal');
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    assert.deepEqual((await page.evaluate(()=>caches.keys())).sort(),['riffdeck-v3.0-reliability-14.2','unrelated']);
    slow = true;
    await page.goto(base+'?library=personal&slow=1');
    await page.waitForSelector('.song-row');
    assert.equal(shellRequests,0,'warm start must not wait on the network');
    slow = false;
    await page.context().setOffline(true);
    // This exact URL has never been cached. The app shell must handle navigation.
    await page.goto(base + '?library=personal&offline=1');
    await page.waitForSelector('.song-row');
    assert.equal(await page.innerText('#ui-title'), 'Offline test');
    await page.click('#btn-chord-library');
    await page.waitForSelector('#chord-library[open] .neck');
    assert.equal(await page.innerText('#chord-library #scope'), 'Personal');
    assert.equal(await page.innerText('#chord-library #symbol'), 'C');
    assert.deepEqual(await page.locator('#chord-library .track strong').allTextContents(), ['Offline test']);
    await page.click('#train');
    await page.waitForSelector('#trainer[open]');
    assert.match(await page.innerText('#trainer'),/two distinct/i);
    await page.click('[data-tab=ear]');
    await page.click('.ear-play');
    await page.waitForSelector('.ear-options button:enabled');
    await page.click('.ear-options button');
    await page.waitForSelector('#trainer .neck');
    await page.keyboard.press('Escape');
    await page.click('#chord-library #exit');
    await page.click('#stage-toggle');
    assert.equal(await page.getAttribute('#stage-lock','aria-pressed'), 'true');
    await page.goto(base + '?offline=1');
    await page.waitForSelector('.song-row');
    assert.equal(await page.innerText('#ui-title'), 'Band test');
    await page.click('#btn-chord-library');
    await page.waitForSelector('#chord-library[open] .neck');
    assert.equal(await page.innerText('#chord-library #scope'), 'Band');
    assert.equal(await page.innerText('#chord-library #symbol'), 'Bb');
    assert.equal(await page.innerText('#chord-library .track strong'), 'Band test');
    await page.click('#train');
    await page.waitForSelector('#trainer .answers');
    assert.equal(await page.locator('#trainer .answers button').count(),2);
    await page.keyboard.press('1');
    await page.waitForSelector('#trainer .correct');
    await page.click('#trainer .icon');
    await page.click('#chord-library #exit');
    await page.click('#stage-toggle');
    assert.equal(await page.getAttribute('#stage-lock','aria-pressed'), 'true');
    await page.evaluate(()=>localStorage.setItem('riff.band.lastEditor.v1','demo-user'));
    await page.reload();
    assert.equal(await page.getAttribute('#stage-lock','aria-pressed'), 'true');
    await page.click('#stage-toggle');
    await page.click('#btn-edit');
    await page.fill('#edit-content','Offline correction');
    await page.click('#editor-save');
    await page.waitForSelector('#band-review');
    await page.reload();
    await page.waitForFunction(()=>document.getElementById('ui-tabs').innerText.includes('Offline correction'));
    assert.equal(await page.innerText('#sync-text'),'PENDING SYNC');
    await page.goto(base + '?library=personal&offline=2');
    assert.equal(await page.innerText('#ui-title'),'Offline test');
    assert(!await page.isVisible('#band-review'));
    assert.deepEqual(errors, []);
    console.log('PASS offline Personal and Band, Stage, service worker and Pages subpath');
  } finally {
    await browser.close();
  }
})().catch(e => {console.error(e);process.exitCode=1;}).finally(() => server.close());
