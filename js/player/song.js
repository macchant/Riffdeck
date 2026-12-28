import { $, dom } from '../core/dom.js';
import { libraryEvents, getActiveSongs, recentIds, state } from '../core/state.js';
import { startMetronome, stopMetronome } from './metronome.js';
import { resetLine, updateBottomPadding } from './position.js';
import { showScrollSpeed, stopScroll } from './scroll.js';
import { syncWakeLock } from './wake.js';
import { updateVideo } from './video.js';
import { cancelLyrics, renderTabs } from '../ui/chart.js';
import { dismissPlayerTip } from '../ui/navigation.js';
import { maybeShowPlayerTip, settings, syncSettings } from '../ui/settings.js';

// STAGE / TRACK LOADING
function loadSong(id) {
  const song = state.library.find((s) => s.id === id);
  if (!song) { clearStage(); return; }
  resetLine();
  state.currentSongId = id;
  if (recentIds.includes(id)) recentIds.splice(recentIds.indexOf(id),1);
  recentIds.unshift(id);
  if (recentIds.length > 30) recentIds.pop();
  state.transpose = (state.prefs.transpose && state.prefs.transpose[id]) || 0;
  stopScroll();

  dom.uiArtist.title = dom.uiArtist.textContent = song.artist || '';
  dom.uiTitle.title = dom.uiTitle.textContent = song.title || 'Untitled';
  dom.uiBpm.textContent    = song.bpm || '—';

  // Per-song scroll speed memory
  state.scrollSpeed = Math.max(1, Math.min(10, Math.round(Number(state.prefs.scrollSpeed?.[id])) || 3));
  showScrollSpeed();

  // Video panel
  updateVideo(song);

  renderTabs();
  libraryEvents.dispatchEvent(new Event('song-change'));
  if (state.metro.playing) { stopMetronome(); startMetronome(); }
  requestAnimationFrame(updateBottomPadding);
  // Reset scroll
  dom.tabPanel.scrollTop = 0;
  syncSettings();
  requestAnimationFrame(maybeShowPlayerTip);
  syncWakeLock();
}

// Refresh same-ID charts after remote edits or a conflict decision.
libraryEvents.addEventListener('band-chart-change', refreshChart);
export function refreshChart() {
  const song = state.library.find(s => s.id === state.currentSongId);
  if (!song) return;
  dom.uiArtist.title = dom.uiArtist.textContent = song.artist || '';
  dom.uiTitle.title = dom.uiTitle.textContent = song.title || 'Untitled';
  dom.uiBpm.textContent = song.bpm || '—';
  updateVideo(song);
  renderTabs();
  syncSettings();
}

function clearStage() {
  stopMetronome();
  cancelLyrics();
  $('lyrics-tools').hidden = true;
  state.currentSongId = null;
  $('up-next').hidden=true;
  $('number-note').textContent='';
  $('notation').disabled=true;
  if(document.body.classList.contains('performing')) $('stage-toggle').click();
  resetLine();
  syncWakeLock();
  dom.uiArtist.textContent = '';
  dom.uiTitle.textContent  = 'Welcome to RiffDeck';
  dom.uiArtist.removeAttribute('title');
  dom.uiTitle.removeAttribute('title');
  dom.uiKey.textContent    = '—';
  $('pill-key').disabled = true;
  $('scale-ref').close();
  dom.uiBpm.textContent    = '—';
  dom.uiTrans.textContent  = '±0';
  updateVideo(null);
  settings.close();
  dismissPlayerTip();
  dom.uiTabs.replaceChildren();
  dom.uiTabs.hidden = true;
  dom.emptyStage.style.display = 'flex';
}

function navigateSong(delta) {
  const songs = getActiveSongs();
  if (!songs.length) return;
  const idx = songs.findIndex((s) => s.id === state.currentSongId);
  let next = idx + delta;
  if (next < 0) next = songs.length - 1;
  if (next >= songs.length) next = 0;
  loadSong(songs[next].id);
}

export { clearStage, loadSong, navigateSong };
