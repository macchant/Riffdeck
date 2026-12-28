import { requireEditor } from '../data/band.js';
import { dom, hideModal, showModal, toast } from '../core/dom.js';
import { favorites, libraryName, personal, state } from '../core/state.js';
import { uid } from '../core/utils.js';
import { downloadJson, extractSongArray, mergeImportedSong, lyricFields, normalizeSong, parseChordPro, titleFromFilename } from '../data/format.js';
import { persistLocal, saveSetlist } from '../data/library.js';
import { refreshChart } from '../player/song.js';
import { renderAll, saveFavorites } from './library.js';
import { closeSidebar } from './navigation.js';

let importBatch = null;

async function readImportFiles(fileList) {
  const files = Array.from(fileList || []);
  const batch = { items: [], newCount: 0, dupCount: 0, errCount: 0 };
  importBatch = batch;
  if (!files.length) { renderImportPreview(); return; }

  const accepted = [];
  const takenIds = new Set(state.library.map((s) => s.id));
  const mintId = () => { let id; do { id = uid('s'); } while (takenIds.has(id)); takenIds.add(id); return id; };
  for (const f of files) {
    const isJson = /\.json$/i.test(f.name);
    let raws = [], fallbackTitle = '';
    try {
      if (isJson) {
        const data = JSON.parse(await f.text());
        if (!personal && (data?.scope === 'personal' || data?.personalSongs)) {
          batch.items.push({ status: 'err', title: f.name, note: 'Personal only. Switch libraries first.' });
          batch.errCount++;
          continue;
        }
        raws = personal && Array.isArray(data?.personalSongs) ? data.personalSongs : extractSongArray(data);
        if (!raws) {
          batch.items.push({ status: 'err', title: f.name, note: 'No songs found in this file' });
          batch.errCount++;
          continue;
        }
      } else {
        const parsed = parseChordPro(await f.text(), true);
        const m = parsed.meta;
        const raw = { content: parsed.content };
        if (m.title) raw.title = m.title;
        if (m.artist || m.composer) raw.artist = m.artist || m.composer;
        if (m.key) raw.key = m.key;
        if (m.tempo) raw.bpm = m.tempo;
        // ChordPro time is a meter (e.g. 4/4). Accept legacy mm:ss too.
        if (m.duration || /^\d+:\d+$/.test(m.time)) raw.duration = m.duration || m.time;
        if (m.youtube) raw.youtube_id = m.youtube;
        raws = [raw];
        fallbackTitle = titleFromFilename(f.name);
      }
    } catch (err) {
      batch.items.push({
        status: 'err',
        title: f.name,
        note: isJson ? 'Invalid JSON' : 'Could not read file',
      });
      batch.errCount++;
      continue;
    }

    for (const raw of raws) {
      if (!personal && raw?.scope === 'personal') {
        batch.items.push({ status: 'err', title: f.name, note: 'Personal only' });
        batch.errCount++;
        continue;
      }
      const song = normalizeSong(raw, fallbackTitle);
      if (personal && raw?.scope === 'personal' && typeof raw.content === 'string') song.content = raw.content;
      if (song.error) {
        batch.items.push({ status: 'err', title: song.title || '(untitled)', note: song.error });
        batch.errCount++;
        continue;
      }
      const candidates = [...state.library, ...accepted].filter(s =>
        s.title?.toLowerCase() === song.title.toLowerCase() &&
        (!song.artist || !s.artist || song.artist.toLowerCase() === s.artist.toLowerCase()));
      const exact = candidates.filter(s => song.artist && s.artist?.toLowerCase() === song.artist.toLowerCase());
      const matches = exact.length ? exact : candidates;
      if (matches.length > 1) {
        batch.items.push({ status:'err', title:song.title, note:'Multiple matches. Check artist or edit directly.' });
        batch.errCount++;
        continue;
      }
      const existing = matches[0];
      const inLibrary = existing && state.library.includes(existing);
      if (existing) {
        song.id = existing.id;
        batch.items.push({
          status: 'dup', title: song.title, artist: song.artist,
          note: inLibrary ? 'Already in your library' : 'Same song twice in this batch',
          overwrite: true, song,
        });
        batch.dupCount++;
      } else {
        // An id carried by the file may already belong to another song — in
        // this library or earlier in this same batch. Reusing it would
        // overwrite that song, so drop it and mint a fresh one instead.
        if (song.id && takenIds.has(song.id)) song.id = '';
        if (!song.id) song.id = mintId();
        takenIds.add(song.id);
        accepted.push(song);
        batch.items.push({ status: 'new', title: song.title, artist: song.artist, song });
        batch.newCount++;
      }
    }
  }
  renderImportPreview();
}

