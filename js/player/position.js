import { $, dom } from '../core/dom.js';
import { currentSong, state } from '../core/state.js';

// Keep the first visible row and its relative offset, even if a long line wraps.
let savedLine = null;
function captureLine() {
  const panel = dom.tabPanel;
  if (!currentSong() || panel.scrollTop < 1 || !panel.clientWidth) return null;
  const rows = dom.uiTabs.children;
  const edge = panel.getBoundingClientRect().top;
  let lo = 0, hi = rows.length;
  while (lo < hi) {
    const i = (lo + hi) >> 1;
    if (rows[i].getBoundingClientRect().bottom <= edge) lo = i+1;
    else hi = i;
  }
  if (!rows[lo]) return null;
  const rect = rows[lo].getBoundingClientRect();
  return {song:state.currentSongId, index:lo, offset:(edge-rect.top)/Math.max(1,rect.height)};
}
function restoreLine(anchor) {
  const row = anchor && dom.uiTabs.children[anchor.index];
  if (!row || anchor.song !== state.currentSongId) return;
  const rect = row.getBoundingClientRect();
  const panel = dom.tabPanel;
  panel.scrollTop += rect.top-panel.getBoundingClientRect().top+anchor.offset*rect.height;
  savedLine = captureLine();
  queuePosition();
}
function rememberLine() { savedLine = captureLine(); }
function restoreOnResize() { restoreLine(savedLine); }
function jumpSection(index) {
  const node=sectionNodes[index];
  if (!node) return;
  const panel=dom.tabPanel;
  panel.scrollTop += node.getBoundingClientRect().top-panel.getBoundingClientRect().top-18;
  rememberLine();
  markPosition();
}
function stepSection(delta) {
  if (!sectionNodes.length) {
    dom.tabPanel.scrollTop += delta * dom.tabPanel.clientHeight * .8;
    return;
  }
  const edge = dom.tabPanel.getBoundingClientRect().top + 18;
  const positions = sectionNodes.map(n=>n.getBoundingClientRect().top-edge);
  const target = delta>0 ? positions.findIndex(y=>y>3) : positions.findLastIndex(y=>y < -3);
  if (target>=0) jumpSection(target);
  else if(delta<0) dom.tabPanel.scrollTop=0;
}
$('section-jump').onchange = e=>{
  jumpSection(e.target.selectedIndex);
  e.target.blur();
};
const chartNav=$('chart-nav');
let sectionNodes=[],focusLines=[],frame3;
function markPosition(){
  const p=dom.tabPanel;
  const top=p.getBoundingClientRect().top;
  const pos=top+Math.min(95,p.clientHeight*.2);
  let current=0;
  for(let i=0;i<sectionNodes.length && sectionNodes[i].getBoundingClientRect().top<=pos;i++)current=i;
  for(const [i,b] of Array.from(chartNav.children).entries())b.setAttribute('aria-current',String(i===current));
  let low=0, high=focusLines.length;
  while(low<high){
    const mid=(low+high)>>1;
    if(focusLines[mid].getBoundingClientRect().bottom<=pos-25) low=mid+1;
    else high=mid;
  }
  if (sectionNodes.length && document.activeElement !== $('section-jump')) $('section-jump').selectedIndex=current;
  const active=state.scrolling ? focusLines[low] : null;
  const old=dom.uiTabs.querySelector('.reading-active');
  if(old!==active){old?.classList.remove('reading-active');active?.classList.add('reading-active')}
  $('position3').value=p.scrollTop/Math.max(1,p.scrollHeight-p.clientHeight)*1000;
}
function queuePosition(){cancelAnimationFrame(frame3);frame3=requestAnimationFrame(markPosition)}
new MutationObserver(()=>{
  sectionNodes=[...dom.uiTabs.querySelectorAll('.section')];
  focusLines=[...dom.uiTabs.querySelectorAll(':scope > .line:not(.empty),:scope > .lyric-pair')];
  chartNav.replaceChildren();
  if (state.stageLocked) dom.uiTabs.querySelectorAll('[data-guitar]').forEach(b=>b.inert=true);
  const select=$('section-jump');
  select.replaceChildren();
  select.hidden=!sectionNodes.length;
  sectionNodes.forEach((node,index)=>{
    const b=document.createElement('button');
    b.textContent=node.textContent;
    b.onclick=()=>jumpSection(index);
    chartNav.append(b);
    select.add(new Option(node.textContent,String(index)));
  });
  queuePosition();
}).observe(dom.uiTabs,{childList:true});
dom.tabPanel.addEventListener('scroll',()=>{rememberLine();queuePosition()},{passive:true});
new ResizeObserver(restoreOnResize).observe(dom.tabPanel);
window.addEventListener('resize',queuePosition);
$('position3').oninput=e=>{const p=dom.tabPanel;p.scrollTop=e.target.value/1000*(p.scrollHeight-p.clientHeight)};

// CHART VIEWPORT
function updateBottomPadding() {
  queuePosition();
  if (window.innerWidth <= 900) {
    dom.tabPanel.style.paddingBottom = '24px';
  } else {
    dom.tabPanel.style.paddingBottom = '';
  }
}
new ResizeObserver(updateBottomPadding).observe(dom.trackHead);
window.addEventListener('resize', updateBottomPadding);

function resetLine() { savedLine=null; }
function lastLine() { return savedLine; }

export { captureLine, lastLine, markPosition, resetLine, restoreLine, stepSection, updateBottomPadding };
