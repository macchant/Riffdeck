// Synthetic data only. Run from the repository root.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    const page = await browser.newPage({serviceWorkers:'block'});
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => route.request().resourceType()==='document'
      ? route.fulfill({path:'index.html'}) : route.abort());
    await require('./workspace-assets.cjs')(page);
    await page.goto('http://localhost:8123/?library=personal');
    await page.evaluate(async () => {
      state.library = ['First','Second','Third'].map((title,i) => ({
        title, id:'demo'+i, artist:'Artist', key:'Am', content:'[Verse]\\n[Am]Test line'
      }));
      renderAll();
      await document.fonts.ready;
    });
    const click = selector => page.click(selector);
    const count = () => page.innerText('#songs-count');
    assert.equal(await page.evaluate(() => [...document.fonts].filter(f=>f.status==='loaded')
      .some(f=>f.family.includes('IBM Plex Mono'))),true);
    await click('#menu-toggle');
    assert.equal(await page.isVisible('#sidebar'),false);
    await page.keyboard.press('/');
    await page.keyboard.type('second');
    assert.equal(await count(),'1 song');
    await page.fill('#search-input','');
    await click('[data-id="demo1"] .song-info');
    await click('#recent');
    assert.equal(await count(),'Recent \u00b7 2 songs');
    assert.equal(await page.locator('.song-title').first().innerText(),'Second');
    await click('#library-actions summary');
    await click('#btn-new-setlist');
    await page.waitForSelector('#setlist-modal.active');
    await page.keyboard.press('Escape');
    await click('#view-options summary');
    await click('#btn-zoom-up');
    assert.match(await page.innerText('#view-size'),/110%/);
    await click('#view-library');
    assert.equal(await page.isVisible('#sidebar'),false);
    await click('#view-library');
    await page.keyboard.press('Escape');
    await page.selectOption('#notation','both');
    for (const width of [1536,1200,1199,901,900,768,390,320,1280]) {
      await page.setViewportSize({width,height:740});
      await page.waitForSelector(width>900?'header #notation':'#sheet-notation #notation',{state:'attached'});
      assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('body>header,.controls,.dock,.sidebar')]
        .filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className)),[],String(width));
    }
    assert.deepEqual(errors,[]);
    console.log('PASS workspace, search, recent songs, setlists, View, typography and responsive navigation');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1});
