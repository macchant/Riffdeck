import { $, dom, hideModal, showModal, toast } from '../core/dom.js';
import { currentSong, desktopLayout, phoneLayout, savePrefs, state } from '../core/state.js';
import { captureLine, lastLine, restoreLine } from '../player/position.js';
import { stopScroll } from '../player/scroll.js';
import { renderTabs } from './chart.js';
import { closeSetlistMenu, closeSidebar, setAppTools } from './navigation.js';
import { settings, syncSettings } from './settings.js';

// SHORTCUTS MODAL
function openShortcuts()  { showModal(dom.shortcutsModal); }
function closeShortcuts() { hideModal(dom.shortcutsModal); }
dom.btnShortcuts.addEventListener('click', openShortcuts);
dom.shortcutsClose.addEventListener('click', closeShortcuts);
dom.shortcutsModal.addEventListener('click', (e) => { if (e.target === dom.shortcutsModal) closeShortcuts(); });

// PRINT — Ultimate-Guitar-style white paper, black text
function printSong() {
  if (!currentSong()) {
    toast('Open a song first');
    return;
  }
  // Stop auto-scroll & metronome before printing so they don't keep firing
  if (state.scrolling) stopScroll();
  // Re-render to make sure print-header is in sync with current transpose
  renderTabs();
  // One-time tip about disabling the browser's auto-injected header/footer
  if (!localStorage.getItem('riffPrintTipShown')) {
    toast('Tip: in the print dialog, uncheck "Headers and footers" for a cleaner page');
    localStorage.setItem('riffPrintTipShown', '1');
  }
  // Brief delay so the browser commits any pending layout before opening the dialog
  setTimeout(() => window.print(), 50);
}
dom.btnPrint.addEventListener('click', printSong);

/* ── Theme Toggle ── */
const THEME_KEY = 'riffTheme';
function getTheme() { return localStorage.getItem(THEME_KEY) || 'dark'; }
function setTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  $('theme-label').textContent = theme === 'light' ? 'Dark theme' : 'Light theme';
  localStorage.setItem(THEME_KEY, theme);
  const meta = $('meta-theme-color');
  if (meta) meta.setAttribute('content', theme === 'light' ? '#f1f1ef' : '#101112');
}

/* ── Chart Zoom (A− / A+) ── */
// Chart zoom belongs to the layout, never to a song or a cloud backup.
phoneLayout.addEventListener('change',()=>{
  setAppTools(false);
  closeSetlistMenu();
  closeSidebar();
});
function chartLayout() {
  return phoneLayout.matches ? 'phone' : desktopLayout.matches ? 'desktop' : 'tablet';
}
function applyChartScale(delta = 0) {
  const anchor = delta ? captureLine() : lastLine();
  const layout = chartLayout();
  const saved = state.prefs.chartZoom?.[layout];
  const scale = Math.round(Math.max(.75, Math.min(1.45, (Number.isFinite(saved) ? saved : 1) + delta)) * 100) / 100;
  document.documentElement.style.setProperty('--chart-scale', scale);
  restoreLine(anchor);
  $('view-size').firstChild.textContent='Text size · '+Math.round(scale*100)+'%';
  if (delta) {
    state.prefs.chartZoom = {...state.prefs.chartZoom, [layout]: scale};
    delete state.prefs.chartScale;
    savePrefs();
    if(settings.open) syncSettings();
    else toast('Chart zoom: ' + Math.round(scale * 100) + '%');
  }
}
for (const layout of [phoneLayout, desktopLayout]) layout.addEventListener('change', () => applyChartScale());
dom.btnZoomDown.addEventListener('click', () => applyChartScale(-.1));
dom.btnZoomUp.addEventListener('click', () => applyChartScale(.1));

function toggleTheme() {
  setTheme(getTheme() === 'dark' ? 'light' : 'dark');
}
// Apply saved theme on load
setTheme(getTheme());
// Init saved theme from system preference if no saved preference
if (!localStorage.getItem(THEME_KEY)) {
  const prefersLight = window.matchMedia('(prefers-color-scheme: light)').matches;
  if (prefersLight) setTheme('light');
}
dom.btnTheme.addEventListener('click', toggleTheme);

export { applyChartScale, closeShortcuts, openShortcuts, setTheme };