function renderImportPreview() {
  const b = importBatch;
  dom.importSummary.innerHTML = '';
  dom.importList.innerHTML = '';
  if (!b) { dom.importPreview.hidden = true; dom.importRun.disabled = true; dom.importRun.textContent = 'Import'; return; }

  const overwrite = dom.importDupes.value === 'overwrite';
  const stats = [
    { n: b.newCount, l: 'new', cls: 'new' },
    { n: b.dupCount, l: 'duplicate' + (b.dupCount === 1 ? '' : 's'), cls: 'dup' },
    { n: b.errCount, l: 'skipped', cls: 'err' },
  ];
  for (const s of stats) {
    const box = document.createElement('div');
    box.className = 'import-stat ' + s.cls;
    const n = document.createElement('div'); n.className = 'n'; n.textContent = s.n;
    const l = document.createElement('div'); l.className = 'l'; l.textContent = s.l;
    box.append(n, l);
    dom.importSummary.append(box);
  }

  for (const item of b.items) {
    const row = document.createElement('div');
    row.className = 'import-row';
    const t = document.createElement('span'); t.className = 't'; t.textContent = item.title || '(untitled)';
    row.append(t);
    if (item.artist) { const a = document.createElement('span'); a.className = 'a'; a.textContent = item.artist; row.append(a); }
    if (item.note) { const m = document.createElement('span'); m.className = 'msg'; m.textContent = item.note; row.append(m); }
    const tag = document.createElement('span');
    tag.className = 'tag ' + item.status;
    tag.textContent = item.status === 'new' ? 'new'
      : item.status === 'dup' ? (overwrite ? 'will update' : 'duplicate')
      : 'skipped';
    row.append(tag);
    dom.importList.append(row);
  }

  dom.importPreview.hidden = false;
  // A duplicate still counts as writable when the batch is headed for a setlist:
  // the song already exists, the setlist entry is what's new.
  const toSetlist = dom.importTarget.value !== 'library';
  const writable = b.newCount + (overwrite || toSetlist ? b.dupCount : 0);
  dom.importRun.disabled = writable === 0;
  dom.importRun.textContent = writable ? 'Import ' + writable + ' song' + (writable === 1 ? '' : 's') : 'Import';
}

function populateImportTargets() {
  const keep = dom.importTarget.value;
  dom.importTarget.innerHTML = '';
  const add = (v, label) => {
    const o = document.createElement('option');
    o.value = v; o.textContent = label;
    dom.importTarget.append(o);
  };
  add('library', 'Library only — shows under All Songs');
  add('__new__', 'Create a new setlist');
  state.setlists.forEach((sl) => add(sl.id, 'Add to setlist: ' + sl.name));
  dom.importTarget.value = keep && [...dom.importTarget.options].some((o) => o.value === keep) ? keep : 'library';
  dom.importNewSetlistField.hidden = dom.importTarget.value !== '__new__';
}

function openImportModal() {
  if (!requireEditor()) return;
  dom.importTitle.textContent = 'Bulk import · ' + libraryName;
  dom.importExport.textContent = personal ? 'Export personal songs' : 'Export library';
  importBatch = null;
  dom.importFile.value = '';
  dom.importDupes.value = 'skip';
  dom.importNewSetlist.value = '';
  populateImportTargets();
  renderImportPreview();
  showModal(dom.importModal);
}
function closeImportModal() {
  hideModal(dom.importModal);
  importBatch = null;
}

