// Loaded only on the Personal page. No cloud SDK until the user opts in.
(() => {
  'use strict';
  if (!personal) return;
  const cloudEnabled = false; // Enable only after deploying and verifying owner-only rules.
  const dialog = $('backups');
  const list = $('backup-list');
  const historyLimit = 8;
  const maxCloudBytes = 900000;
  const message = text => { $('backup-status').textContent = text; };
  let dbPromise;
  let restoring = false;
  let previousPayload;
  let localQueue = Promise.resolve();

  function snapshot() {
    return JSON.stringify({
      scope: 'personal', format: 1,
      personalSongs: state.library.map(song => ({...song, scope:'personal', favorite:favorites.has(song.id)})),
      setlists: state.setlists, japanImported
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
    const next = readSnapshot(payload);
    const before = snapshot();
    if (!confirm('Replace Personal on this device with ' + next.songs.length + ' songs and ' +
        next.setlists.length + ' setlists? The current version will stay in local history.')) return false;
    await remember(before);
    if (!currentDevice() || before !== snapshot() || (fromCloud && !connected())) throw Error('Library changed');
    restoring = true;
    try {
      const updated = JSON.stringify({songs:next.songs,setlists:next.setlists,japanImported:next.japanImported});
      localStorage.setItem(personalKey,updated);
      lastPersonalSnapshot = updated;
      state.library = next.songs;
      state.setlists = next.setlists;
      japanImported = next.japanImported;
      favorites.clear();
      next.stars.forEach(id=>favorites.add(id));
      saveFavorites();
      stopScroll();
      stopMetronome();
      clearStage();
      state.activeSetlistId = 'all';
      dom.search.value = '';
      favoritesOnly = false;
      paintStar($('favorites'),false);
      $('category').value = '';
      renderAll();
    } finally { restoring = false; }
    window.personalChanged();
    toast('Restored Personal library', 'ok');
    return true;
  }
  async function localRestore(payload) {
    try {
      if (syncing) {
        syncing = false;
        cloudStatus('Sync paused for restore. Check cloud to reconnect.');
      }
      if (await restore(payload)) await showHistory();
    } catch { message('Restore failed. Check the full backup file, browser storage and other open tabs.'); }
  }

  $('backup-open').hidden = false;
  $('backup-open').onclick = () => {
    closeSidebar();
    dialog.showModal();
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

  // Google authentication is session-only. Cloud choices are explicit on each page load.
  // A separate named app avoids inheriting Band's Realtime Database connection.
  let auth, api, db, ref, user, remote, loading = false;
  let syncing = false, uploading = false, generation = 0, timer, unsubscribe;
  let lastSynced = null;
  const connected = () => !!user && auth?.currentUser?.uid === user.uid;
  function cloudStatus(text) {
    $('cloud-state').textContent = (user ? (user.email || 'Google account') + ' · ' : '') + text;
    $('cloud-login').textContent = auth ? 'Sign in with Google' : 'Set up Google sign-in';
    $('cloud-login').hidden = !cloudEnabled || !!user || loading;
    $('cloud-logout').hidden = !user;
    $('cloud-refresh').hidden = !user || uploading;
    $('cloud-upload').hidden = !user || !remote || syncing || uploading;
    $('cloud-download').hidden = !user || !remote?.payload || syncing || uploading;
    $('cloud-upload').textContent = remote && remote.payload === snapshot() ? 'Enable sync' : 'Use this device';
    if (personalReady) $('library-note').textContent = syncing ? text : user ? 'Sync paused · Open backups' : 'Only in this browser · No band sync';
    setStatus(syncing, syncing ? 'PERSONAL SYNC' : 'LOCAL ONLY');
  }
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
      const client = login.initializeAuth(app, {
        persistence: login.inMemoryPersistence,
        popupRedirectResolver: login.browserPopupRedirectResolver
      });
      auth = client;
      login.onAuthStateChanged(auth, account => {
        if (!account && user) disconnect();
      });
      loading = false;
      cloudStatus('Sign in to compare this device with your private cloud copy.');
    } catch (error) { loading = false; failure(error); }
  }
  async function disconnect() {
    ++generation;
    unsubscribe?.();
    unsubscribe = null;
    remote = ref = user = lastSynced = null;
    uploading = false;
    pause('Disconnected. Local library retained.');
    if (auth?.currentUser) await api.signOut(auth);
  }
  function describe(doc) {
    if (!doc.exists()) return {revision:0, payload:null};
    const data = doc.data();
    const {songs,setlists} = readSnapshot(data.payload);
    return {revision:data.revision,payload:data.payload,count:songs.length,lists:setlists.length,
      time:data.updatedAt?.toDate().toLocaleString()};
  }
  function compare() {
    const device = state.library.length + ' songs on this device. ';
    if (!remote.payload) return pause(device + 'No cloud copy yet. Use this device to start sync.');
    const detail = remote.count + ' songs and ' + remote.lists + ' setlists in cloud · ' + remote.time;
    pause(device + detail + (remote.payload === snapshot() ? ' · Copies match.' : ' · Choose which copy to keep.'));
  }
  async function checkCloud() {
    if (!connected() || uploading) return;
    unsubscribe?.();
    const token = ++generation;
    remote = null;
    pause('Checking private cloud…');
    try {
      const doc = await api.getDocFromServer(ref);
      if (token !== generation || !connected()) return;
      remote = describe(doc);
      compare();
    } catch (error) { if (token === generation) failure(error); }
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
    const token = generation;
    const target = ref;
    const payload = snapshot();
    const expected = remote.revision;
    try {
      if (!currentDevice()) return pause('This library changed in another tab. Reload before syncing.');
      if (new Blob([payload]).size > maxCloudBytes) throw {code:'too-large'};
      readSnapshot(payload);
      if (payload !== lastSynced) {
        uploading = true;
        cloudStatus('Saving Personal to cloud…');
        await api.runTransaction(db, async tx => {
          const live = await tx.get(target);
          if (token !== generation || !syncing || !connected() ||
              (live.exists() ? live.data().revision : 0) !== expected) throw {code:'conflict'};
          tx.set(target, {payload, revision:expected+1, updatedAt:api.serverTimestamp()});
        });
        if (token !== generation) return;
        remote = {payload,revision:expected+1};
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
    if (!syncing) return;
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
      user = result.user;
      ref = api.doc(db,'riffdeckPersonal',user.uid);
      await checkCloud();
    } catch (error) { loading = false; failure(error); }
  };
  $('cloud-logout').onclick = disconnect;
  $('cloud-refresh').onclick = checkCloud;
  $('cloud-upload').onclick = async () => {
    if (!remote || !connected()) return;
    if (!confirm('Sync Personal songs, setlists and favorites with ' + user.email +
        '? This device will replace the cloud copy. Later edits will upload while this tab is connected.')) return;
    if (remote.payload && remote.payload !== snapshot()) {
      try { await remember(remote.payload); } catch { historyError(); return; }
    }
    if (!remote || !connected()) return;
    lastSynced = remote.payload;
    syncing = true;
    send();
  };
  $('cloud-download').onclick = async () => {
    if (!remote?.payload || !connected()) return;
    try {
      if (!await restore(remote.payload,true)) return;
      lastSynced = snapshot();
      syncing = true;
      cloudStatus('Cloud restored · Personal sync on');
      listen();
    } catch { message('Could not restore cloud copy. Check storage and other tabs.'); }
  };
  // Song imports and setlist changes can perform multiple saves in one task.
  // Keep the completed edit as one version, without partial intermediate states.
  let pending = false;
  window.personalChanged = () => {
    if (restoring || !personalReady || pending) return;
    pending = true;
    queueMicrotask(() => {
      pending = false;
      if (!currentDevice() || lastPersonalSnapshot !== personalSnapshot()) return;
      remember(snapshot()).catch(historyError);
      schedule();
    });
  };
  window.addEventListener('storage', e => {
    if (e.key === personalKey || e.key === null) {
      pause('Personal has changed in another tab. Reload this page.');
      $('library-note').textContent = 'Updated in another tab · Reload before editing';
    }
  });
  window.addEventListener('online', () => { if (syncing) schedule(); });
  cloudStatus(cloudEnabled ? 'Google sign-in is optional.' : 'Not configured yet. Local backups are available.');
  if (personalReady && lastPersonalSnapshot) window.personalChanged();
})();
