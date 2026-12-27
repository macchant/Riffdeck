import { acceptSongs, initRecovery, publicSongs } from './band-drafts.js';
import { connectBand, requireEditor } from './band.js';
import { $, setStatus, toast } from '../core/dom.js';
import { libraryEvents, saveFavorites, favorites, personal, personalKey, state } from '../core/state.js';
import { categoriesOf, uid } from '../core/utils.js';
import { findExistingSong, normalizeSong } from './format.js';

// Cached Band data remains readable while remote access is checked.
async function initFirebase() {
  if (personal) return;
  try {
    await connectBand(data => {
      acceptSongs(Object.values(data || {}).map(s => ({...s, id:String(s.id)})));
    }, data => {
      state.setlists = Object.values(data || {}).map(sl => ({...sl,songIds:(sl.songIds || []).map(String)}));
      if (state._pendingSetlistId && state.setlists.some(sl => sl.id === state._pendingSetlistId)) {
        state.activeSetlistId = state._pendingSetlistId;
        state._pendingSetlistId = null;
      }
      notifyLibraryChange();
    }, persistLocal);
  } catch {
    if ($('band-review').hidden) setStatus(false, 'OFFLINE');
    window.addEventListener('online', () => {
      if (!document.querySelector('.modal-overlay.active, dialog[open], .performing') && !state.scrolling) location.reload();
      else toast('Reload when ready to sync saved Band edits.');
    }, {once:true});
    $('band-message').textContent = 'Band access unavailable. Reload when online to sign in.';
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
    acceptSongs(Array.isArray(lib) ? lib : []);
    const sls = JSON.parse(localStorage.getItem('riff.setlists') || '[]');
    state.setlists = Array.isArray(sls) ? sls : [];
  } catch {
    state.library = [];
    state.setlists = [];
  }
  initRecovery();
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
    localStorage.setItem('riff.library', JSON.stringify(publicSongs));
    localStorage.setItem('riff.setlists', JSON.stringify(state.setlists));
  } catch {
    toast('Band cache unavailable. Offline playback may be out of date.', 'warn');
    return false;
  }
  return true;
}

function saveSong(song, silent) {
  if (!requireEditor()) return false;
  song.id = String(song.id);
  if (!personal) return state.db.write({['setlist/'+song.id]: song}, silent ? '' : 'Saved');
  const idx = state.library.findIndex((s) => s.id === song.id);
  if (idx > -1) state.library[idx] = song; else state.library.push(song);
  if (!persistLocal()) return false;
  notifyLibraryChange();
  if (!silent) toast('Saved locally', 'ok');
}

function deleteSong(id) {
  if (!requireEditor()) return false;
  if (!personal) {
    const changes = {['setlist/'+id]:null};
    for (const list of state.setlists) {
      if (list.songIds.includes(id)) changes['setlists/'+list.id] = {
        ...list, songIds:list.songIds.filter(sid=>sid!==id), updatedAt:Date.now()
      };
    }
    return state.db.write(changes,'Track deleted').then(ok=>{
      if (ok && favorites.delete(id)) saveFavorites();
      return ok;
    });
  }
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
  notifyLibraryChange();
  toast('Track deleted');
}

function saveSetlist(sl, silent) {
  if (!requireEditor()) return false;
  sl.updatedAt = Date.now();
  if (!personal) return state.db.write({['setlists/'+sl.id]:sl}, silent ? '' : 'Setlist saved');
  const idx = state.setlists.findIndex((s) => s.id === sl.id);
  if (idx > -1) state.setlists[idx] = sl; else state.setlists.push(sl);
  if (!persistLocal()) return false;
  notifyLibraryChange();
  if (!silent) toast('Setlist saved', 'ok');
}

function deleteSetlist(id) {
  if (!requireEditor()) return false;
  if (!personal) return state.db.write({['setlists/'+id]:null}, 'Setlist deleted');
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
