import { canEdit } from '../data/band.js';
import { $, dom } from '../core/dom.js';
import { libraryEvents, saveFavorites, favorites, getActiveSetlist, getActiveSongs, mobilePlayer, personal, recentIds, savePrefs, state } from '../core/state.js';
import { categoryPresets, categoriesOf, escHtml } from '../core/utils.js';
import { saveSetlist } from '../data/library.js';
import { stopMetronome } from '../player/metronome.js';
import { stopScroll } from '../player/scroll.js';
import { clearStage, loadSong } from '../player/song.js';
import { displayedKey } from './chart.js';
import { closeSetlistMenu, closeSidebar, setAppTools } from './navigation.js';
import { openSetlistEditor } from './setlist.js';

// SETLIST MENU (header dropdown)
function renderSetlistMenu() {
  const sl = getActiveSetlist();
  dom.switcherName.textContent = (personal ? 'Local · ' : '') + (sl ? sl.name : 'All Songs');
  dom.switcherCount.textContent = sl ? sl.songIds.length : state.library.length;

  const items = [];
  // "All Songs" virtual
  items.push(menuItemHTML('all', 'All Songs', state.library.length, state.activeSetlistId === 'all'));
  state.setlists.forEach((s) => {
    items.push(menuItemHTML(s.id, s.name, (s.songIds || []).length, state.activeSetlistId === s.id));
  });
  const html = items.join('') +
    '<div class="setlist-menu-divider"></div>' +
    `<button class="setlist-menu-action" data-action="new">
       <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
       New setlist…
     </button>` +
    (state.activeSetlistId !== 'all'
      ? `<button class="setlist-menu-action" data-action="edit">
           <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
           Edit current setlist…
         </button>` : '');
  dom.switcherMenu.innerHTML = html;

  dom.switcherMenu.querySelectorAll('.setlist-menu-item').forEach((el) => {
    el.addEventListener('click', () => {
      state.activeSetlistId = el.dataset.id;
      closeSetlistMenu();
      renderAll();
      // First song in new setlist
      const songs = getActiveSongs();
      if (songs.length) loadSong(songs[0].id);
      else { stopScroll(); stopMetronome(); clearStage(); }
    });
  });
  dom.switcherMenu.querySelectorAll('.setlist-menu-action').forEach((el) => {
    el.addEventListener('click', () => {
      closeSetlistMenu();
      if (el.dataset.action === 'new') openSetlistEditor(null);
      if (el.dataset.action === 'edit') openSetlistEditor(state.activeSetlistId);
    });
  });

  dom.activeSetlistLabel.textContent = sl ? sl.name : 'All Songs';
  dom.btnEditSetlist.style.display = state.activeSetlistId === 'all' ? 'none' : '';
}

function menuItemHTML(id, name, count, active) {
  return `<button class="setlist-menu-item ${active ? 'active' : ''}" data-id="${escHtml(id)}">
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h13"/><path d="M3 12h13"/><path d="M3 18h7"/><path d="m17 14 5 3-5 3z"/></svg>
    <span>${escHtml(name)}</span>
    <span class="count">${count}</span>
    ${active ? '<svg class="check" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>' : ''}
  </button>`;
}

function openSetlistMenu()  { dom.switcherMenu.classList.add('open');  dom.switcherBtn.setAttribute('aria-expanded', 'true'); }
dom.switcherBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  setAppTools(false);
  if (mobilePlayer.matches) closeSidebar();
  dom.switcherMenu.classList.contains('open') ? closeSetlistMenu() : openSetlistMenu();
});
document.addEventListener('click', (e) => {
  if (!dom.switcher.contains(e.target)) closeSetlistMenu();
});

// SIDEBAR (song list)
function paintStar(button, active) {
  button.setAttribute('aria-pressed', String(active));
  button.textContent = active ? '★' : '☆';
}
$('recent').onclick = () => {
  state.showRecent = !state.showRecent;
  $('recent').setAttribute('aria-pressed',String(state.showRecent));
  renderSongList(dom.search.value);
};
function updateCategories() {
  const select = $('category');
  const selected = select.value;
  const labels = categoriesOf([...categoryPresets, ...state.library.flatMap(s => categoriesOf(s.categories))]);
  select.replaceChildren(new Option('All categories', ''), ...labels.map(c => new Option(c, c.toLowerCase())));
  select.value = labels.some(c => c.toLowerCase() === selected) ? selected : '';
}
$('category').addEventListener('change', renderAll);
$('favorites').addEventListener('click', () => {
  state.favoritesOnly = !state.favoritesOnly;
  paintStar($('favorites'), state.favoritesOnly);
  renderAll();
});

