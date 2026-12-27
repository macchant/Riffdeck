import { firebaseConfig } from '../core/config.js';
import { $, setStatus, toast } from '../core/dom.js';
import { libraryEvents, saveFavorites, favorites, personal, personalKey, state } from '../core/state.js';
import { categoriesOf, uid } from '../core/utils.js';
import { findExistingSong, normalizeSong } from './format.js';

// FIREBASE INIT (with localStorage fallback)
async function initFirebase() {
  if (personal) return;
  try {
    // Keep third-party database scripts out of Personal entirely.
    await Promise.all(['app', 'database'].map(module => new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.async = false;
      script.src = 'https://www.gstatic.com/firebasejs/10.7.1/firebase-' + module + '-compat.js';
      script.onload = resolve;
      script.onerror = () => reject(new Error('Firebase SDK unavailable'));
      document.head.append(script);
    })));
    if (!firebaseConfig.apiKey) throw new Error('No API key');
    window.firebase.initializeApp(firebaseConfig);
    state.db = window.firebase.database();

    // Songs
    state.db.ref('setlist').on('value', (snap) => {
      const data = snap.val();
      // Normalize: ensure every song has a string id (legacy data used numeric Date.now())
      state.library = data ? Object.values(data).map((s) => ({ ...s, id: String(s.id) })) : [];
      persistLocal();
      setStatus(true, 'LIVE SYNC');
      notifyLibraryChange();
    }, (err) => {
      console.error('Firebase songs read error:', err);
      setStatus(false, 'SYNC ERROR');
      fallbackLocal();
    });

    // Setlists
    state.db.ref('setlists').on('value', (snap) => {
      const data = snap.val();
      state.setlists = data ? Object.values(data).map((sl) => ({ ...sl, songIds: (sl.songIds || []).map(String) })) : [];
      persistLocal();
      // Apply pending share-link param now that setlists are loaded
      if (state._pendingSetlistId && state.setlists.find((s) => s.id === state._pendingSetlistId)) {
        state.activeSetlistId = state._pendingSetlistId;
        state._pendingSetlistId = null;
      }
      notifyLibraryChange();
    });
  } catch (err) {
    console.error('Firebase init error:', err);
    setStatus(false, 'OFFLINE');
    fallbackLocal();
  }
}
function personalSnapshot() {
  return JSON.stringify({ songs: state.library, setlists: state.setlists, japanImported });
}
let japanImported = false;
let lastPersonalSnapshot = null;
let personalReady = false;

function restorePersonal() {
  setStatus(false, 'LOCAL ONLY');
  try {
    lastPersonalSnapshot = localStorage.getItem(personalKey);
    const stored = JSON.parse(lastPersonalSnapshot || '{"songs":[],"setlists":[]}');
    if (!Array.isArray(stored.songs) || !Array.isArray(stored.setlists)) throw new Error();
    state.library = stored.songs;
    state.setlists = stored.setlists;
    japanImported = !!stored.japanImported;
    personalReady = true;
  } catch {
    $('library-note').textContent = 'Cannot read personal storage. Check browser settings before editing.';
    return;
  }
  if (!japanImported) migrateJapan();
  notifyLibraryChange();
}

function migrateJapan() {
  // GitHub Pages projects under the same origin share storage. Never clear the source.
  try {
    const songs = JSON.parse(localStorage.getItem('riffjp.library') || '[]');
    if (!Array.isArray(songs) || !songs.length) return;
    const lists = JSON.parse(localStorage.getItem('riffjp.setlists') || '[]');
    const merged = [...state.library];
    const ids = new Map();
    const stars = [];
    for (const raw of songs) {
      const song = normalizeSong(raw, '');
      if (song.error) throw new Error();
      if (typeof raw.content === 'string') song.content = raw.content;
      const existing = findExistingSong(song, merged);
      const favorite = song.favorite;
      if (!existing) {
        song.id = uid('jp');
        delete song.favorite;
        song.categories = categoriesOf(['Japanese', ...song.categories]);
        merged.push(song);
      }
      const id = existing ? existing.id : song.id;
      ids.set(String(raw.id), id);
      if (favorite) stars.push(id);
    }
    const importedLists = lists.map(sl => ({
      id: uid('sl'), name: String(sl.name || 'Japan'),
      songIds: (sl.songIds || []).map(id => ids.get(String(id))).filter(Boolean)
    }));
    const count = merged.length - state.library.length;
    state.library = merged;
    state.setlists.push(...importedLists);
    japanImported = true;
    if (!persistLocal()) return;
    if (stars.length) {
      stars.forEach(id => favorites.add(id));
      saveFavorites();
    }
    toast('Japan → Personal · ' + count + ' songs added', 'ok');
  } catch {
    toast('Japan migration incomplete. Check local storage or import a personal backup.', 'err');
  }
}

