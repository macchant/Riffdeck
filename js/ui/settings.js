import { $, dom } from '../core/dom.js';
import { currentSong, mobilePlayer, state } from '../core/state.js';
import { presentVideo } from '../player/video.js';
import { dismissPlayerTip, closeSidebar, dismissMenuTip, dismissPopups, searchBox, searchHome, showLibrary } from './navigation.js';

/* Mobile player — move the original controls, keeping their handlers and state. */
const settings = $('mobile-settings');
const playerTip = $('player-tip');
const controls = [
  ['sheet-trans', $('ui-trans').parentElement],
  ['sheet-speed', $('scroll-speed').parentElement],
  ['sheet-size', $('btn-zoom-up').parentElement],
  ['sheet-bpm', $('btn-bpm-up').parentElement],
  ['sheet-click', dom.btnMetro],
  ['sheet-notation', $('notation').parentElement],
  ['sheet-lyrics', $('lyrics-tools')],
  ['sheet-edit', dom.btnEdit]
].map(([slot, node])=>{
  const marker=document.createComment(slot);
  node.before(marker);
  return {slot:$(slot),node,marker};
});
const zoomOutput=document.createElement('output');
const bpmOutput=document.createElement('output');
function syncSettings(){
  if (!settings.open) return;
  $('sheet-song').textContent=[dom.uiTitle.textContent,dom.uiArtist.textContent].filter(Boolean).join(' · ');
  bpmOutput.textContent=dom.uiBpm.textContent;
  zoomOutput.textContent=Math.round(Number(document.documentElement.style.getPropertyValue('--chart-scale')||1)*100)+'%';
  dom.btnMetro.querySelector('span').textContent=dom.btnMetro.getAttribute('aria-pressed')==='true'?'On':'Off';
}
function maybeShowPlayerTip(){
  if (document.body.classList.contains('performing')) return;
  if (!mobilePlayer.matches || !currentSong() || settings.open || state.scrolling ||
      dom.sidebar.classList.contains('open') || document.querySelector('dialog[open],.modal-overlay.active')) return;
  try { if(localStorage.getItem('riff.mobileSettingsTip.v1')) return; } catch {}
  if (playerTip.dataset.shown) return;
  dismissMenuTip(false);
  playerTip.hidden=false;
  playerTip.dataset.shown='true';
  dom.btnMoreCtrls.setAttribute('aria-describedby','player-tip-text');
  try {localStorage.setItem('riff.mobileSettingsTip.v1','1');} catch {}
  setTimeout(dismissPlayerTip,10000);
}
$('player-tip-dismiss').onclick=dismissPlayerTip;
function resetSettingsButton(){
  dom.btnMoreCtrls.setAttribute('aria-expanded','false');
  dom.btnMoreCtrls.classList.remove('active');
}
function layoutPlayer(){
  dismissPopups();
  closeSidebar();
  if(mobilePlayer.matches) searchHome.after(searchBox);
  else {
    $('library-search').append(searchBox);
    showLibrary($('view-library').checked);
  }
  const mobile=mobilePlayer.matches;
  if (mobile) playerTip.closest('.dock').before(dom.toastArea);
  else document.body.append(dom.toastArea);
  if(settings.open) settings.close();
  dom.controlsSecondary.classList.remove('open');
  resetSettingsButton();
  for(const {slot,node,marker} of controls){
    if(mobile) slot.append(node);
    else marker.after(node);
  }
  const more=dom.btnMoreCtrls;
  more.setAttribute('aria-controls',mobile?'mobile-settings':'controls-secondary');
  more.setAttribute('aria-label',mobile?'Playback settings':'More stage controls');
  more.title=mobile?'Playback settings':'BPM, Video & Edit';
  if(mobile){
    more.setAttribute('aria-haspopup','dialog');
    $('btn-zoom-up').before(zoomOutput);
    $('btn-bpm-up').before(bpmOutput);
    dom.btnEdit.querySelector('span').textContent='Edit song';
    maybeShowPlayerTip();
  }else{
    $('view-size').append(dom.btnZoomUp.parentElement);
    more.removeAttribute('aria-haspopup');
    zoomOutput.remove();
    bpmOutput.remove();
    dom.btnMetro.querySelector('span').textContent='Click';
    dom.btnEdit.querySelector('span').textContent='Edit';
    dismissPlayerTip();
  }
  presentVideo();
}
function openSettings(){
  dismissPlayerTip();
  settings.showModal();
  settings.scrollTop=0;
  syncSettings();
  dom.btnMoreCtrls.setAttribute('aria-expanded','true');
}
settings.addEventListener('close',resetSettingsButton);
settings.addEventListener('click',e=>{
  if(e.target!==settings) return;
  const rect=settings.getBoundingClientRect();
  if(e.clientX<rect.left || e.clientX>rect.right || e.clientY<rect.top) settings.close();
});
dom.btnMoreCtrls.addEventListener('click', () => {
  if(mobilePlayer.matches) return openSettings();
  const open = dom.controlsSecondary.classList.toggle('open');
  dom.btnMoreCtrls.setAttribute('aria-expanded', String(open));
  dom.btnMoreCtrls.classList.toggle('active', open);
});
const settingsObserver=new MutationObserver(syncSettings);
settingsObserver.observe(dom.uiBpm,{childList:true});
settingsObserver.observe(dom.btnMetro,{attributes:true,attributeFilter:['aria-pressed']});
mobilePlayer.addEventListener('change',layoutPlayer);

export { layoutPlayer, maybeShowPlayerTip, settings, syncSettings };
