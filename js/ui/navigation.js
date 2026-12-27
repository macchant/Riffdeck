import { $, dom, toast } from '../core/dom.js';
import { currentSong, getActiveSetlist, mobilePlayer, personal, phoneLayout, savePrefs, state } from '../core/state.js';

function closeSetlistMenu() { dom.switcherMenu.classList.remove('open'); dom.switcherBtn.setAttribute('aria-expanded', 'false'); }
function dismissPlayerTip(){
  $('player-tip').hidden=true;
  dom.btnMoreCtrls.removeAttribute('aria-describedby');
}

function setAppTools(open){
  $('app-tools').classList.toggle('expanded',open);
  $('tools-toggle').setAttribute('aria-expanded',String(open));
}
$('tools-toggle').onclick=()=>{
  closeSidebar();
  setAppTools(!$('app-tools').classList.contains('expanded'));
};
document.addEventListener('click',e=>{
  if(!e.target.closest('#tools-toggle') && $('app-tools').classList.contains('expanded')) setAppTools(false);
});
// SIDEBAR (mobile slide-in)
function openSidebar()  {
  dismissPlayerTip();
  dom.sidebar.classList.add('open');
  dom.sidebarOverlay.classList.add('active');
  dom.menuToggle.classList.add('open');
  dom.menuToggle.setAttribute('aria-expanded', 'true');
  dismissMenuTip(true); // user found it — don't show again
}
function closeSidebar() {
  if (document.querySelector('body > header').classList.contains('searching')) {
    document.querySelector('body > header').classList.remove('searching');
    if (dom.search.value) {
      dom.search.value = '';
      dom.search.dispatchEvent(new Event('input'));
    }
  }
  dom.sidebar.classList.remove('open');
  dom.sidebarOverlay.classList.remove('active');
  dom.menuToggle.classList.remove('open');
  dom.menuToggle.setAttribute('aria-expanded', String(!mobilePlayer.matches && $('view-library').checked));
}
function toggleSidebar() {
  if (!mobilePlayer.matches) return showLibrary(document.body.classList.contains('library-hidden'));
  dom.sidebar.classList.contains('open') ? closeSidebar() : openSidebar(); }
dom.menuToggle.addEventListener('click', toggleSidebar);
dom.sidebarOverlay.addEventListener('click', closeSidebar);

// FIRST-TIME COACH MARK (mobile only)
// Tells new mobile users the song list lives behind the hamburger.
// Auto-dismisses permanently on first menu open or close-button tap.
// Soft-dismisses (no persistence) after 8s so it'll re-appear next visit
// until the user actually opens the menu.
function dismissMenuTip(persist) {
  if (!dom.menuTip.classList.contains('show')) return;
  dom.menuTip.classList.remove('show');
  if (persist) {
    state.prefs.menuTipShown = true;
    savePrefs();
  }
}
function maybeShowMenuTip() {
  if (state.prefs.menuTipShown || currentSong() || $('mobile-settings').open) return;
  if (window.innerWidth > 900) return;
  if (dom.sidebar.classList.contains('open')) return;
  dom.menuTip.classList.add('show');
  setTimeout(() => dismissMenuTip(false), 8000);
}
dom.menuTipClose.addEventListener('click', (e) => {
  e.stopPropagation();
  dismissMenuTip(true);
});
dom.menuTip.addEventListener('click', (e) => {
  if (e.target === dom.menuTipClose) return;
  dismissMenuTip(true);
  openSidebar();
});

// SEARCH
function focusSongSearch(){
  if(!mobilePlayer.matches) showLibrary(true);
  else if(!phoneLayout.matches) openSidebar();
  if(phoneLayout.matches){
    closeSetlistMenu();
    setAppTools(false);
    document.querySelector('body > header').classList.add('searching');
    openSidebar();
  }
  dom.search.focus();
  dom.search.select();
}
$('search-toggle').addEventListener('click', focusSongSearch);
dom.search.addEventListener('input', () => {
  if(mobilePlayer.matches && !phoneLayout.matches) openSidebar();
});

const searchBox = dom.search.closest('.search-wrap');
const searchHome = document.createComment('mobile search');
searchBox.before(searchHome);
function showLibrary(visible){
  document.body.classList.toggle('library-hidden',!visible);
  $('view-library').checked = visible;
  dom.menuToggle.setAttribute('aria-expanded', String(visible));
}
$('view-library').onchange = e=>showLibrary(e.target.checked);
function syncSectionToggle(){
  const auto = document.querySelector('.stage').clientWidth >= 1000;
  $('view-sections').checked = !document.body.classList.contains('sections-hidden') &&
    (auto || document.body.classList.contains('sections-forced'));
  document.body.classList.toggle('sections-compact',!auto);
}
new ResizeObserver(syncSectionToggle).observe(document.querySelector('.stage'));
syncSectionToggle();
$('view-sections').onchange = e=>{
  document.body.classList.toggle('sections-hidden',!e.target.checked);
  document.body.classList.toggle('sections-forced',e.target.checked);
};
$('view-video').onclick=()=>dom.btnVideo.click();
$('view-stage').onclick=()=>$('stage-toggle').click();
const popups = document.querySelectorAll('details.popup');
function dismissPopups(event){
  for(const menu of popups){
    if(menu.open && (!event || !menu.contains(event.target))) menu.open=false;
  }
}
document.addEventListener('pointerdown',dismissPopups);
document.addEventListener('focusin',dismissPopups);
for (const menu of popups) menu.addEventListener('click',e=>{
  if(e.target.closest('#library-actions button,#view-stage,#view-video')) menu.open=false;
});
// SHARE LINK
dom.btnShare.addEventListener('click', async () => {
  if (personal) return;
  const sl = getActiveSetlist();
  if (!sl) return;
  const url = new URL(window.location.href);
  url.searchParams.set('s', sl.id);
  const link = url.toString();
  try {
    await navigator.clipboard.writeText(link);
    toast('Setlist link copied to clipboard', 'ok');
  } catch {
    prompt('Copy this link:', link);
  }
});

function applyShareLinkOnLoad() {
  const params = new URLSearchParams(window.location.search);
  const sid = params.get('s');
  if (!sid) return;
  if (sid === 'all') {
    state.activeSetlistId = 'all';
  } else {
    // Defer: setlists may not be loaded yet from Firebase. Stash, apply after load.
    state._pendingSetlistId = sid;
  }
}

export { closeSetlistMenu, dismissPlayerTip, applyShareLinkOnLoad, closeSidebar, dismissMenuTip, dismissPopups, focusSongSearch, maybeShowMenuTip, searchBox, searchHome, setAppTools, showLibrary, toggleSidebar };
