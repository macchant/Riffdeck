// Playwright, firebase@11.10.0 and a LOCAL Firestore emulator. Only the Google popup is stubbed.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.dirname(require.resolve('firebase/package.json'));
const origin='http://127.0.0.1:8188';
const sdk='https://www.gstatic.com/firebasejs/11.10.0/';
const identity='demo-'+Date.now();
const authStub = [
  'const auth={currentUser:null};',
  'export const getAuth=()=>auth,initializeAuth=getAuth, setPersistence=async()=>{}, inMemoryPersistence={},browserPopupRedirectResolver={};',
  'export const onAuthStateChanged=()=>{},GoogleAuthProvider=class{};',
  'export async function signInWithPopup(){auth.currentUser={uid:"'+identity+'",email:"test@example.invalid"};return {user:auth.currentUser}}',
  'export async function signOut(){auth.currentUser=null;}'
].join('\n');
const storeStub = [
  'export * from "'+sdk+'store.js";',
  'import {getFirestore as get,connectFirestoreEmulator} from "'+sdk+'store.js";',
  'export function getFirestore(app){ const db=get(app);',
  'connectFirestoreEmulator(db,"127.0.0.1",8188,{mockUserToken:{sub:"'+identity+'",email_verified:true,firebase:{sign_in_provider:"google.com"}}}); return db;}'
].join('\n');
(async()=>{
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  const issues=[];
  try {
    async function device(seed) {
      const p=await browser.newPage({serviceWorkers:'block'});
      p.setDefaultTimeout(10000);
      p.on('pageerror',e=>issues.push(e.message));
      p.on('dialog',d=>d.accept());
      await p.route('**/*', r=>{
        const url=r.request().url();
        if (url.startsWith(origin+'/google.firestore.') || url.startsWith(origin+'/v1/')) return r.continue();
        if (url.startsWith(origin+'/?')) return r.fulfill({contentType:'text/html',body:fs.readFileSync('index.html','utf8').replace(/const firebaseConfig = \{[\s\S]+?\};/,'const firebaseConfig = {projectId:"demo-riffdeck",apiKey:"demo",appId:"demo"};')});
        const send=body=>r.fulfill({contentType:'application/javascript',headers:{'Access-Control-Allow-Origin':'*'},body});
        if (url===origin+'/personal-sync.js') return send(fs.readFileSync('personal-sync.js','utf8').replace('const cloudEnabled = false','const cloudEnabled = true'));
        if (url===sdk+'firebase-app.js') return send(fs.readFileSync(path.join(root,'firebase-app.js'),'utf8'));
        if (url===sdk+'firebase-auth.js') return send(authStub);
        if (url===sdk+'firebase-firestore.js') return send(storeStub);
        if (url===sdk+'store.js') return send(fs.readFileSync(path.join(root,'firebase-firestore.js'),'utf8'));
        if (/firebase|firestore|identitytoolkit/.test(url)) issues.push('unexpected external request');
        return r.abort();
      });
      await require('./workspace-assets.cjs')(p);
      await p.goto(origin+'/?library=personal');
      await p.click('#library-actions summary');
      await p.waitForSelector('#backup-open');
      if (seed) await p.evaluate(()=>saveSong({id:'demo',title:'First',content:'[D]test'},true));
      await p.click('#backup-open');
      await p.click('#cloud-login');
      await p.getByRole('button',{name:'Sign in with Google',exact:true}).click();
      await p.waitForSelector('#cloud-upload');
      return p;
    }
    const first = await device(true);
    await first.click('#cloud-upload');
    await first.waitForFunction(()=>document.getElementById('cloud-state').textContent.includes('Personal synced'));
    const second=await device(false);
    await second.click('#cloud-download');
    await second.waitForFunction(()=>currentSong()?.title==='First');
    await first.evaluate(()=>saveSong({...currentSong(),title:'Second'},true));
    await second.waitForSelector('#cloud-download');
    assert.equal(await second.evaluate(()=>currentSong().title),'First');
    await second.click('#cloud-download');
    await second.waitForFunction(()=>currentSong()?.title==='Second');
    await second.click('#cloud-logout');
    await second.waitForSelector('#cloud-login');
    assert.equal(await second.evaluate(()=>currentSong().title),'Second');
    assert.deepEqual(issues,[]);
    console.log('PASS explicit opt-in, private write, second device, automatic backup, conflict pause and disconnect');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
