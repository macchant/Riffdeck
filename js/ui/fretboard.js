export const tuning=[40,45,50,55,59,64];
const NS='http://www.w3.org/2000/svg';
export function fretboard(frets,chord,width,hideNotes=false){
  const svg=document.createElementNS(NS,'svg');
  function draw(tag,attrs,content){
    const el=document.createElementNS(NS,tag);
    for (const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
    if(content!=null)el.textContent=content;
    svg.append(el);
  }
  // Top = high E. X and the rings are positioned outside the nut.
  const w=Math.max(290,Math.round(width)),dy=Math.max(25,Math.min(36,w/13));
  const r=Math.min(14,dy*.402), x0=6+r*3.85, y0=r+5;
  const count=5, step=(w-x0-2)/count;
  const first=Math.max(1,Math.max(...frets)-count+1);
  const label=frets.map(n=>n??'×').join(' ');
  svg.setAttribute('viewBox','0 0 '+w+' '+(5*dy+y0*2+26));
  svg.setAttribute('aria-label','Guitar, low E to high E: '+label+'. First fret shown: '+first);
  svg.setAttribute('role','img');
  svg.setAttribute('class','neck');
  const text=(x,y,t,fill,size=13)=>draw('text',{x,y:y+size*.34,'font-size':size,'text-anchor':'middle',fill:'var(--'+fill+')'},t);
  draw('rect',{x:x0,y:0,width:step*count,height:dy*5+y0*2,fill:'var(--neck)'});
  for(let k=0;k<=count;k++){
    const x=x0+k*step,n=first+k;
    draw('line',{x1:x,x2:x,y1:0,y2:dy*5+y0*2,stroke:k===0&&first===1?'var(--nut)':'var(--fret)','stroke-width':k===0&&first===1?4:1.6});
    if(k===count)break;
    text(x+step/2,dy*5+2*y0+17,n,'fg-3',12);
    const dots=n===12?[1.5,3.5]:[3,5,7,9,15].includes(n)?[2.5]:[];
    dots.forEach(d=>draw('circle',{cx:x+step/2,cy:y0+dy*d,r:dy*.15,fill:'var(--marker)'}));
  }
  frets.forEach((f,i)=>{
    const y=y0+(5-i)*dy;
    draw('line',{x1:x0,x2:w-2,y1:y,y2:y,stroke:'var(--metal)','stroke-width':2.25-i*.29});
    text(8,y,'EADGBe'[i],'fg-3',13);
    const x=f?x0+(f-first+.5)*step:x0-r-6;
    if(f===null){text(x,y,'×','fg-2',19);return}
    const pc=(tuning[i]+f)%12;
    const note=chord.notes[chord.tones.indexOf(pc)];
    const root=pc===chord.tones[0];
    const color=!hideNotes && root?'key':'purple';
    draw('circle',{cx:x,cy:y,r,fill:f?'var(--'+color+')':'var(--bg-0)',stroke:'var(--'+color+')','stroke-width':f?0:1.6});
    if(hideNotes)return;
    const fontSize = Math.min(15, r*1.16, r*2.7/note.length);
    text(x,y,note,f?(root?'keytext':'on-accent'):color,fontSize);
  });
  return svg;
}

// Play just the selected voicing, simultaneously, using the standard tuning above.
let context,active;
export function chordContext(){
  if(!context || context.state==='closed') context=new AudioContext();
  return context;
}
export function silence(){
  if(active){active.disconnect();active=null}
}
export async function soundChord(frets){
  chordContext();
  silence();
  const envelope=context.createGain();
  active=envelope;
  await context.resume();
  if(active!==envelope)return;
  const now=context.currentTime;
  envelope.connect(context.destination);
  envelope.gain.setValueAtTime(0,now);
  envelope.gain.linearRampToValueAtTime(.046,now+.016);
  envelope.gain.exponentialRampToValueAtTime(.0001,now+1.9);
  frets.forEach((f,i)=>{
    if(f==null)return;
    const osc=context.createOscillator();
    osc.type='triangle';
    osc.frequency.value=440*2**((tuning[i]+f-69)/12);
    osc.connect(envelope);
    osc.start(now);
    osc.stop(now+2);
  });
}
