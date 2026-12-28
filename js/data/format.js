import { isChartToken } from '../music/chords.js';
import { categoriesOf } from '../core/utils.js';

// BULK IMPORT
// Additive by design: imported songs are merged in with a multi-path
// update, which only writes the ids it knows about. Songs already in
// the library are never removed.
const IMPORT_ALIASES = {
  title:      ['title', 'name', 'song'],
  artist:     ['artist', 'band'],
  key:        ['key', 'originalKey', 'original_key'],
  bpm:        ['bpm', 'tempo'],
  duration:   ['duration', 'length', 'time'],
  youtube_id: ['youtube_id', 'youtubeId', 'ytId', 'yt', 'youtube'],
};
const CHORDPRO_DIRECTIVES = new Set([
  'title', 'subtitle', 'artist', 'composer', 'lyricist', 'album', 'year', 'tempo',
  'time', 'duration', 'key', 'capo', 'copyright', 'license', 'youtube',
]);
const FIREBASE_BAD_KEY = /[.#$\[\]/]/;

function pickField(obj, names) {
  for (const n of names) {
    const v = obj[n];
    if (v !== undefined && v !== null && v !== '') return v;
  }
  return '';
}

function normalizeBpm(v) {
  const n = Math.round(parseFloat(v));
  if (!isFinite(n) || n <= 0 || n > 300) return 0;
  return n;
}

function normalizeDuration(v) {
  if (v === undefined || v === null || v === '') return '';
  const s = String(v).trim();
  if (/^\d{1,3}:\d{1,2}$/.test(s)) return s;
  const n = parseFloat(s);
  if (!isFinite(n) || n <= 0) return '';
  const total = Math.round(n);
  return Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0');
}

function extractYouTubeId(v) {
  const s = String(v == null ? '' : v).trim();
  const valid = /^[A-Za-z0-9_-]{11}$/;
  if (valid.test(s)) return s;
  if (!s) return '';
  try {
    const url = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s);
    const host = url.hostname.replace(/^(www|m|music)\./, '');
    const [, type, pathId] = url.pathname.split('/');
    let id;
    if (host === 'youtu.be') id = type;
    else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      id = ['embed', 'shorts', 'live', 'v'].includes(type) ? pathId : url.searchParams.get('v');
    }
    return id && valid.test(id) ? id : '';
  } catch { return ''; }
}

/* ChordPro → RiffDeck bracket syntax.
   Reads {title: …} / {tempo: …} directives as metadata, converts the
   remaining {Chord} tokens to the [Chord] syntax the chart renderer
   understands, and optionally drops leading "#" comment lines. */
function parseChordPro(text, stripHeaderComments) {
  const meta = {};
  const canonical = name => ({t:'title',st:'subtitle'})[name.toLowerCase()] || name.toLowerCase();
  let body = String(text || '').replace(/\{([a-zA-Z][\w-]*)[ \t]*:[ \t]*([^{}\n]*)\}/g, (full, name, val) => {
    const k = canonical(name);
    if (!CHORDPRO_DIRECTIVES.has(k)) return full;
    meta[k] = val.trim();
    return '';
  });

  const lines = body.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (!t) continue;
    const m = t.match(/^#\s*([a-zA-Z][\w-]*)\s*:\s*(.+)$/);
    if (m && CHORDPRO_DIRECTIVES.has(canonical(m[1]))) {
      meta[canonical(m[1])] = m[2].trim();
      lines[i] = '';
      continue;
    }
    if (stripHeaderComments && t.startsWith('#')) { lines[i] = ''; continue; }
    break;
  }
  body = lines.join('\n');

  body = body.replace(/\{([^{}\n]+)\}/g, (full, token) =>
    isChartToken(token) ? '['+token+']' : full);
  return { meta, content: body.replace(/\n{3,}/g, '\n\n').trim() };
}

