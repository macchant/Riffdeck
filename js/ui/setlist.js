import { requireEditor } from '../data/band.js';
import { $, dom, hideModal, showModal, toast } from '../core/dom.js';
import { state } from '../core/state.js';
import { escHtml, uid } from '../core/utils.js';
import { notifyLibraryChange, deleteSetlist, saveSetlist } from '../data/library.js';
import { closeSidebar } from './navigation.js';

// SETLIST EDITOR MODAL
function openSetlistEditor(id) {
  if (!requireEditor()) return;
  const editing = !!id && id !== 'all';
  const sl = editing ? state.setlists.find((s) => s.id === id) : null;
  dom.setlistTitle.textContent = editing ? 'Edit setlist' : 'New setlist';
  dom.setlistDelete.hidden = !editing;
  dom.setlistId.value   = sl ? sl.id : '';
  dom.setlistName.value = sl ? sl.name : '';

  // Render song picker
  const selected = new Set(sl ? (sl.songIds || []) : []);
  dom.setlistPicker.innerHTML = '';
  if (state.library.length === 0) {
    dom.setlistPicker.innerHTML = '<div class="empty-list"><strong>No songs yet</strong>Add some songs first, then build a setlist from them.</div>';
  } else {
    [...state.library].sort((a, b) => (a.title || '').localeCompare(b.title || '')).forEach((s) => {
      const row = document.createElement('label');
      row.className = 'song-picker-row';
      row.innerHTML = `
        <input type="checkbox" data-id="${escHtml(s.id)}" ${selected.has(s.id) ? 'checked' : ''}/>
        <div class="info">
          <div class="t">${escHtml(s.title || 'Untitled')}</div>
          <div class="a">${escHtml(s.artist || '')}</div>
        </div>
      `;
      const cb = row.querySelector('input');
      cb.addEventListener('change', () => {
        if (cb.checked) selected.add(cb.dataset.id);
        else selected.delete(cb.dataset.id);
        dom.setlistPickerHint.textContent = `${selected.size} selected`;
      });
      dom.setlistPicker.appendChild(row);
    });
  }
  dom.setlistPickerHint.textContent = `${selected.size} selected`;
  dom._selectedSongs = selected;

  showModal(dom.setlistModal);
  setTimeout(() => {
    if (dom.setlistModal.classList.contains('active')) dom.setlistName.focus();
  }, 250);
}

function closeSetlistEditor() { hideModal(dom.setlistModal); }
$('btn-new-setlist').onclick = () => { closeSidebar(); openSetlistEditor(null); };
dom.btnEditSetlist.onclick = () => { closeSidebar(); openSetlistEditor(state.activeSetlistId); };
dom.setlistClose.addEventListener('click', closeSetlistEditor);
dom.setlistCancel.addEventListener('click', closeSetlistEditor);
dom.setlistModal.addEventListener('click', (e) => { if (e.target === dom.setlistModal) closeSetlistEditor(); });

dom.setlistSave.addEventListener('click', async () => {
  const name = dom.setlistName.value.trim();
  if (!name) { toast('Setlist needs a name', 'err'); dom.setlistName.focus(); return; }
  const id = dom.setlistId.value || uid('sl');
  const existing = state.setlists.find((s) => s.id === id);
  // Preserve order for already-included songs; append newly-added in selection order
  const currentOrder = existing ? [...(existing.songIds || [])] : [];
  const selected = dom._selectedSongs || new Set();
  const newOrder = currentOrder.filter((sid) => selected.has(sid));
  selected.forEach((sid) => { if (!newOrder.includes(sid)) newOrder.push(sid); });

  const sl = { id, name, songIds: newOrder, updatedAt: Date.now() };
  if (await saveSetlist(sl) === false) return;
  state.activeSetlistId = id;
  closeSetlistEditor();
  notifyLibraryChange();
});

dom.setlistDelete.addEventListener('click', async () => {
  const id = dom.setlistId.value;
  if (!id || id === 'all') return;
  if (!confirm('Delete this setlist? Songs in your library are not affected.')) return;
  if (await deleteSetlist(id) === false) return;
  closeSetlistEditor();
});

export { closeSetlistEditor, openSetlistEditor };
