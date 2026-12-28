import { dom } from '../core/dom.js';
import { currentSong, libraryName, state } from '../core/state.js';
import { renderAll } from '../ui/library.js';
import { captureLine, restoreLine } from './position.js';
import { loadSong } from './song.js';
import { setStage, setStageLock } from './stage.js';

// A reload can recover a gig within this tab. No song content or audio state.
const key = 'riff.gig.v1.' + libraryName;
function checkpoint() {
  try {
    if (!currentSong()) return sessionStorage.removeItem(key);
    sessionStorage.setItem(key, JSON.stringify({
      song:state.currentSongId, list:state.activeSetlistId,
      line:captureLine(), top:dom.tabPanel.scrollTop,
      stage:document.body.classList.contains('performing'), locked:state.stageLocked
    }));
  } catch { /* Storage may be disabled. Keep the player usable. */ }
}

export function resumeGig() {
  window.addEventListener('pagehide', checkpoint);
  document.addEventListener('visibilitychange', () => { if (document.hidden) checkpoint(); });
  if (new URLSearchParams(location.search).has('s')) return;
  let saved;
  try { saved = JSON.parse(sessionStorage.getItem(key)); } catch { return; }
  if (!saved || !state.library.some(song => song.id === saved.song)) return;
  const list = state.setlists.find(item => item.id === saved.list);
  state.activeSetlistId = list?.songIds?.includes(saved.song) ? list.id : 'all';
  loadSong(saved.song);
  renderAll();
  if (saved.stage === true) {
    setStage(true);
    if (saved.locked === false) setStageLock(false);
  }
  if (!Number.isFinite(saved.top) || saved.top <= 0) return;
  requestAnimationFrame(() => {
    if (state.currentSongId !== saved.song || dom.tabPanel.scrollTop > 0) return;
    const line = saved.line;
    if (line?.song === saved.song && Number.isInteger(line.index) &&
        Number.isFinite(line.offset) && dom.uiTabs.children[line.index]) restoreLine(line);
    else dom.tabPanel.scrollTop = saved.top;
  });
}
