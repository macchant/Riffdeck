// Synthetic fixtures only. Use the Realtime Database emulator on loopback.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const {initializeTestEnvironment, assertFails, assertSucceeds} = require('@firebase/rules-unit-testing');
const {setLogLevel} = require('firebase/app');
setLogLevel('silent');

(async () => {
  const env = await initializeTestEnvironment({
    projectId:'demo-riffdeck',
    database:{host:'127.0.0.1',port:9104,rules:fs.readFileSync('database.rules.json','utf8')}
  });
  try {
    await env.clearDatabase();
    const song = {id:'a',title:'Test',content:'[C]Demo'};
    const list = {id:'l',name:'Demo',songIds:['a']};
    await env.withSecurityRulesDisabled(ctx=>ctx.database().ref().set({
      bandRoles:{'lead@test,invalid':'owner'}, setlist:{a:song}, setlists:{l:list}
    }));
    const login = (name,verified=true,provider='google.com') => env.authenticatedContext(name,{
      email:name+'@test.invalid',email_verified:verified,firebase:{sign_in_provider:provider}
    }).database();
    const owner = login('lead'), editor = login('e.d'), guest=env.unauthenticatedContext().database();
    const invite = 'bandRoles/e,d@test,invalid';
    const blocked = async db => {
      for (const path of ['setlist','setlists']) await assertSucceeds(db.ref(path).once('value'));
      for (const path of ['/','bandRoles','bandRoles/lead@test,invalid']) await assertFails(db.ref(path).once('value'));
      await assertFails(db.ref(invite).set('editor'));
      await assertFails(db.ref('setlist/a').set({...song,title:'Denied'}));
      await assertFails(db.ref('setlists/l').remove());
      await assertFails(db.ref('setlist').remove());
      await assertFails(db.ref().update({'setlist/a':null,'setlists/l':null}));
    };
    await blocked(guest);
    await blocked(login('outsider'));
    await blocked(login('lead',false));
    await blocked(login('lead',true,'password'));
    await assertSucceeds(owner.ref(invite).set('editor'));
    assert.equal((await editor.ref(invite).once('value')).val(),'editor');
    await assertFails(editor.ref('bandRoles').once('value'));
    await assertFails(editor.ref('bandRoles/lead@test,invalid').remove());
    await assertFails(owner.ref('bandRoles/lead@test,invalid').remove());
    await assertFails(owner.ref(invite).set('owner'));
    await assertFails(editor.ref('setlist/b').set(song));
    await assertFails(editor.ref('setlists/l').set({...list,songIds:'bad'}));
    await assertSucceeds(owner.ref('setlist/a').set({...song,title:'Changed'}));
    await assertSucceeds(editor.ref('setlist').update({b:{...song,id:'b'},c:{...song,id:'c'}}));
    await assertSucceeds(editor.ref('setlists/l').set({...list,songIds:['b','c']}));
    await assertSucceeds(editor.ref('setlist/c').remove());
    await assertFails(editor.ref().remove());
    await assertSucceeds(owner.ref(invite).remove());
    await blocked(editor);
    assert.equal((await guest.ref('setlist/a/title').once('value')).val(),'Changed');
    assert.deepEqual((await guest.ref('setlists/l/songIds').once('value')).val(),['b','c']);
    console.log('PASS public read, denied anonymous and uninvited writes, verified Google, owner, editor, atomic updates, validation, revocation');
  } finally {await env.cleanup();}
})().catch(e=>{console.error(e);process.exitCode=1;});
