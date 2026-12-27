import { $ } from '../core/dom.js';
import { currentSong, state } from '../core/state.js';

// SCREEN WAKE LOCK (keep stage screen awake during performance)
// Keep the screen awake only during playback or Stage, and only while visible.
let sentinel = null, requesting = false;
function needsWakeLock() {
  return document.visibilityState==='visible' && currentSong() &&
    (state.scrolling || document.body.classList.contains('performing'));
}
function showWakeStatus(label) {
  $('wake-state').textContent = label;
  $('wake-state').title = label;
}
async function syncWakeLock() {
  if (!needsWakeLock()) {
    const previous=sentinel;
    sentinel=null;
    if (previous) previous.release().catch(()=>{});
    return;
  }
  if (!navigator.wakeLock) return showWakeStatus('Screen lock unsupported');
  if (sentinel || requesting) return;
  requesting=true;
  showWakeStatus('Keeping screen on…');
  try {
    const lock=await navigator.wakeLock.request('screen');
    if (!needsWakeLock()) { await lock.release(); return; }
    sentinel=lock;
    showWakeStatus('Screen awake');
    lock.addEventListener('release',()=>{
      if (sentinel===lock) {
        sentinel=null;
        showWakeStatus('Screen may sleep');
      }
    });
  } catch { showWakeStatus('Screen may sleep'); }
  finally { requesting=false; }
}
document.addEventListener('visibilitychange',syncWakeLock);
window.addEventListener('pageshow',syncWakeLock);

export { syncWakeLock };
