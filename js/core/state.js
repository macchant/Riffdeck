import { $, toast } from './dom.js';
import { categoriesOf } from './utils.js';

// Each page owns one immutable library. Switching creates a fresh document,
// so even pending imports, Firebase listeners and BPM timers keep their original scope.
const libraryParams = new URLSearchParams(location.search);
const personal = libraryParams.get('library') === 'personal';
const libraryName = personal ? 'Personal' : 'Band';
const prefsKey = personal ? 'riff.personal.prefs' : 'riff.prefs';
const personalKey = 'riff.personal.v1';
const recentIds = [];

/* ── State ── */
const state = {
  db: null,
  library: [],            // all songs
  setlists: [],           // named ordered subsets
  activeSetlistId: 'all', // 'all' = virtual "All Songs"
  currentSongId: null,
  transpose: 0,           // current transpose offset for active song
  scrollSpeed: 3,         // Per-song speed level, 1 to 10
  scrolling: false,
  stageLocked: false,
  favoritesOnly: false,
  showRecent: false,
  metro: { playing: false, ctx: null, scheduler: null, nextBeat: 0, beat: 0 },
  videoVisible: false,
  prefs: loadPrefs(),     // device-local prefs
};

function loadPrefs() {
  try { return JSON.parse(localStorage.getItem(prefsKey) || '{}'); }
  catch { return {}; }
}
function savePrefs() {
  try { localStorage.setItem(prefsKey, JSON.stringify(state.prefs)); }
  catch { toast('Could not save browser preferences', 'err'); }
}

function currentSong() {
  return state.library.find((s) => s.id === state.currentSongId) || null;
}

// SETLIST RESOLUTION (active songs)
function getActiveSetlist() {
  if (state.activeSetlistId === 'all') {
    return { id: 'all', name: 'All Songs', songIds: state.library.map((s) => s.id) };
  }
  return state.setlists.find((s) => s.id === state.activeSetlistId) || null;
}

function getActiveSongs() {
  const category = $('category').value;
  return setlistSongs().filter(song =>
    (!state.favoritesOnly || favorites.has(song.id)) &&
    (!category || categoriesOf(song.categories).some(c => c.toLowerCase() === category)));
}

function setlistSongs() {
  const sl = getActiveSetlist();
  if (!sl) return [];
  if (sl.id === 'all') {
    // chronological by title for stable order
    return [...state.library].sort((a, b) => (a.title || '').localeCompare(b.title || ''));
  }
  // Setlists keep custom order
  const byId = new Map(state.library.map((s) => [s.id, s]));
  return sl.songIds.map((id) => byId.get(id)).filter(Boolean);
}

const favorites = new Set(Array.isArray(state.prefs.favorites) ? state.prefs.favorites : []);
const phoneLayout = matchMedia('(max-width:620px)');
const desktopLayout = matchMedia('(min-width:1200px)');
const mobilePlayer = matchMedia('(max-width:900px)');

function saveFavorites() {
  state.prefs.favorites = [...favorites];
  savePrefs();
  if (personal) window.dispatchEvent(new Event('riffdeck:personal-change'));
}

export const libraryEvents = new EventTarget();

export { saveFavorites, currentSong, desktopLayout, favorites, getActiveSetlist, getActiveSongs, libraryName, mobilePlayer, personal, personalKey, phoneLayout, recentIds, savePrefs, state };
