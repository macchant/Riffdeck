import { NOTE_MAP } from './chords.js';

// Movable E and A shapes, or A and D diminished. null means muted.
function guitarShapes({pc, quality}) {
  const minor = quality === 'm';
  const templates = quality === 'dim'
    ? [[9,[null,0,1,2,1,null]], [2,[null,null,0,1,3,1]]]
    : [[4,[0,2,2,minor?0:1,0,0]], [9,[null,0,2,2,minor?1:2,0]]];
  return templates.map(([root,shape]) => {
    const fret = (pc-root+12)%12;
    return shape.map(n => n == null ? null : n+fret);
  }).sort((a,b) => Math.max(...a)-Math.max(...b));
}
// Semitone offsets from the written root. Do not substitute a basic triad
// for a chord with unknown alterations.
const chordIntervals = new Map(Object.entries({
  '':[0,4,7], m:[0,3,7], dim:[0,3,6], aug:[0,4,8], 5:[0,7],
  sus2:[0,2,7], sus4:[0,5,7], 6:[0,4,7,9], m6:[0,3,7,9],
  7:[0,4,7,10], m7:[0,3,7,10], maj7:[0,4,7,11], mMaj7:[0,3,7,11],
  dim7:[0,3,6,9], m7b5:[0,3,6,10], '7sus4':[0,5,7,10],
  '7sus2':[0,2,7,10], add9:[0,4,7,2], madd9:[0,3,7,2],
  9:[0,4,7,10,2], m9:[0,3,7,10,2], maj9:[0,4,7,11,2],
  '7b9':[0,4,7,10,1], '7#9':[0,4,7,10,3], '6/9':[0,4,7,9,2]
}));
function chartChord(symbol) {
  const m = /^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/.exec(symbol.replaceAll('♭','b').replaceAll('♯','#'));
  if (!m) return null;
  const quality = m[2].replace(/^min/,'m').replace(/^M|^Δ/,'maj').replace(/^°/,'dim')
    .replace(/^ø7?$/,'m7b5').replace(/^\+$/,'aug').replace(/^maj$/,'').replace(/sus$/,'sus4');
  const intervals = chordIntervals.get(quality);
  if (!intervals) return null;
  const root = NOTE_MAP[m[1].toUpperCase()], bass = NOTE_MAP[(m[3]||m[1]).toUpperCase()];
  const tones = intervals.map(i=>(root+i)%12);
  if (!tones.includes(bass)) tones.push(bass);
  // Spell extensions by scale degree (C7 has Bb, not A#).
  const letters='CDEFGAB';
  const notes=intervals.map((interval,i)=>{
    let degree=[0,0,1,2,2,3,4,4,4,5,6,6][interval];
    if (quality==='dim7' && interval===9) degree=6;
    if (quality==='7#9' && i===4) degree=1;
    if (quality==='7b9' && i===4) degree=1;
    const letter=letters[(letters.indexOf(m[1][0])+degree)%7];
    const delta=(root+interval-NOTE_MAP[letter]+18)%12-6;
    return letter+(delta<0?'b':'#').repeat(Math.abs(delta));
  });
  if (tones.length>notes.length) notes.push(m[3]);
  return {tones,bass,notes,quality};
}

// Search only on tap. Require the indicated bass, all tones, and a four-fret reach.
function chartShapes({tones,bass,quality}) {
  const pc=tones[0];
  if (quality==='5' && pc===bass) {
    return [4,9].map((root,i)=>{
      const f=(pc-root+12)%12;
      return i ? [null,f,f+2,f+2,null,null] : [f,f+2,f+2,null,null,null];
    }).sort((a,b)=>a[1]-b[1]);
  }
  if (pc===bass && ['', 'm', 'dim'].includes(quality)) {
    const shapes=guitarShapes({pc,quality});
    const open=new Map([
      ['0','x32010'],['2','xx0232'],['7','320003'],['2m','xx0231']
    ]).get(pc+quality);
    if (open) shapes.unshift([...open].map(n=>n==='x'?null:Number(n)));
    return shapes.slice(0,2);
  }
  const tuning = [40,45,50,55,59,64];
  const candidates = new Map();
  const frets = Array(6).fill(null);
  for (let start=1;start<=12;start++) {
    const options = tuning.map(open=>[0,start,start+1,start+2,start+3].filter(f=>tones.includes((open+f)%12)));
    function search(i, heard, lowest) {
      if (heard.size+6-i < tones.length) return;
      if (i===6) {
        if (heard.size!==tones.length) return;
        const pressed = frets.filter(f=>f>0);
        if (!pressed.length || (start>1 && frets.includes(0))) return;
        const low = Math.min(...pressed), high = Math.max(...pressed);
        const strings = frets.filter(f=>f!==null).length;
        if (strings<3) return;
        // Count a barre only when no lower fretted or open string interrupts it.
        let fingers = 0;
        for (const f of new Set(pressed)) {
          let held = false;
          for (const n of frets) {
            if (n===null || n<f) held=false;
            if (n===f && !held) {fingers++;held=true;}
          }
        }
        if (fingers>4) return;
        const score=high + fingers + pressed.length*.4 + (6-strings)*1.5 + (high-low)*.5;
        const prev=candidates.get(low);
        if (!prev || score<prev.score) candidates.set(low,{score,frets:frets.slice()});
        return;
      }
      frets[i]=null;
      if (!heard.size) search(i+1,heard);
      if (heard.size===tones.length) {
        frets.fill(null,i);
        search(6,heard,lowest);
      }
      for (const f of options[i]) {
        const pc=(tuning[i]+f)%12;
        if (!heard.size && pc!==bass) continue;
        const pitch=tuning[i]+f;
        if (pitch<lowest) continue;
        frets[i]=f;
        search(i+1,new Set([...heard,pc]),lowest??pitch);
      }
      frets[i]=null;
    }
    search(0,new Set());
  }
  const shapes=[...candidates.values()].sort((a,b)=>a.score-b.score).map(c=>c.frets);
  if (quality==='' && pc===2 && bass===6) shapes[0]=[2,null,0,2,3,2];
  if (quality==='' && pc===7 && bass===11) shapes[0]=[null,2,0,0,0,3];
  return shapes.slice(0,2);
}

export { chartChord, chartShapes, chordIntervals, guitarShapes };
