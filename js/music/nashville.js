import { numberKey, NOTE_MAP } from './chords.js';

// Spell one letter per degree, including E# in F# major and Cb in Gb major.
function scaleDegrees(keyName) {
  const key = numberKey(keyName);
  if (!key) return [];
  const letters = 'CDEFGAB';
  const start = letters.indexOf(keyName.trim()[0].toUpperCase());
  const steps = key.minor ? [0,2,3,5,7,8,10] : [0,2,4,5,7,9,11];
  const tonic = (key.base + (key.minor ? 9 : 0)) % 12;
  return steps.map((step,i) => {
    const pc = (tonic + step) % 12;
    const letter = letters[(start+i)%7];
    const offset = (pc - NOTE_MAP[letter] + 18)%12 - 6;
    const note = letter + (offset < 0 ? 'b' : '#').repeat(Math.abs(offset));
    const degree = (i + (key.minor ? 5 : 0)) % 7;
    const quality = ['', 'm', 'm', '', '', 'm', 'dim'][degree];
    return {pc, note, quality, number:degree+1, chord:note+quality};
  });
}

function numberedChord(symbol,key,roman=false) {
  const m = /^([A-G][#b]?)([^/]*?)(?:\/([A-G][#b]?))?$/.exec(symbol.replaceAll('♭','b').replaceAll('♯','#'));
  if (!m || !key || !/^(?:maj|min|dim|aug|sus|add|no|omit|alt|M|m|[0-9b#°ø()+Δ-])*$/i.test(m[2])) return symbol;
  function degree(note,asRoman=false) {
    const pc=NOTE_MAP[note.toUpperCase()];
    if (pc==null) return note;
    const pos=(pc-key.base+12)%12;
    const digit=['1','♭2','2','♭3','3','4','♯4','5','♭6','6','♭7','7'][pos];
    return asRoman ? digit.replace(/\d/,d=>['I','II','III','IV','V','VI','VII'][+d-1]) : digit;
  }
  let root=degree(m[1],roman), quality=m[2];
  if(roman && /^(m(?!aj)|dim|°|ø|-)/.test(quality)){
    root=root.toLowerCase();
    quality=quality.replace(/^(min|m|-)/,'').replace(/^dim/,'°');
  }
  // Superscript extensions distinguish e.g. degree 1 with a seventh from 17.
  return root+quality.replace(/\d/g,d=>'⁰¹²³⁴⁵⁶⁷⁸⁹'[+d])+(m[3]?'/'+degree(m[3]):'');
}

export { numberKey, numberedChord, scaleDegrees };
