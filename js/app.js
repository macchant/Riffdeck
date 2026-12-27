import './core/config.js';
import { $, toast } from './core/dom.js';
import './core/keyboard.js';
import { personal, state } from './core/state.js';
import './core/utils.js';
import './data/format.js';
import { fallbackLocal, initFirebase } from './data/library.js';
import './music/chords.js';
import './music/guitar.js';
import './music/nashville.js';
import './player/metronome.js';
import { updateBottomPadding } from './player/position.js';
import './player/scroll.js';
import './player/song.js';
import './player/stage.js';
import './player/video.js';
import './ui/chart.js';
import './ui/editor.js';
import './ui/guitar.js';
import './ui/import.js';
import './ui/library.js';
import { applyShareLinkOnLoad, maybeShowMenuTip, setAppTools } from './ui/navigation.js';
import './ui/samples.js';
import './ui/setlist.js';
import { layoutPlayer } from './ui/settings.js';
import { applyChartScale } from './ui/view.js';

// Keep the index and learning UI off the player startup path.
let openingChords = false;
async function openChords(event) {
  if (openingChords || state.stageLocked || $('chord-library').open) return;
  const trigger = event.currentTarget;
  const symbol = trigger === $('explore-chord') ? $('scale-title').textContent : null;
  if (trigger === $('tools-chords')) {
    setAppTools(false);
    $('tools-toggle').focus();
  }
  openingChords = true;
  try {
    const { openLibrary } = await import('./ui/chord-library.js');
    await openLibrary(symbol);
  } catch {
    toast('Chord library unavailable. Reload when online and try again.', 'warn');
  } finally {
    openingChords = false;
  }
}
for (const id of ['btn-chord-library','tools-chords','explore-chord']) {
  $(id).addEventListener('click', openChords);
}

// PWA: register service worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => { /* ok if missing */ });
  });
}

// BOOT
applyChartScale();
layoutPlayer();
$(personal ? 'personal-link' : 'band-link').setAttribute('aria-current', 'page');
$('library-note').textContent = personal ? 'Only in this browser · No band sync' : 'Shared with your band';
if (personal) $('empty-hint').textContent = 'Songs are stored in this browser. Check your Google backup before adding songs.';
else applyShareLinkOnLoad();
fallbackLocal();
if (personal) {
  import('../personal-sync.js').catch(()=>{
    $('library-note').textContent = 'Local only · Backup tools unavailable. Use Bulk import to export songs.';
  });
} else {
  document.body.inert = true;
  initFirebase().finally(() => { document.body.inert = false; });
}
updateBottomPadding();
// Mobile-only first-run hint pointing at the hamburger menu
setTimeout(maybeShowMenuTip, 700);
