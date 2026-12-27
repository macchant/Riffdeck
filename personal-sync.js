import { firebaseConfig } from './js/core/config.js';
import { $, dom, setStatus, toast } from './js/core/dom.js';
import { favorites, personal, personalKey, recentIds, state } from './js/core/state.js';
import { downloadJson, normalizeSong } from './js/data/format.js';
import { japanImported, lastPersonalSnapshot, markPersonalRestored, personalReady, personalSnapshot } from './js/data/library.js';
import { stopMetronome } from './js/player/metronome.js';
import { stopScroll } from './js/player/scroll.js';
import { clearStage } from './js/player/song.js';
import { paintStar, renderAll, saveFavorites } from './js/ui/library.js';
import { closeSidebar } from './js/ui/navigation.js';

// Loaded only on the Personal page. No cloud SDK until the user opts in.
(() => {
  'use strict';
  if (!personal) return;
  const cloudEnabled = true; // Enable only after deploying and verifying owner-only rules.
  const dialog = $('backups');
  const list = $('backup-list');
  const historyLimit = 8;
  const maxCloudBytes = 900000;
  const message = text => { $('backup-status').textContent = text; };
  let dbPromise;
  let restoring = false;
  let previousPayload;
  let localQueue = Promise.resolve();

  function snapshot(songs = state.library, lists = state.setlists, stars = favorites, imported = japanImported) {
    return JSON.stringify({
      scope: 'personal', format: 1,
      personalSongs: songs.map(song => ({...song, scope:'personal', favorite:stars.has(song.id)})),
      setlists: lists, japanImported: imported
    });
  }

  function readSnapshot(payload) {
    const data = JSON.parse(payload);
    if (data?.scope !== 'personal' || data.format !== 1 ||
        !Array.isArray(data.personalSongs) || !Array.isArray(data.setlists)) throw Error('Invalid personal backup');
    const ids = new Set();
    const stars = [];
    const songs = data.personalSongs.map(raw => {
      const song = normalizeSong(raw, '');
      if (song.error || !song.id || ids.has(song.id) || typeof raw.content !== 'string') throw Error('Invalid song');
      ids.add(song.id);
      if (song.favorite) stars.push(song.id);
      delete song.favorite;
      song.content = raw.content;
      if (Number.isFinite(raw.updatedAt)) song.updatedAt = raw.updatedAt;
      if (!song.categories.length) delete song.categories;
      return song;
    });
    const seen = new Set();
    const setlists = data.setlists.map(sl => {
      if (typeof sl?.id !== 'string' || !sl.id || sl.id === 'all' || seen.has(sl.id) ||
          typeof sl.name !== 'string' || !Array.isArray(sl.songIds) ||
          sl.songIds.some(id => !ids.has(id))) throw Error('Invalid setlist');
      seen.add(sl.id);
      return {id:sl.id, name:sl.name, songIds:sl.songIds, ...(Number.isFinite(sl.updatedAt) ? {updatedAt:sl.updatedAt} : {})};
    });
    return {songs, setlists, stars, japanImported:!!data.japanImported};
  }

  function historyDB() {
    if (!dbPromise) dbPromise = new Promise((resolve,reject) => {
      const req = indexedDB.open('riffdeck-personal-history',1);
      req.onupgradeneeded = () => req.result.createObjectStore('versions',{autoIncrement:true});
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }
  async function historyOp(mode, fn) {
    const db = await historyDB();
    return new Promise((resolve,reject) => {
      const tx = db.transaction('versions', mode);
      const request = fn(tx.objectStore('versions'));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  }
  function remember(payload) {
    localQueue = localQueue.catch(()=>{}).then(async () => {
      if (payload === previousPayload) return;
      const data = JSON.parse(payload);
      await historyOp('readwrite', store => {
        const last = store.openCursor(null,'prev');
        last.onsuccess = () => {
          if (last.result?.value.payload === payload) return;
          store.add({payload, time:Date.now(), count:data.personalSongs.length});
          const keys = store.getAllKeys();
          keys.onsuccess = () => keys.result.slice(0,-historyLimit).forEach(key=>store.delete(key));
        };
        return last;
      });
      previousPayload = payload;
    });
    return localQueue;
  }
  function historyError() {
    message('Local history unavailable. Download a backup before making changes.');
    $('backup-open').textContent = 'Backups · Check storage';
  }
  async function showHistory() {
    try {
      await localQueue;
      const rows = await historyOp('readonly', s=>s.getAll());
      list.replaceChildren();
      rows.reverse().forEach(row => {
        const label = new Date(row.time).toLocaleString() + ' · ' + row.count + ' songs';
        const option = new Option(label);
        option.backup = row.payload;
        list.add(option);
      });
      $('backup-restore').disabled = !rows.length;
      message('Last ' + historyLimit + ' versions kept in this browser.');
    } catch { historyError(); }
  }
  function currentDevice() {
    return personalReady && localStorage.getItem(personalKey) === lastPersonalSnapshot;
  }
  async function restore(payload, fromCloud = false) {
    const token = generation;
    const next = readSnapshot(payload);
    const before = snapshot();
    if (!confirm('Replace Personal on this device with ' + next.songs.length + ' songs and ' +
        next.setlists.length + ' setlists? The current version will stay in local history.')) return false;
    await remember(before);
    if (!currentDevice() || before !== snapshot() || (fromCloud && (!connected() || token !== generation || payload !== remote?.payload))) throw Error('Library changed');
    restoring = true;
    try {
      const updated = JSON.stringify({songs:next.songs,setlists:next.setlists,japanImported:next.japanImported});
      localStorage.setItem(personalKey,updated);
      markPersonalRestored(updated,next.japanImported);
      state.library = next.songs;
      state.setlists = next.setlists;
      favorites.clear();
      next.stars.forEach(id=>favorites.add(id));
      saveFavorites();
      stopScroll();
      stopMetronome();
      clearStage();
      state.activeSetlistId = 'all';
      dom.search.value = '';
      state.showRecent = false;
      $('recent').setAttribute('aria-pressed','false');
      recentIds.length = 0;
      state.favoritesOnly = false;
      paintStar($('favorites'),false);
      $('category').value = '';
      renderAll();
    } finally { restoring = false; }
    personalChanged();
    toast('Restored Personal library', 'ok');
    return true;
  }
  async function localRestore(payload) {
    try {
      if (syncing) {
        rememberSetting(syncOwner,null);
        pause('Sync paused for restore. Check cloud to reconnect.');
      }
      if (await restore(payload)) await showHistory();
    } catch { message('Restore failed. Check the full backup file, browser storage and other open tabs.'); }
  }

  $('backup-open').hidden = false;
  $('backup-open').onclick = () => {
    closeSidebar();
    dialog.showModal();
    dialog.scrollTop = 0;
    showHistory();
  };
  $('backup-close').onclick = () => dialog.close();
  $('backup-download').onclick = () => downloadJson('riffdeck-full-' + new Date().toISOString().slice(0,10) + '.personal.json', JSON.parse(snapshot()));
  $('backup-restore').onclick = () => localRestore(list.selectedOptions[0]?.backup);
  $('backup-upload').onclick = () => $('backup-file').click();
  $('backup-file').onchange = async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 10*1024*1024) return message('File exceeds 10 MB.');
    await localRestore(await file.text());
  };

  // The SDK owns the session. A local opt-in flag avoids loading Google on local-only visits.
  const optedIn = 'riff.personal.auth.v1';
  const syncOwner = 'riff.personal.syncOwner.v1';
  const indicator = $('personal-status');
  const pill = $('sync-pill');
  const stored = key => { try { return localStorage.getItem(key); } catch { return null; } };
  function rememberSetting(key, value) {
    try {
      if (value) localStorage.setItem(key,value);
      else localStorage.removeItem(key);
    } catch { message('Browser storage unavailable. Sign-in may not persist.'); }
  }
  let auth, api, db, ref, user, remote, loading = false;
  let syncing = false, uploading = false, generation = 0, timer, unsubscribe;
  let lastSynced = null, checking = false, offline = !navigator.onLine;
  const connected = () => !!user && auth?.currentUser?.uid === user.uid;
  const nonempty = () => personalReady && state.library.length > 0;
  const countLabel = n => n + (n === 1 ? ' song' : ' songs');
  const emptyWarning = 'Upload blocked. An empty library cannot replace your cloud songs.';
  indicator.hidden = false;
  pill.setAttribute('role','button');
  pill.tabIndex = 0;
  pill.setAttribute('aria-haspopup','dialog');
  pill.setAttribute('aria-controls','backups');
  pill.title = 'Personal backups and sync';
  indicator.onclick = pill.onclick = $('empty-cloud').onclick = $('backup-open').onclick;
  pill.onkeydown = e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      pill.click();
    }
  };
  // Restoring a backup fills optional song fields and can change JSON property order.
  function copiesMatch() {
    if (!remote?.payload) return false;
    const local = snapshot();
    return remote.payload === local || remote.restored === local;
  }
  function cloudStatus(text) {
    const matches = !syncing && copiesMatch();
    const recover = !!remote?.count && !state.library.length;
    const busy = loading || checking || uploading;
    const status = offline ? 'Offline' : loading ? 'Connecting' : checking ? 'Checking cloud' :
      !user ? 'Local only' : recover ? 'Restore available' : uploading ? 'Saving' :
      syncing ? (snapshot() === lastSynced ? 'Synced' : 'Pending') :
      remote && !remote.payload ? 'No backup' : !remote ? 'Sync paused' :
      matches ? 'Sync paused' : 'Review copies';
    const tone = status === 'Synced' ? 'ready' :
      offline || (user && !busy && !syncing && !matches) ? 'attention' : 'neutral';
    indicator.dataset.state = pill.dataset.state = tone;
    $('personal-label').textContent = status;
    $('personal-account').textContent = user?.email || (loading ? 'Google account' : 'Backups & sync');
    $('cloud-state').textContent = (user ? (user.email || 'Google account') + '\n' : '') + text;
    $('cloud-counts').hidden = !remote;
    $('device-count').textContent = countLabel(state.library.length);
    $('remote-count').textContent = remote?.payload ? countLabel(remote.count) : 'No backup';
    $('cloud-login').textContent = auth ? 'Sign in with Google' : 'Set up Google sign-in';
    $('cloud-login').hidden = !cloudEnabled || !!user || loading;
    $('cloud-logout').hidden = !user;
    $('cloud-refresh').hidden = !user || busy;
    $('cloud-upload').hidden = !user || !remote || syncing || busy || offline || !nonempty();
    $('cloud-download').hidden = !user || !remote?.payload || !remote.count || syncing || busy || offline || matches;
    $('cloud-upload').textContent = matches ? 'Enable sync' : remote?.payload ? 'Use this device' : 'Back up to cloud';
    $('empty-cloud').hidden = !personalReady || !!state.library.length;
    $('empty-cloud').textContent = recover ? 'Review cloud backup' : 'Backups & sync';
    $('empty-hint').textContent = state.library.length ? 'Try another setlist or clear your filters.' :
      recover ? countLabel(remote.count) + ' available in your private cloud. This browser is empty.' :
      'Personal songs are stored in this browser. Check your Google backup before adding songs.';
    setStatus(tone === 'ready', status.toUpperCase());
    pill.setAttribute('aria-label','Personal backups and sync: ' + status);
  }
  if (personalReady) $('library-note').textContent = '';
  function pause(text) {
    syncing = false;
    clearTimeout(timer);
    cloudStatus(text);
  }
  function failure(error) {
    const reason = {
      'auth/popup-closed-by-user':'Sign-in canceled.',
      'auth/popup-blocked':'Allow the Google sign-in popup and retry.',
      'auth/unauthorized-domain':'This site is not authorized for Firebase sign-in.',
      'auth/operation-not-allowed':'Google sign-in is not configured.',
      'permission-denied':'Cloud access denied. No changes were sent to Band.',
      'too-large':'Library exceeds the 900 KB sync limit. Download a file instead.',
      'conflict':'Cloud changed on another device. Check cloud before choosing a version.'
    }[error.code] || 'Cloud unavailable. Your local library is still here. Retry when online.';
    remote = null;
    pause(reason);
  }
  async function prepareCloud() {
    if (loading || !cloudEnabled || auth) return;
    loading = true;
    cloudStatus('Preparing Google sign-in…');
    try {
      const base = 'https://www.gstatic.com/firebasejs/11.10.0/firebase-';
      const [core, login, store] = await Promise.all(['app','auth','firestore'].map(name => import(base+name+'.js')));
      const app = core.getApps().find(a=>a.name==='personal') || core.initializeApp(firebaseConfig,'personal');
      api = {...login,...store};
      db = store.getFirestore(app);
      auth = login.initializeAuth(app, {
        persistence: [login.indexedDBLocalPersistence,login.browserLocalPersistence],
        popupRedirectResolver: login.browserPopupRedirectResolver
      });
      login.onAuthStateChanged(auth, account => {
        loading = false;
        if (account) connectAccount(account);
        else {
          if (user) resetConnection();
          rememberSetting(optedIn,null);
          rememberSetting(syncOwner,null);
          cloudStatus('Sign in to compare this browser with your private cloud copy.');
        }
      }, error => { loading = false; failure(error); });
    } catch (error) { loading = false; failure(error); }
  }
  function resetConnection() {
    ++generation;
    unsubscribe?.();
    unsubscribe = null;
    remote = ref = user = lastSynced = null;
    uploading = checking = syncing = false;
    clearTimeout(timer);
  }
  function connectAccount(account) {
    if (account.uid === user?.uid || account.uid !== auth.currentUser?.uid) return;
    resetConnection();
    user = account;
    rememberSetting(optedIn,'1');
    ref = api.doc(db,'riffdeckPersonal',user.uid);
    checkCloud(true);
  }
  async function disconnect() {
    resetConnection();
    rememberSetting(optedIn,null);
    rememberSetting(syncOwner,null);
    cloudStatus('Signing out…');
    try {
      await api.signOut(auth);
      cloudStatus('Signed out. Local songs kept on this browser.');
    } catch {
      if (auth.currentUser) connectAccount(auth.currentUser);
      message('Sign-out failed. Please try again.');
    }
  }
  function describe(doc) {
    if (!doc.exists()) return {revision:0, payload:null};
    const data = doc.data();
    const {songs,setlists,stars,japanImported} = readSnapshot(data.payload);
    return {revision:data.revision,payload:data.payload,count:songs.length,lists:setlists.length,
      restored:snapshot(songs,setlists,new Set(stars),japanImported),
      time:data.updatedAt?.toDate().toLocaleString()};
  }
  function compare() {
    if (!remote.payload) return pause(nonempty() ? 'No cloud copy yet. Back up this browser to start sync.' : 'No cloud copy yet. Add songs before starting sync.');
    const updated = remote.time ? 'Backup: ' + remote.time + '. ' : '';
    if (!nonempty()) return pause(updated + (remote.count ? emptyWarning : 'Both libraries are empty.'));
    pause(updated + (copiesMatch() ? 'Copies match.' : 'Sync paused. Review both copies before replacing either one.'));
  }
  async function checkCloud(resume = false) {
    if (!connected() || uploading) return;
    unsubscribe?.();
    const token = ++generation;
    remote = null;
    checking = true;
    pause('Checking private cloud…');
    try {
      const doc = await api.getDocFromServer(ref);
      if (token !== generation || !connected()) return;
      checking = false;
      remote = describe(doc);
      if (resume === true && stored(syncOwner) === user.uid && nonempty() &&
          currentDevice() && copiesMatch()) {
        lastSynced = snapshot();
        syncing = true;
        cloudStatus('Personal synced · Copies match.');
        listen();
      } else compare();
    } catch (error) {
      if (token === generation) { checking = false; failure(error); }
    }
  }
  function listen() {
    const token = generation;
    unsubscribe?.();
    unsubscribe = api.onSnapshot(ref, doc => {
      if (!syncing || token !== generation || uploading || doc.metadata.hasPendingWrites || doc.metadata.fromCache) return;
      try {
        const latest = describe(doc);
        if (latest.revision > remote.revision || !latest.payload) {
          remote = latest;
          if (snapshot() !== latest.payload) compare();
        }
      } catch (error) { failure(error); }
    }, error => { if (token === generation) failure(error); });
  }
  async function send() {
    if (!connected() || !syncing || uploading || !remote) return;
    if (!nonempty()) return pause(emptyWarning);
    const token = generation;
    const target = ref;
    const payload = snapshot();
    const expected = remote.revision;
    try {
      if (!currentDevice()) return pause('This library changed in another tab. Reload before syncing.');
      if (new Blob([payload]).size > maxCloudBytes) throw {code:'too-large'};
      const count = readSnapshot(payload).songs.length;
      if (!count) return pause(emptyWarning);
      if (payload !== lastSynced) {
        uploading = true;
        cloudStatus('Saving Personal to cloud…');
        await api.runTransaction(db, async tx => {
          const live = await tx.get(target);
          if (token !== generation || !syncing || !connected() || !currentDevice() || !nonempty() ||
              (live.exists() ? live.data().revision : 0) !== expected) throw {code:'conflict'};
          tx.set(target, {payload, revision:expected+1, updatedAt:api.serverTimestamp()});
        });
        if (token !== generation) return;
        remote = {payload,revision:expected+1,count};
        lastSynced = payload;
      }
      uploading = false;
      if (!syncing) return;
      cloudStatus('Personal synced · ' + new Date().toLocaleTimeString());
      listen();
      if (snapshot() !== payload) schedule();
    } catch (error) {
      if (token === generation) { uploading = false; failure(error); }
    }
  }
  function schedule() {
    clearTimeout(timer);
    if (!syncing) {
      if (remote && !checking && !uploading) compare();
      else if (!checking && !loading) cloudStatus(user ? 'Check cloud to compare copies.' : 'Google sign-in is optional.');
      return;
    }
    if (!nonempty()) return pause(emptyWarning);
    if (snapshot() === lastSynced && !uploading) {
      cloudStatus('Personal synced · Copies match.');
      return;
    }
    cloudStatus('Personal · Changes pending');
    timer = setTimeout(send,1000);
  }
  $('cloud-login').onclick = async () => {
    if (!auth) return prepareCloud();
    loading = true;
    cloudStatus('Waiting for Google…');
    try {
      const result = await api.signInWithPopup(auth,new api.GoogleAuthProvider());
      loading = false;
      connectAccount(result.user);
    } catch (error) { loading = false; failure(error); }
  };
  $('cloud-logout').onclick = disconnect;
  $('cloud-refresh').onclick = () => checkCloud(true);
  $('cloud-upload').onclick = async () => {
    if (!remote || !connected() || uploading || syncing || offline) return;
    if (!nonempty()) return pause(emptyWarning);
    const token = generation, choice = remote, local = snapshot();
    const replacing = remote.payload && !copiesMatch();
    if (replacing && !confirm('Replace ' + countLabel(remote.count) + ' in the cloud for ' + user.email +
        ' with ' + countLabel(state.library.length) + ' from this browser? A local backup will be kept.')) return;
    if (replacing) {
      try { await remember(remote.payload); } catch { historyError(); return; }
    }
    if (token !== generation || choice !== remote || !connected() || !nonempty() || snapshot() !== local) return;
    rememberSetting(syncOwner,user.uid);
    lastSynced = copiesMatch() ? local : remote.payload;
    syncing = true;
    send();
  };
  $('cloud-download').onclick = async () => {
    if (!remote?.count || !connected() || syncing || uploading || offline) return;
    try {
      const token = generation;
      if (!await restore(remote.payload,true) || token !== generation || !connected()) return;
      rememberSetting(syncOwner,user.uid);
      lastSynced = snapshot();
      syncing = true;
      cloudStatus('Cloud restored · Personal sync on');
      listen();
    } catch { message('Could not restore cloud copy. Check storage and other tabs.'); }
  };
  // Song imports and setlist changes can perform multiple saves in one task.
  // Keep the completed edit as one version, without partial intermediate states.
  let pending = false;
  function personalChanged() {
    if (restoring || !personalReady || pending) return;
    pending = true;
    queueMicrotask(() => {
      pending = false;
      if (!currentDevice() || lastPersonalSnapshot !== personalSnapshot()) return;
      remember(snapshot()).catch(historyError);
      schedule();
    });
  };
  window.addEventListener('riffdeck:personal-change',personalChanged);
  window.addEventListener('storage', e => {
    if (e.key === optedIn && e.newValue && !auth && !offline) prepareCloud();
    if (e.key === personalKey || e.key === null) {
      pause('Personal has changed in another tab. Reload this page.');
      $('library-note').textContent = 'Updated in another tab · Reload before editing';
    }
  });
  window.addEventListener('offline', () => {
    offline = true;
    pause('Offline. Your cloud copy has not been checked.');
  });
  window.addEventListener('online', () => {
    offline = false;
    if (connected()) checkCloud(true);
    else if (stored(optedIn)) prepareCloud();
    else cloudStatus('Google sign-in is optional.');
  });
  cloudStatus(cloudEnabled ? 'Google sign-in is optional.' : 'Not configured yet. Local backups are available.');
  if (personalReady && stored(optedIn) && !offline) prepareCloud();
  if (personalReady && lastPersonalSnapshot) personalChanged();
})();
