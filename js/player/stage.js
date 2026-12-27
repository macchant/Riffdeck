import { $, dom, toast } from '../core/dom.js';
import { currentSong, state } from '../core/state.js';
import { captureLine, restoreLine, updateBottomPadding } from './position.js';
import { bumpScroll } from './scroll.js';
import { navigateSong } from './song.js';
import { toggleVideo } from './video.js';
import { dismissPlayerTip, closeSidebar, dismissPopups } from '../ui/navigation.js';
import { syncWakeLock } from './wake.js';

// Performance controls. Stage entry protects chart taps and editing by default.
function setStageLock(locked) {
  state.stageLocked = locked;
  document.body.classList.toggle('stage-locked',locked);
  $('stage-lock').setAttribute('aria-pressed', String(locked));
  $('stage-lock').title = locked ? 'Unlock stage controls (L)' : 'Lock stage controls (L)';
  $('stage-lock').setAttribute('aria-label',$('stage-lock').title);
  $('lock-text').textContent = locked ? 'Locked' : 'Lock';
  $('position3').disabled = locked;
  $('pill-key').inert = locked;
  dom.uiTabs.querySelectorAll('[data-guitar]').forEach(button=>button.inert=locked);
}

function setStage(active) {
  if (active && !currentSong()) return toast('Choose a song first');
  const anchor = captureLine();
  if (active) {
    dismissPlayerTip();
    dismissPopups();
    closeSidebar();
    if (state.videoVisible) toggleVideo();
  }
  document.body.classList.toggle('performing',active);
  $('stage-toggle').setAttribute('aria-pressed',String(active));
  $('stage-toggle').setAttribute('aria-label',active?'Exit stage mode':'Stage mode');
  $('stage-label').textContent=active?'Exit':'Stage';
  setStageLock(active);
  updateBottomPadding();
  restoreLine(anchor);
  syncWakeLock();
}
$('stage-toggle').onclick = () => setStage(!document.body.classList.contains('performing'));
$('stage-lock').onclick = () => setStageLock(!state.stageLocked);
$('quick-slower').onclick = () => bumpScroll(-1);
$('quick-faster').onclick = () => bumpScroll(1);
$('prev-track').onclick=()=>navigateSong(-1);
$('next-track').onclick=()=>navigateSong(1);

export { setStage, setStageLock };