async function commitImport() {
  if (!requireEditor()) return;
  const b = importBatch;
  if (!b) return;
  const overwrite = dom.importDupes.value === 'overwrite';
  const target = dom.importTarget.value;

  let newSetlistName = '';
  if (target === '__new__') {
    newSetlistName = dom.importNewSetlist.value.trim();
    if (!newSetlistName) { toast('Give the new setlist a name', 'err'); dom.importNewSetlist.focus(); return; }
  }

  const picked = b.items.filter((it) =>
    it.status === 'new' || (overwrite && it.status === 'dup' && it.overwrite));
  // Duplicates left behind by the "skip" policy are still real songs in the
  // library — they just don't need their record rewritten.
  const kept = b.items.filter((it) => it.status === 'dup' && !picked.includes(it));
  if (!picked.length && !(target !== 'library' && kept.length)) {
    toast('Nothing to import', 'err');
    return;
  }

  const now = Date.now();
  // Two imported files can land on the same id (the same song in two files, or
  // an overwrite of a library song). One row per id — last nonempty field wins.
  const previous = new Map(state.library.map(song => [song.id, song]));
  const merged = new Map();
  picked.forEach((it) => {
    const id = it.song.id || uid('s');
    const src = mergeImportedSong(merged.get(id) || previous.get(id), it.song);
    const categories = src.categories;
    merged.set(id, {
      id,
      title: src.title,
      ...(categories.length ? { categories } : {}),
      ...lyricFields(src),
      artist: src.artist,
      key: src.key,
      bpm: src.bpm,
      duration: src.duration,
      // A chart-only update must not erase a video added in the editor.
      youtube_id: src.youtube_id,
      content: src.content,
      updatedAt: now,
    });
  });
  const songs = [...merged.values()];

  dom.importRun.disabled = true;
  dom.importRun.textContent = 'Importing…';

  try {
    if (!personal) {
      // Multi-path update: writes only these song ids, leaves every other
      // song in the database untouched.
      const payload = {};
      songs.forEach((s) => { payload['setlist/'+s.id] = s; });
      if (!await state.db.write(payload)) { renderImportPreview(); return; }
    }
  } catch (err) {
    console.error('Bulk import failed:', err);
    toast('Import failed — ' + (err && err.message ? err.message : 'offline?'), 'err');
    dom.importRun.disabled = false;
    renderImportPreview();
    return;
  }

  if (personal) {
    const libraryBeforeImport = state.library;
    const byId = new Map(state.library.map((s) => [s.id, s]));
    songs.forEach((s) => byId.set(s.id, s));
    state.library = [...byId.values()];
    if (!persistLocal()) {
      state.library = libraryBeforeImport;
      renderImportPreview();
      return;
    }
  }
  if (personal && merged.has(state.currentSongId)) refreshChart();
  // Never upload favorite flags into a shared song record.
  if (picked.some(it => it.song.favorite)) {
    picked.forEach(it => { if (it.song.favorite) favorites.add(it.song.id); });
    saveFavorites();
  }
  renderAll();

  if (target !== 'library') {
    let sl;
    if (target === '__new__') {
      sl = { id: uid('sl'), name: newSetlistName, songIds: [] };
    } else {
      sl = state.setlists.find((x) => x.id === target);
    }
    if (sl) {
      const ids = [...songs.map((s) => s.id), ...kept.map((it) => it.song.id)].filter(Boolean);
      sl = {...sl, songIds:[...new Set([...(sl.songIds || []), ...ids])]};
      if (await saveSetlist(sl, true) === false) {
        closeImportModal();
        toast('Songs saved, but the setlist was not saved.', 'err');
        return;
      }
      if (target === '__new__') { state.activeSetlistId = sl.id; renderAll(); }
    }
  }

  const n = songs.length + (target !== 'library' ? kept.length : 0);
  closeImportModal();
  toast(n ? 'Imported ' + n + ' song' + (n === 1 ? '' : 's') : 'Nothing to import', n ? 'ok' : 'err');
}

function exportLibrary() {
  if (!state.library.length) { toast('Library is empty', 'err'); return; }
  const d = new Date().toISOString().slice(0, 10);
  if (personal) {
    downloadJson('riffdeck-personal-' + d + '.json', {
      scope: 'personal', personalSongs: state.library.map(song => ({ ...song, scope: 'personal', favorite: favorites.has(song.id) }))
    });
  } else downloadJson('riffdeck-library-' + d + '.json', { songs: state.library });
  toast('Exported ' + state.library.length + ' songs', 'ok');
}

function downloadTemplate() {
  downloadJson('riffdeck-import-template.json', {
    songs: [
      {
        title: 'Starlight',
        artist: 'Muse',
        key: 'B',
        bpm: 122,
        duration: '3:42',
        youtube_id: 'Pgum6OT_VH8',
        content: '[Verse 1]\n[B]Far away, [C]nowhere to be\n[B]This is the life I missed',
      },
      {
        title: 'Wonderwall',
        artist: 'Oasis',
        key: 'F#m',
        bpm: 129,
        duration: '4:18',
        content: '[Intro]\n[F#m]Today is gonna be the day\n[C]Maybe I\'ll be better off without you',
      },
    ],
  });
}

dom.btnImport.addEventListener('click', () => { openImportModal(); closeSidebar(); });
dom.importClose.addEventListener('click', closeImportModal);
dom.importCancel.addEventListener('click', closeImportModal);
dom.importModal.addEventListener('click', (e) => { if (e.target === dom.importModal) closeImportModal(); });
dom.importBrowse.addEventListener('click', () => dom.importFile.click());
dom.importFile.addEventListener('change', (e) => { readImportFiles(e.target.files); e.target.value = ''; });
dom.importDupes.addEventListener('change', renderImportPreview);
dom.importTarget.addEventListener('change', () => {
  dom.importNewSetlistField.hidden = dom.importTarget.value !== '__new__';
});
dom.importRun.addEventListener('click', commitImport);
dom.importExport.addEventListener('click', exportLibrary);
dom.importTemplate.addEventListener('click', downloadTemplate);

['dragenter', 'dragover'].forEach((ev) => dom.importDrop.addEventListener(ev, (e) => {
  e.preventDefault();
  dom.importDrop.classList.add('drag');
}));
['dragleave', 'dragend'].forEach((ev) => dom.importDrop.addEventListener(ev, () => {
  dom.importDrop.classList.remove('drag');
}));
dom.importDrop.addEventListener('click', (e) => {
  if (e.target.closest('#import-browse')) return;
  dom.importFile.click();
});
dom.importDrop.addEventListener('drop', (e) => {
  e.preventDefault();
  dom.importDrop.classList.remove('drag');
  readImportFiles(e.dataTransfer.files);
});

export { closeImportModal };
