// Local Firestore emulator only. Run from the repository root.
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { doc, setDoc, getDoc, getDocs, deleteDoc, collection, serverTimestamp } = require('firebase/firestore');
const fs = require('node:fs');
const assert = require('node:assert/strict');
(async () => {
  const env = await initializeTestEnvironment({projectId:'demo-riffdeck',
    firestore:{host:'127.0.0.1',port:8188,rules:fs.readFileSync('firestore.rules','utf8')}});
  try {
    await env.clearFirestore();
    const client = (id,provider='google.com')=>env.authenticatedContext(id,{
      email_verified:true,firebase:{sign_in_provider:provider}
    }).firestore();
    const owner = client('alice'), other = client('bob');
    const item = db => doc(db,'riffdeckPersonal','alice');
    const record = (revision, personalSongs=[{id:'demo',title:'Example',content:'Test'}]) => ({
      revision, payload:JSON.stringify({scope:'personal',format:1,personalSongs,setlists:[],japanImported:false}),
      updatedAt:serverTimestamp()
    });
    await assertFails(setDoc(item(owner),record(1,[])));
    await assertSucceeds(setDoc(item(owner),record(1)));
    for (const bad of [other,env.unauthenticatedContext().firestore(),client('alice','password')]) {
      await assertFails(getDoc(item(bad)));
      await assertFails(setDoc(item(bad),record(2)));
    }
    await assertFails(getDocs(collection(owner,'riffdeckPersonal')));
    await assertFails(deleteDoc(item(owner)));
    await assertFails(setDoc(item(owner),{...record(2),unexpected:1}));
    await assertFails(setDoc(item(owner),record(4)));
    assert.equal((await getDoc(item(owner))).data().revision,1);
    await assertFails(setDoc(item(owner),record(2,[])));
    assert.equal((await getDoc(item(owner))).data().payload,record(1).payload);
    await assertSucceeds(setDoc(item(owner), record(2)));
    await assertFails(setDoc(item(owner),record(2)));
    await assertSucceeds(setDoc(doc(other,'riffdeckPersonal','bob'),record(1)));
    console.log('PASS Google owner, separate users, denied anonymous, wrong provider, listing, deletion, empty snapshots and stale writes');
  } finally { await env.cleanup(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
