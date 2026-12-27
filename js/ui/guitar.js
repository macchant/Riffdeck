import { $, dom } from '../core/dom.js';
import { state } from '../core/state.js';
import { chartChord, chartShapes, guitarShapes } from '../music/guitar.js';
import { scaleDegrees } from '../music/nashville.js';
import { stopScroll } from '../player/scroll.js';

function showShapes(shapes) {
  let position = 0;
  $('scale-guitar').style.display = shapes.length ? '' : 'none';
  $('shape-next').hidden = shapes.length < 2;
  $('shape-frets').textContent = shapes.length ? '' : 'No verified fingering for this chord.';
  if (!shapes.length) return;
  drawGuitar(shapes[0]);
  $('shape-next').onclick = () => {
    position = (position+1)%shapes.length;
    drawGuitar(shapes[position]);
  };
}
function drawGuitar(frets) {
  const first = Math.max(1,Math.min(...frets.filter(n => n != null)));
  const label = frets.map(n => n ?? '×').join(' ');
  $('shape-frets').textContent = label;
  const svg = $('scale-guitar');
  svg.setAttribute('aria-label','Frets from low E to high E: '+label);
  // Only fixed labels and numeric positions from guitarShapes enter the diagram.
  let grid = '';
  for (let i=0;i<=4;i++) {
    const y=26+32*i;
    grid += '<path d="M36 '+y+'h120" stroke="currentColor" stroke-width="'+(!i && first===1?4:1)+'"/>';
    if (i<4) grid += '<text x="14" y="'+(y+20)+'">'+(first+i)+'</text>';
  }
  frets.forEach((f,i) => {
    const x=36+24*i;
    grid += '<path d="M'+x+' 26v128" stroke="currentColor"/><text x="'+x+'" y="174">'+'EADGBe'[i]+'</text>';
    if (!f) grid += '<text x="'+x+'" y="17">'+(f===0?'○':'×')+'</text>';
    else grid += '<circle cx="'+x+'" cy="'+(42+32*(f-first))+'" r="9" fill="var(--acc)"/>';
  });
  svg.innerHTML = '<g fill="currentColor" text-anchor="middle">'+grid+'</g>';
}
$('pill-key').onclick = () => {
  if (state.stageLocked) return;
  const degrees = scaleDegrees(dom.uiKey.textContent);
  if (!degrees.length) return;
  $('scale-ref').classList.remove('single-chord');
  const minor = degrees[0].quality === 'm';
  $('scale-title').textContent = degrees[0].note + (minor ? ' natural minor' : ' major');
  $('scale-base').textContent = 'Nashville 1 = '+degrees.find(d=>d.number===1).note+' · Select a chord';
  const row = $('scale-degrees');
  row.replaceChildren();
  function select(i) {
    const d = degrees[i];
    Array.from(row.children).forEach((button,j)=>button.setAttribute('aria-pressed',String(i===j)));
    $('scale-chord').textContent = d.chord;
    $('scale-function').textContent = ['Tonic','Supertonic','Mediant','Subdominant','Dominant','Submediant',minor?'Subtonic':'Leading tone'][i];
    $('scale-tones').textContent = [0,2,4].map(n=>degrees[(i+n)%7].note).join(' · ');
    showShapes(guitarShapes(d));
  }
  degrees.forEach((d,i)=>{
    const button = document.createElement('button');
    for (const [tag,text] of [['span',d.note],['strong',d.chord.replace(/dim$/, '°')],['small',d.number+(d.quality==='dim'?'°':d.quality)]]) {
      const el = document.createElement(tag);
      el.textContent = text;
      button.append(el);
    }
    button.onclick = () => select(i);
    row.append(button);
  });
  select(0);
  $('scale-ref').showModal();
};
dom.uiTabs.addEventListener('click',event=>{
  const button=event.target.closest('button[data-guitar]');
  if (!button || state.stageLocked) return;
  const symbol=button.dataset.guitar;
  const chord=chartChord(symbol);
  if (state.scrolling) stopScroll();
  $('scale-ref').classList.add('single-chord');
  $('scale-title').textContent=symbol;
  $('explore-chord').hidden = !chord;
  $('scale-base').textContent='Guitar positions';
  $('scale-function').textContent=chord?'Chord tones':'';
  $('scale-tones').textContent=chord?chord.notes.join(' · '):'';
  showShapes(chord?chartShapes(chord):[]);
  $('scale-ref').showModal();
});
$('scale-ref').addEventListener('click',e=>{
  if (e.target!==e.currentTarget) return;
  const r=e.target.getBoundingClientRect();
  if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) e.target.close();
});
