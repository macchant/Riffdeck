import { beginBandEdit, canDraft, saveBandEdit } from '../data/band-drafts.js';
import { requireEditor } from '../data/band.js';
import { $, dom, hideModal, showModal, toast } from '../core/dom.js';
import { getActiveSongs, libraryName, state } from '../core/state.js';
import { categoriesOf, uid } from '../core/utils.js';
import { extractYouTubeId, lyricFields } from '../data/format.js';
import { deleteSong, saveSetlist, saveSong } from '../data/library.js';
import { stopScroll } from '../player/scroll.js';
import { loadSong } from '../player/song.js';
import { lyricLanguage, lyricText, nativeLyrics } from './chart.js';
import { paintStar, updateCategories } from './library.js';
import { closeSidebar } from './navigation.js';
import { settings } from './settings.js';

function updateReadingEditor() {
  const original = nativeLyrics.test(lyricText(dom.editContent.value));
  $('reading-label').textContent = original ? 'Romanization override' : 'Original lyrics';
  $('edit-reading').placeholder = original ? 'Kimi to |aruita michi' : '君と|歩いた道';
}
dom.editContent.addEventListener('input', updateReadingEditor);
// SONG EDITOR MODAL
let editContext;
function openSongEditor(id) {
  if (!(id && canDraft()) && !requireEditor()) return;
  if (state.scrolling) stopScroll();
  const editing = !!id;
  const song = editing ? state.library.find((s) => s.id === id) : null;
  editContext = beginBandEdit(song);
  dom.editorTitle.textContent = (editing ? 'Edit song' : 'New song') + ' · ' + libraryName;
  $('edit-categories').value = song ? categoriesOf(song.categories).join(', ') : ($('category').value ? $('category').selectedOptions[0].text : '');
  dom.editorDelete.hidden = !editing;

  dom.editId.value       = song ? song.id : '';
  dom.editTitle.value    = song ? (song.title || '') : '';
  dom.editArtist.value   = song ? (song.artist || '') : '';
  dom.editKey.value      = song ? (song.key || '') : '';
  dom.editBpm.value      = song ? (song.bpm || '') : '';
  dom.editDuration.value = song ? (song.duration || '') : '';
  dom.editYt.value       = song ? (song.youtube_id || '') : '';
  dom.editContent.value  = song ? (song.content || '') : '';

  $('edit-language').value = song?.language || '';
  $('edit-reading').value = (nativeLyrics.test(lyricText(dom.editContent.value)) ? song?.romanization : song?.originalLyrics) || '';
  $('reading-editor').open = !!(song && lyricLanguage(song));
  updateReadingEditor();
  showModal(dom.editorModal);
  dom.editTitle.focus({ preventScroll: true });
  editorBaseline = editorFields();
  window.addEventListener('beforeunload', protectSongDraft);
}
let editorBaseline = '';
function editorFields() {
  return JSON.stringify(Array.from(dom.editorModal.querySelectorAll('input, textarea, select'), field => field.value));
}
function protectSongDraft(event) {
  if (editorFields() === editorBaseline) return;
  event.preventDefault();
  event.returnValue = true;
}
function closeSongEditor(committed = false) {
  if (committed !== true && editorFields() !== editorBaseline && !confirm('Discard unsaved song changes?')) return;
  window.removeEventListener('beforeunload', protectSongDraft);
  hideModal(dom.editorModal);
}
dom.editYt.addEventListener('input', () => dom.editYt.setCustomValidity(''));

dom.btnAddSong.addEventListener('click', () => { openSongEditor(null); closeSidebar(); });
dom.emptyAdd.addEventListener('click', () => openSongEditor(null));
dom.btnEdit.addEventListener('click', () => {
  settings.close();
  if (!state.currentSongId) { toast('Select a song to edit'); return; }
  openSongEditor(state.currentSongId);
});
dom.editorClose.addEventListener('click', closeSongEditor);
dom.editorCancel.addEventListener('click', closeSongEditor);
dom.editorModal.addEventListener('click', (e) => { if (e.target === dom.editorModal) closeSongEditor(); });

dom.editorSave.addEventListener('click', async () => {
  const title = dom.editTitle.value.trim();
  if (!title) { toast('Song title is required', 'err'); dom.editTitle.focus(); return; }
  const video = extractYouTubeId(dom.editYt.value);
  if (dom.editYt.value.trim() && !video) {
    dom.editYt.setCustomValidity('Paste a valid YouTube video link or 11-character ID.');
    dom.editYt.reportValidity();
    return;
  }
  const id = dom.editId.value || uid('s');
  const song = {
    id,
    title,
    categories: categoriesOf($('edit-categories').value),
    artist:     dom.editArtist.value.trim(),
    key:        dom.editKey.value.trim(),
    bpm:        parseInt(dom.editBpm.value, 10) || 0,
    duration:   dom.editDuration.value.trim(),
    youtube_id: video,
    content:    dom.editContent.value,
    ...lyricFields({ language: $('edit-language').value,
      [nativeLyrics.test(lyricText(dom.editContent.value)) ? 'romanization' : 'originalLyrics']: $('edit-reading').value }),
    updatedAt:  Date.now(),
  };
  if (dom.editorSave.disabled) return;
  dom.editorSave.disabled = true;
  try {
    if (editContext ? !saveBandEdit(song,editContext) : await saveSong(song) === false) return;
  }
  finally { dom.editorSave.disabled = false; }
  closeSongEditor(true);
  // Auto-add to current setlist if not "all"
  if (!editContext && state.activeSetlistId !== 'all') {
    const sl = state.setlists.find((s) => s.id === state.activeSetlistId);
    if (sl && !(sl.songIds || []).includes(id)) {
      await saveSetlist({...sl, songIds:[...(sl.songIds || []), id]}, true);
    }
  }
  if (!getActiveSongs().some(s => s.id === id)) {
    $('category').value = '';
    state.favoritesOnly = false;
    paintStar($('favorites'), false);
  }
  updateCategories();
  loadSong(id);
});

dom.editorDelete.addEventListener('click', async () => {
  const id = dom.editId.value;
  if (!id) return;
  if (!confirm('Delete this track from your library?')) return;
  if (await deleteSong(id) === false) return;
  closeSongEditor(true);
});

export { closeSongEditor, openSongEditor };