function fallbackLocal() {
  if (personal) return restorePersonal();
  try {
    const lib = JSON.parse(localStorage.getItem('riff.library') || '[]');
    state.library = Array.isArray(lib) ? lib : [];
    const sls = JSON.parse(localStorage.getItem('riff.setlists') || '[]');
    state.setlists = Array.isArray(sls) ? sls : [];
  } catch {
    state.library = [];
    state.setlists = [];
  }
  notifyLibraryChange();
}

function persistLocal() {
  if (personal) {
    try {
      if (!personalReady || localStorage.getItem(personalKey) !== lastPersonalSnapshot) throw new Error();
      const next = personalSnapshot();
      localStorage.setItem(personalKey, next);
      lastPersonalSnapshot = next;
      window.dispatchEvent(new Event('riffdeck:personal-change'));
    } catch {
      $('library-note').textContent = 'Changes not saved. Check storage or another tab. Export before reloading.';
      toast('Changes not saved. Export your songs before reloading.', 'err');
      return false;
    }
    return true;
  }
  try {
    localStorage.setItem('riff.library', JSON.stringify(state.library));
    localStorage.setItem('riff.setlists', JSON.stringify(state.setlists));
  } catch {}
  return true;
}

function saveSong(song, silent) {
  song.id = String(song.id);
  const idx = state.library.findIndex((s) => s.id === song.id);
  if (idx > -1) state.library[idx] = song; else state.library.push(song);
  if (!persistLocal()) return false;
  if (state.db) {
    return state.db.ref('setlist/' + song.id).set(song)
      .then(() => { if (!silent) toast('Saved', 'ok'); })
      .catch((e) => { console.error(e); toast('Saved locally — offline?', 'warn'); });
  }
  notifyLibraryChange();
  if (!silent) toast('Saved locally', 'ok');
}

function deleteSong(id) {
  // Also remove from any setlists it belongs to
  state.setlists.forEach((sl) => {
    if (Array.isArray(sl.songIds) && sl.songIds.includes(id)) {
      sl.songIds = sl.songIds.filter((x) => x !== id);
      saveSetlist(sl, /*silent*/ true);
    }
  });
  state.library = state.library.filter((s) => s.id !== id);
  if (favorites.delete(id)) saveFavorites();
  if (!persistLocal()) return false;
  if (state.db) {
    return state.db.ref('setlist/' + id).remove()
      .then(() => toast('Track deleted'))
      .catch(() => toast('Deleted locally — offline?', 'warn'));
  }
  notifyLibraryChange();
  toast('Track deleted');
}

function saveSetlist(sl, silent) {
  sl.updatedAt = Date.now();
  const idx = state.setlists.findIndex((s) => s.id === sl.id);
  if (idx > -1) state.setlists[idx] = sl; else state.setlists.push(sl);
  if (!persistLocal()) return false;
  if (state.db) {
    return state.db.ref('setlists/' + sl.id).set(sl)
      .then(() => { if (!silent) toast('Setlist saved', 'ok'); })
      .catch(() => toast('Saved setlist locally — offline?', 'warn'));
  }
  notifyLibraryChange();
  if (!silent) toast('Setlist saved', 'ok');
}

function deleteSetlist(id) {
  if (state.db) {
    state.db.ref('setlists/' + id).remove();
  }
  state.setlists = state.setlists.filter((s) => s.id !== id);
  if (state.activeSetlistId === id) state.activeSetlistId = 'all';
  if (!persistLocal()) return;
  notifyLibraryChange();
  toast('Setlist deleted');
}

function markPersonalRestored(payload, imported) {
  lastPersonalSnapshot = payload;
  japanImported = imported;
}

export function notifyLibraryChange() {
  libraryEvents.dispatchEvent(new Event('library-change'));
}

export { deleteSetlist, deleteSong, fallbackLocal, initFirebase, japanImported, lastPersonalSnapshot, markPersonalRestored, persistLocal, personalReady, personalSnapshot, saveSetlist, saveSong };