function extractContent(raw) {
  const chordV = raw.chords, lyricV = raw.lyrics;
  const hasChords = chordV !== undefined && chordV !== null && String(chordV).trim() !== '';
  const hasLyrics = lyricV !== undefined && lyricV !== null && String(lyricV).trim() !== '';
  if (hasChords && hasLyrics) {
    const c = Array.isArray(chordV) ? chordV.join('\n') : String(chordV);
    const l = Array.isArray(lyricV) ? lyricV.join('\n') : String(lyricV);
    return c + '\n' + l;
  }
  for (const k of ['content', 'chords', 'chart', 'text', 'body', 'lyrics']) {
    const v = raw[k];
    if (v === undefined || v === null) continue;
    if (Array.isArray(v)) { if (v.length) return v.join('\n'); continue; }
    if (String(v).trim() !== '') return String(v);
  }
  return '';
}

function extractSongArray(data) {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== 'object') return null;
  for (const k of ['songs', 'library', 'tracks', 'setlist', 'items']) {
    if (Array.isArray(data[k])) return data[k];
  }
  if (pickField(data, IMPORT_ALIASES.title)) return [data];
  const vals = Object.values(data).filter((v) => v && typeof v === 'object' && !Array.isArray(v));
  if (vals.length && vals.every((v) => pickField(v, IMPORT_ALIASES.title))) return vals;
  return null;
}

function titleFromFilename(name) {
  return name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
}

/* Duplicates are matched on title, and on artist when both sides have one. */
function findExistingSong(cand, lib) {
  const t = cand.title.toLowerCase();
  const ca = (cand.artist || '').toLowerCase();
  for (const s of lib) {
    if ((s.title || '').toLowerCase() !== t) continue;
    const sa = (s.artist || '').toLowerCase();
    if (!ca || !sa || ca === sa) return s;
  }
  return null;
}

function normalizeSong(raw, fallbackTitle) {
  if (!raw || typeof raw !== 'object') return { error: 'Not a song object' };
  const {meta, content} = parseChordPro(extractContent(raw), false);
  const title = String(pickField(raw, IMPORT_ALIASES.title) || meta.title || fallbackTitle || '').trim();
  if (!title) return { error: 'Missing title' };
  const id = raw.id !== undefined && raw.id !== null ? String(raw.id) : '';
  return {
    id: (id && !FIREBASE_BAD_KEY.test(id)) ? id : '',
    title,
    categories: categoriesOf(raw.categories),
    ...lyricFields(raw),
    favorite: raw.favorite === true,
    artist:    String(pickField(raw, IMPORT_ALIASES.artist) || meta.artist || meta.composer || '').trim(),
    key:       String(pickField(raw, IMPORT_ALIASES.key) || meta.key || '').trim(),
    bpm:       normalizeBpm(pickField(raw, IMPORT_ALIASES.bpm) || meta.tempo),
    duration:  normalizeDuration(pickField(raw, IMPORT_ALIASES.duration) || meta.duration),
    youtube_id: extractYouTubeId(pickField(raw, IMPORT_ALIASES.youtube_id) || meta.youtube),
    content:   content,
  };
}

// Bulk import patches normalized values. Clearing fields requires an explicit edit.
export function mergeImportedSong(previous, incoming) {
  if (!previous) return incoming;
  const result = { ...incoming };
  for (const field of ['artist','key','duration','bpm','youtube_id','content','language','romanization','originalLyrics']) {
    if (!String(incoming[field] || '').trim() && previous[field]) result[field] = previous[field];
  }
  if (!result.categories.length) result.categories = categoriesOf(previous.categories);
  return result;
}

function lyricFields(raw) {
  const fields = {};
  if (['ja','ko'].includes(raw.language)) fields.language = raw.language;
  for (const key of ['romanization','originalLyrics']) {
    if (typeof raw[key] === 'string' && raw[key].trim()) fields[key] = raw[key].trim();
  }
  return fields;
}
function downloadJson(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export { downloadJson, extractSongArray, extractYouTubeId, findExistingSong, lyricFields, normalizeSong, parseChordPro, titleFromFilename };