libraryEvents.addEventListener('library-change', renderAll);
libraryEvents.addEventListener('song-change', () => renderSongList(dom.search.value));
dom.search.addEventListener('input', () => renderSongList(dom.search.value));

function renderAll() {
  updateCategories();
  renderSetlistMenu();
  renderSongList(dom.search.value);
  // If current song no longer in active setlist, load first available
  const songs = getActiveSongs();
  if (state.currentSongId && !songs.find((s) => s.id === state.currentSongId)) {
    if (songs.length) loadSong(songs[0].id);
    else { stopScroll(); stopMetronome(); clearStage(); }
  } else if (!state.currentSongId && songs.length) {
    loadSong(songs[0].id);
  }
  libraryEvents.dispatchEvent(new Event('library-rendered'));
}

function renderSongList(filter = '') {
  const queue=getActiveSongs();
  const next=queue[(queue.findIndex(s=>s.id===state.currentSongId)+1)%queue.length];
  $('up-next').hidden=!state.currentSongId || !next || next.id===state.currentSongId;
  $('next-title').textContent=next?.title || '';
  const nextKey=next ? displayedKey(next,state.prefs.transpose?.[next.id] || 0) : '';
  $('next-meta').textContent=[nextKey,next?.bpm ? next.bpm+' BPM' : ''].filter(Boolean).join(' · ');
  const songs = state.showRecent ? recentIds.map(id=>queue.find(song=>song.id===id)).filter(Boolean) : queue;
  const q = filter.toLowerCase().trim();
  const visible = q
    ? songs.filter((s) => (s.title || '').toLowerCase().includes(q) || (s.artist || '').toLowerCase().includes(q))
    : songs;

  const filtered = state.favoritesOnly || $('category').value;
  dom.songsCount.textContent = (state.showRecent ? 'Recent · ' : '') + `${visible.length} song${visible.length === 1 ? '' : 's'}`;

  if (!visible.length) {
    const hint = filtered ? 'Try another category or turn off Favorites.'
      : q ? 'Try a different search term.'
      : personal ? 'Add a song or use Bulk import for a personal backup.'
      : canEdit() ? 'Click "New song" to add your first chart.' : 'No public charts in this selection.';
    dom.songList.innerHTML = `<div class="empty-list">
      <strong>${!songs.length && !filtered && !state.showRecent ? 'No songs yet' : 'No matches'}</strong>
      ${hint}
    </div>`;
    return;
  }

  const isCustom = canEdit() && !state.showRecent && state.activeSetlistId !== 'all' && !state.favoritesOnly && !$('category').value;
  dom.songList.innerHTML = '';
  visible.forEach((song, i) => {
    const row = document.createElement('div');
    row.className = 'song-row' + (state.currentSongId === song.id ? ' active' : '');
    row.dataset.id = song.id;
    if (isCustom && !q) row.draggable = true;
    row.innerHTML = `
      <span class="song-num">${String(i + 1).padStart(2, '0')}</span>
      <button class="song-info" type="button">
        <span class="song-title">${escHtml(song.title || 'Untitled')}</span>
        <span class="song-meta">
          ${song.artist ? `<span>${escHtml(song.artist)}</span>` : ''}
          ${song.artist && (song.key || song.bpm) ? '<span class="dot">·</span>' : ''}
          ${song.key ? `<span class="pill key">${escHtml(song.key)}</span>` : ''}
          ${song.bpm ? `<span class="pill">${escHtml(song.bpm)} bpm</span>` : ''}
        </span>
      </button>
      ${isCustom && !q ? '<span class="song-drag" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="18" r="1"/></svg></span>' : ''}
    `;
    const star = document.createElement('button');
    star.className = 'star';
    star.setAttribute('aria-label', 'Favorite ' + song.title);
    paintStar(star, favorites.has(song.id));
    star.addEventListener('click', e => {
      e.stopPropagation();
      if (favorites.has(song.id)) favorites.delete(song.id);
      else favorites.add(song.id);
      saveFavorites();
      if (state.favoritesOnly) renderAll();
      else paintStar(star, favorites.has(song.id));
    });
    const songButton = row.querySelector('.song-info');
    songButton.setAttribute('aria-current',String(state.currentSongId === song.id));
    songButton.after(star);
    row.addEventListener('click', () => {
      loadSong(song.id);
      if (window.innerWidth <= 900) closeSidebar();
    });
    if (isCustom && !q) wireDrag(row);
    dom.songList.appendChild(row);
  });
}

