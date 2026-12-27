// Real Database SDK + loopback emulator. Only the Google login is simulated.
const {chromium}=require('playwright');
const {initializeTestEnvironment}=require('@firebase/rules-unit-testing');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const dir=path.dirname(require.resolve('firebase/package.json'));
const sdk='https://www.gstatic.com/firebasejs/11.10.0/';
const base='http://127.0.0.1:9104/';
(async()=>{
  const env=await initializeTestEnvironment({projectId:'demo-riffdeck',database:{
    host:'127.0.0.1',port:9104,rules:fs.readFileSync('database.rules.json','utf8')
  }});
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  const errors=[];
  try {
    await env.withSecurityRulesDisabled(ctx=>ctx.database().ref().set({
      bandRoles:{'lead@test,invalid':'owner'},
      setlist:{s:{id:'s',title:'Test',key:'C',content:'[C]Fixture'}}
    }));
    async function device(name,width) {
      const p=await browser.newPage({serviceWorkers:'block',viewport:{width,height:810}});
      p.setDefaultTimeout(6500);
      p.on('pageerror',e=>errors.push(e.message));
      p.on('dialog',d=>d.accept());
      const token={sub:name,email:name+'@test.invalid',email_verified:true,firebase:{sign_in_provider:'google.com'}};
      const loginMock=[
        'const auth={currentUser:null};export const initializeAuth=app=>{if(app.name!=="band")throw Error("app name");return auth};',
        'let cb;export const onAuthStateChanged=(_,f)=>{cb=f;f(null)};',
        'export class GoogleAuthProvider {}',
        'export const signInWithPopup=()=>cb(auth.currentUser={uid:'+JSON.stringify(name)+',email:'+JSON.stringify(token.email)+',emailVerified:true});',
        'export const signOut=()=>cb(auth.currentUser=null);'
      ].join('\n');
      const dbProxy=[
        'import {goOffline,goOnline} from "'+sdk+'db.js";',
        'export * from "'+sdk+'db.js";',
        'import {getDatabase as get,connectDatabaseEmulator,forceWebSockets} from "'+sdk+'db.js";forceWebSockets();',
        'export function getDatabase(app){const db=get(app,"https://demo-riffdeck.firebaseio.com");',
        'connectDatabaseEmulator(db,"127.0.0.1",9104,'+(name==='guest'?'{}':JSON.stringify({mockUserToken:token}))+');window.disconnect=()=>goOffline(db);window.reconnect=()=>goOnline(db);return db;}'
      ].join('\n');
      await p.route('**/*',r=>{
        const url=r.request().url();
        if (url===base+'?library=band') return r.fulfill({path:'index.html'});
        const send=body=>r.fulfill({contentType:'application/javascript',headers:{'Access-Control-Allow-Origin':'*'},body});
        if (url===sdk+'firebase-app.js') return send(fs.readFileSync(path.join(dir,'firebase-app.js'),'utf8'));
        if (url===sdk+'firebase-auth.js') return send(loginMock);
        if (url===sdk+'firebase-database.js') return send(dbProxy);
        if (url===sdk+'db.js') return send(fs.readFileSync(path.join(dir,'firebase-database.js'),'utf8'));
        return r.abort();
      });
      await require('./workspace-assets.cjs')(p);
      await p.context().grantPermissions(['local-network-access'],{origin:base});
      await p.addInitScript(()=>localStorage.setItem('riff.personal.v1','private-sentinel'));
      await p.goto(base+'?library=band');
      await p.waitForFunction(()=>document.querySelector('#sync-text').textContent==='LIVE SYNC');
      assert.equal(await p.innerText('#ui-title'),'Test');
      assert(!await p.isVisible('#btn-add-song'));
      assert(!await p.isVisible('#btn-edit'));
      await p.keyboard.press('e');
      assert(!await p.isVisible('.modal-overlay.active #editor-save'));
      assert.equal(await p.evaluate(()=>saveSong({id:'s',title:'Bad',content:'bad'})),false);
      if (width<900) await p.click('#menu-toggle');
      if (name!=='guest') {
        await p.click('#band-status');
        await p.click('#band-login');
      }
      return p;
    }
    const guest=await device('guest',390);
    const lead=await device('lead',1300);
    const other=await device('e.d',390);
    await lead.waitForSelector('#band-manage');
    assert(!await other.isVisible('#band-manage'));
    assert(!await other.isVisible('#btn-add-song'));
    // Save without a connection, reopen without the SDK, edit again and reconcile.
    await lead.click('#band-close');
    const edit = async text=>{
      await lead.click('#btn-edit');
      await lead.fill('#edit-content',text);
      await lead.click('#editor-save');
      await lead.waitForFunction(()=>!document.querySelector('#editor-modal').classList.contains('active'));
    };
    const offline = async()=>{
      await lead.evaluate(()=>window.disconnect());
      await lead.waitForFunction(()=>!state.bandWritable);
    };
    const changed = content=>env.withSecurityRulesDisabled(ctx=>ctx.database().ref('setlist/s/content').set(content));
    const chart = text=>lead.waitForFunction(t=>document.querySelector('#ui-tabs').innerText.includes(t),text);
    await offline();
    await edit('Offline draft');
    await lead.route(sdk+'**',r=>r.abort());
    await lead.reload();
    await chart('Offline draft');
    assert.equal(await lead.evaluate(()=>JSON.parse(localStorage.getItem('riff.library'))[0].content),'[C]Fixture');
    await edit('Second edit');
    await lead.unroute(sdk+'**');
    await lead.reload();
    await lead.click('#band-status');
    await lead.click('#band-login');
    await lead.waitForFunction(()=>state.bandWritable && document.querySelector('#band-review').hidden);
    await guest.waitForFunction(()=>state.library[0].content==='Second edit');
    await lead.click('#band-close');
    await offline();
    await edit('Mine');
    await changed('Other device');
    await lead.evaluate(()=>window.reconnect());
    await lead.click('#band-review');
    await lead.waitForSelector('#band-pending pre');
    assert.match(await lead.innerText('#band-pending'),/Other device/);
    await lead.getByText('Use Band',{exact:true}).click();
    await chart('Other device');
    await lead.click('#band-close');
    await lead.click('#btn-edit');
    await lead.fill('#edit-content','My fix');
    await changed('New edit');
    await guest.waitForFunction(()=>state.library[0].content==='New edit');
    await lead.click('#editor-save');
    await lead.click('#band-review');
    await lead.getByText('Use mine',{exact:true}).click();
    await guest.waitForFunction(()=>state.library[0].content==='My fix');
    await lead.waitForFunction(()=>document.querySelector('#band-review').hidden);
    console.log('PASS offline save, SDK failure, reload, repeat edit, reconnect and both conflict choices');
    await lead.click('#band-close');
    await offline();
    await edit('Recovered after deletion');
    await env.withSecurityRulesDisabled(ctx=>ctx.database().ref('setlist/s').remove());
    await lead.evaluate(()=>window.reconnect());
    await lead.click('#band-review');
    await lead.getByText('Restore to Band',{exact:true}).click();
    await guest.waitForFunction(()=>state.library[0]?.content==='Recovered after deletion');
    await lead.waitForFunction(()=>document.querySelector('#band-review').hidden);
    assert(await lead.isVisible('#band-archive'));
    await lead.fill('#band-email','E.D@test.invalid');
    await lead.click('#band-invite button');
    await other.waitForFunction(()=>state.bandWritable);
    await other.click('#band-close');
    await other.click('#btn-add-song');
    await other.fill('#edit-title','New chart');
    await other.fill('#edit-content','[C]New');
    await other.click('#editor-save');
    await guest.waitForFunction(()=>state.library.length===2);
    await other.waitForFunction(()=>!document.querySelector('#editor-modal').classList.contains('active'));
    await other.evaluate(()=>window.disconnect());
    await other.waitForFunction(()=>!state.bandWritable);
    await other.evaluate(()=>document.querySelector('#btn-edit').click());
    await other.fill('#edit-content','Revoked offline');
    await other.click('#editor-save');
    await lead.click('#band-editors button');
    await other.evaluate(()=>window.reconnect());
    await other.waitForFunction(()=>!document.body.classList.contains('band-draftable'));
    assert(await other.evaluate(()=>!document.querySelector('#band-review').hidden));
    assert(!await guest.evaluate(()=>state.library.some(s=>s.content==='Revoked offline')));
    console.log('PASS remote deletion, explicit restore, offline revocation preserves draft');
    await other.waitForFunction(()=>!state.bandWritable);
    assert.equal(await other.evaluate(()=>deleteSong('s')),false);
    assert.equal(await guest.evaluate(()=>state.library.length),2);
    await lead.click('#band-login');
    assert(!await lead.isVisible('#band-manage'));
    assert(!await lead.isVisible('#btn-add-song'));
    for (const p of [lead,other,guest]) {
      assert.equal(await p.evaluate(()=>localStorage.getItem('riff.personal.v1')),'private-sentinel');
    }
    assert.deepEqual(errors,[]);
    console.log('PASS Band guest, owner, grant, mobile edit, live revocation, sign-out and Personal isolation');
  } finally {await browser.close();await env.cleanup();}
})().catch(e=>{console.error(e);process.exitCode=1;});
