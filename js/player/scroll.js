import { $, dom, toast } from '../core/dom.js';
import { savePrefs, state } from '../core/state.js';
import { markPosition } from './position.js';
import { syncWakeLock } from './wake.js';
import { dismissPlayerTip } from '../ui/navigation.js';

// AUTO-SCROLL (constant pixel-rate, rAF-driven)
let scrollRaf = null;

// Keep the fractional distance between frames. Browsers can snap scrollTop
// to device pixels, especially at low speeds and on high-refresh screens.
const scrollRates = [8, 14, 22, 30, 40, 52, 66, 84, 106, 132];
function showScrollSpeed() {
  $('scroll-speed').textContent = state.scrollSpeed + '/10';
  $('quick-value').textContent = state.scrollSpeed + '/10';
  $('quick-slower').disabled = state.scrollSpeed===1;
  $('quick-faster').disabled = state.scrollSpeed===10;
  dom.btnScrollPlay.setAttribute('aria-label', (state.scrolling ? 'Stop' : 'Play') +
    ' auto-scroll, speed ' + state.scrollSpeed + ' of 10');
}

function startScroll() {
  if (state.scrolling) return;
  const panel = dom.tabPanel;
  const max = panel.scrollHeight - panel.clientHeight;
  if (max <= 4) {
    toast('Chart fits the screen — nothing to scroll');
    return;
  }
  if (panel.scrollTop >= max - 1) panel.scrollTop = 0;
  let lastTime = null;
  let position = panel.scrollTop;
  let lastApplied = position;
  dismissPlayerTip();
  state.scrolling = true;
  document.body.classList.add('auto-scrolling');
  syncWakeLock();
  markPosition();
  $('scroll-action').textContent = 'STOP';
  showScrollSpeed();
  dom.btnScrollPlay.classList.add('active');
  dom.scrollProgress.classList.add('active');
  dom.uiTabs.style.willChange = 'transform';

  function step(now) {
    if (!state.scrolling) return;
    const total = panel.scrollHeight - panel.clientHeight;
    const actual = panel.scrollTop;
    if (actual !== lastApplied) position = actual; // Follow manual scroll or a layout change.
    const elapsed = lastTime === null ? 0 : Math.min(50, now - lastTime);
    lastTime = now;
    position = Math.min(total, position + scrollRates[state.scrollSpeed - 1] * elapsed / 1000);
    panel.scrollTop = position;
    lastApplied = panel.scrollTop;
    dom.uiTabs.style.transform = 'translate3d(0,' + (lastApplied - position) + 'px,0)';
    dom.scrollProgressFill.style.transform = 'scaleX(' + (total > 0 ? position / total : 0) + ')';
    if (position >= total) { stopScroll(); return; }
    scrollRaf = requestAnimationFrame(step);
  }
  scrollRaf = requestAnimationFrame(step);
}

function stopScroll() {
  state.scrolling = false;
  document.body.classList.remove('auto-scrolling');
  syncWakeLock();
  dom.uiTabs.querySelector('.reading-active')?.classList.remove('reading-active');
  if (scrollRaf !== null) cancelAnimationFrame(scrollRaf);
  scrollRaf = null;
  dom.uiTabs.style.removeProperty('transform');
  dom.uiTabs.style.removeProperty('will-change');
  $('scroll-action').textContent = 'PLAY';
  showScrollSpeed();
  dom.btnScrollPlay.classList.remove('active');
  dom.scrollProgress.classList.remove('active');
}

function toggleScroll() {
  state.scrolling ? stopScroll() : startScroll();
}
dom.btnScrollPlay.addEventListener('click', toggleScroll);

function bumpScroll(delta) {
  state.scrollSpeed = Math.max(1, Math.min(10, state.scrollSpeed + delta));
  if (state.currentSongId) {
    state.prefs.scrollSpeed = state.prefs.scrollSpeed || {};
    state.prefs.scrollSpeed[state.currentSongId] = state.scrollSpeed;
    savePrefs();
  }
  showScrollSpeed();
}
dom.btnScrollUp.addEventListener('click', () => bumpScroll(+1));
dom.btnScrollDown.addEventListener('click', () => bumpScroll(-1));

export { bumpScroll, showScrollSpeed, startScroll, stopScroll, toggleScroll };