/* Drag-reorder within a custom setlist (mouse + touch) */
function wireDrag(row) {
  row.addEventListener('dragstart', (e) => {
    row.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', row.dataset.id);
  });
  row.addEventListener('dragend', () => {
    row.classList.remove('dragging');
    document.querySelectorAll('.song-row').forEach((r) => r.classList.remove('drop-above', 'drop-below'));
  });
  row.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const r = row.getBoundingClientRect();
    const above = (e.clientY - r.top) < r.height / 2;
    row.classList.toggle('drop-above', above);
    row.classList.toggle('drop-below', !above);
  });
  row.addEventListener('dragleave', () => {
    row.classList.remove('drop-above', 'drop-below');
  });
  row.addEventListener('drop', (e) => {
    e.preventDefault();
    const draggedId = e.dataTransfer.getData('text/plain');
    if (!draggedId || draggedId === row.dataset.id) return;
    const r = row.getBoundingClientRect();
    const above = (e.clientY - r.top) < r.height / 2;
    reorderInSetlist(draggedId, row.dataset.id, above);
  });

  // Touch reorder via drag handle
  const handle = row.querySelector('.song-drag');
  if (handle) {
    let targetRow = null;
    let putAbove = true;
    const clearDropMarkers = () => {
      document.querySelectorAll('.song-row').forEach((r) => r.classList.remove('drop-above', 'drop-below'));
    };
    handle.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return;
      e.stopPropagation();
      row.classList.add('dragging');
    }, { passive: true });
    handle.addEventListener('touchmove', (e) => {
      if (e.touches.length !== 1) return;
      e.preventDefault();
      e.stopPropagation();
      const t = e.touches[0];
      const el = document.elementFromPoint(t.clientX, t.clientY);
      const hit = el && el.closest('.song-row');
      clearDropMarkers();
      if (hit && hit !== row && hit.dataset.id) {
        targetRow = hit;
        const r = hit.getBoundingClientRect();
        putAbove = (t.clientY - r.top) < r.height / 2;
        hit.classList.toggle('drop-above', putAbove);
        hit.classList.toggle('drop-below', !putAbove);
      } else {
        targetRow = null;
      }
    }, { passive: false });
    const finishTouch = (e) => {
      e.stopPropagation();
      row.classList.remove('dragging');
      clearDropMarkers();
      if (targetRow && targetRow.dataset.id && targetRow.dataset.id !== row.dataset.id) {
        reorderInSetlist(row.dataset.id, targetRow.dataset.id, putAbove);
      }
      targetRow = null;
    };
    handle.addEventListener('touchend', finishTouch);
    handle.addEventListener('touchcancel', finishTouch);
  }
}

function reorderInSetlist(draggedId, targetId, putAbove) {
  if (!canEdit()) return;
  const sl = getActiveSetlist();
  if (!sl || sl.id === 'all') return;
  const live = state.setlists.find((s) => s.id === sl.id);
  if (!live) return;
  const ids = [...(live.songIds || [])];
  const fromIdx = ids.indexOf(draggedId);
  if (fromIdx < 0) return;
  ids.splice(fromIdx, 1);
  let toIdx = ids.indexOf(targetId);
  if (toIdx < 0) toIdx = ids.length;
  if (!putAbove) toIdx += 1;
  ids.splice(toIdx, 0, draggedId);
  saveSetlist({...live, songIds:ids}, /*silent*/ true);
}

export { paintStar, renderAll, renderSongList, saveFavorites, updateCategories };
