import { chartChord, chordIntervals, chartShapes } from './guitar.js';

const qualities = {
  '':'major', m:'minor', dim:'diminished', aug:'augmented', 5:'power chord',
  sus2:'suspended second', sus4:'suspended fourth', 6:'major sixth', m6:'minor sixth',
  7:'dominant seventh', m7:'minor seventh', maj7:'major seventh', mMaj7:'minor major seventh',
  dim7:'diminished seventh', m7b5:'half-diminished seventh', '7sus4':'dominant seventh suspended fourth',
  '7sus2':'dominant seventh suspended second', add9:'added ninth', madd9:'minor added ninth',
  9:'dominant ninth', m9:'minor ninth', maj9:'major ninth', '7b9':'seventh flat nine',
  '7#9':'seventh sharp nine', '6/9':'sixth added ninth'
};
const degrees = [
  ['Root','1'], ['Flat ninth','♭9'], ['Major second','2'], ['Minor third','♭3'],
  ['Major third','3'], ['Perfect fourth','4'], ['Diminished fifth','♭5'],
  ['Perfect fifth','5'], ['Augmented fifth','♯5'], ['Major sixth','6'],
  ['Minor seventh','♭7'], ['Major seventh','7']
];

function describeInterval(quality, semitones, index) {
  if (semitones === undefined) return ['Added bass','Bass'];
  if (quality === 'dim7' && semitones === 9) return ['Diminished seventh','♭♭7'];
  if (quality === '7#9' && index === 4) return ['Sharp ninth','♯9'];
  if (semitones === 2 && quality.endsWith('9')) return ['Major ninth','9'];
  return degrees[semitones];
}

// Run only on selection. Inversions can have the same tones but different basses.
export function describeChord(symbol) {
  const info = chartChord(symbol);
  if (!info) return null;
  const { notes, quality } = info;
  const intervals = chordIntervals.get(quality);
  const slash = symbol.match(/\/([A-G][#b]?)$/);
  const name = notes[0] + ' ' + (qualities[quality] ?? quality) + (slash ? ' over ' + slash[1] : '');
  const rows = notes.map((note, i) => {
    const [label, degree] = describeInterval(quality, intervals[i], i);
    return {note, label, degree};
  });
  return { info, name, rows, shapes: chartShapes(info) };
}
