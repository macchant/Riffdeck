import { $, dom } from './dom.js';
import { state } from './state.js';
import { nudgeBpm, toggleMetronome } from '../player/metronome.js';
import { stepSection } from '../player/position.js';
import { bumpScroll, toggleScroll } from '../player/scroll.js';
import { navigateSong } from '../player/song.js';
import { setStage, setStageLock } from '../player/stage.js';
import { toggleVideo } from '../player/video.js';
import { setTranspose } from '../ui/chart.js';
import { closeSongEditor, openSongEditor } from '../ui/editor.js';
import { closeImportModal } from '../ui/import.js';
import { closeSetlistMenu, closeSidebar, focusSongSearch, setAppTools, toggleSidebar } from '../ui/navigation.js';
import { closeSetlistEditor } from '../ui/setlist.js';
import { settings } from '../ui/settings.js';
import { closeShortcuts, openShortcuts } from '../ui/view.js';

// KEYBOARD SHORTCUTS
function onKey(e) {
  if ($('band-access').open || $('chord-library').open || $('backups').open || $('scale-ref').open || settings.open) return;
  // Ignore when typing in form fields
  const tag = (e.target && e.target.tagName) || '';
  const inField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable);

  if (e.defaultPrevented || e.isComposing) return;
  if (document.querySelector('.modal-overlay.active') && e.key !== 'Escape') {
    // Keep native text deletion, but prevent Backspace from navigating away on lost focus.
    if (e.key === 'Backspace' && !inField) e.preventDefault();
    return;
  }

  // Always handle Escape
  if (e.key === 'Escape') {
    const opened=document.querySelector('details.popup[open]');
    if(opened){ opened.open=false; opened.querySelector('summary').focus(); return; }
    if ($('app-tools').classList.contains('expanded')) {
      setAppTools(false);
      $('tools-toggle').focus();
      return;
    }
    if (dom.importModal.classList.contains('active')) return closeImportModal();
    if (dom.editorModal.classList.contains('active')) return closeSongEditor();
    if (dom.setlistModal.classList.contains('active')) return closeSetlistEditor();
    if (dom.shortcutsModal.classList.contains('active')) return closeShortcuts();
    if (dom.switcherMenu.classList.contains('open')) return closeSetlistMenu();
    if (dom.sidebar.classList.contains('open')) return closeSidebar();
    if (document.body.classList.contains('performing')) setStage(false);
    return;
  }

  if (inField || document.body.inert || (e.key===' ' && e.target.closest?.('button[data-guitar],.song-info,summary,.popup-panel button'))) return;

  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const key=e.key.toLowerCase();
  if (key==='l' && document.body.classList.contains('performing')) {
    if (!e.repeat) setStageLock(!state.stageLocked);
    return;
  }
  if (state.stageLocked && ![' ','spacebar','arrowup','arrowdown','j','k','arrowleft','arrowright','pageup','pagedown','m','f'].includes(key)) return;
  if (e.repeat && [' ','spacebar','j','k','arrowleft','arrowright','pageup','pagedown','m','f'].includes(key)) {
    e.preventDefault();
    return;
  }
  // ? — show shortcuts
  if (e.key === '?' || (e.shiftKey && e.key === '/')) { e.preventDefault(); openShortcuts(); return; }
  // / — focus search
  if (e.key === '/') { e.preventDefault(); focusSongSearch(); return; }

  switch (key) {
    case 'pageup':     e.preventDefault(); stepSection(-1); break;
    case 'pagedown':   e.preventDefault(); stepSection(1); break;
    case ' ':
    case 'spacebar':
      e.preventDefault(); toggleScroll(); break;
    case 'arrowup':    e.preventDefault(); bumpScroll(+1); break;
    case 'arrowdown':  e.preventDefault(); bumpScroll(-1); break;
    case 'j':          e.preventDefault(); navigateSong(-1); break;
    case 'k':          e.preventDefault(); navigateSong(+1); break;
    case 'arrowleft':  e.preventDefault(); navigateSong(-1); break;
    case 'arrowright': e.preventDefault(); navigateSong(+1); break;
    case 'm':          toggleMetronome(); break;
    case '[':          e.preventDefault(); nudgeBpm(-1); break;
    case ']':          e.preventDefault(); nudgeBpm(+1); break;
    case 'v':          toggleVideo(); break;
    case 's':          toggleSidebar(); break;
    case 'n':          openSongEditor(null); break;
    case 'e':          if (state.currentSongId) openSongEditor(state.currentSongId); break;
    case 'f':
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen();
      break;
    case '0':          if (state.currentSongId) setTranspose(0); break;
    case '=':
    case '+':          setTranspose(state.transpose + 1); break;
    case '-':
    case '_':          setTranspose(state.transpose - 1); break;
  }
}
document.addEventListener('keydown', onKey);
