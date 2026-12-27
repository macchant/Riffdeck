
// TRANSPOSE + CHORD RENDERING
const SHARP_NOTES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const FLAT_NOTES  = ['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
const NOTE_MAP = {
  'B#':0,'CB':11,'E#':5,'FB':4,'C':0,'C#':1,'DB':1,'D':2,'D#':3,'EB':3,'E':4,
  'F':5,'F#':6,'GB':6,'G':7,'G#':8,'AB':8,'A':9,'A#':10,'BB':10,'B':11
};
const SECTION_KEYWORDS = ['intro','verse','chorus','pre-chorus','pre chorus','bridge','solo','outro','instrumental','interlude','refrain','tag','break','hook'];

function shouldUseFlats(song, steps) {
  if (!song || !song.key) return false;
  const m = song.key.trim().match(/^([A-G][#b]?)(m?)/i);
  if (!m) return false;
  const idx = NOTE_MAP[m[1].toUpperCase()];
  if (idx === undefined) return m[1].includes('b');
  const n = ((idx + steps) % 12 + 12) % 12;
  const minor = numberKey(song.key)?.minor ?? (m[2].toLowerCase() === 'm');
  const flatRoots = minor ? [0, 2, 3, 5, 7, 10] : [1, 3, 5, 6, 8, 10];
  return flatRoots.includes(n);
}

function transposeNote(note, steps, useFlats = false) {
  if (!note) return '';
  const idx = NOTE_MAP[note.toUpperCase()];
  if (idx === undefined) return note;
  let n = (idx + steps) % 12;
  if (n < 0) n += 12;
  return (useFlats ? FLAT_NOTES : SHARP_NOTES)[n];
}
function transposeChord(chord, steps, useFlats = false) {
  if (!steps) return chord;
  const m = chord.replaceAll('♭','b').replaceAll('♯','#').match(/^([A-G][#b]?)(.*)$/i);
  if (!m) return chord;
  let root = transposeNote(m[1], steps, useFlats);
  let mod = m[2] || '';
  mod = mod.replace(/\/([A-G][#b]?)$/i, (_,bass)=>'/'+transposeNote(bass,steps,useFlats));
  return root + mod;
}

function isSectionTag(text) {
  const t = text.toLowerCase();
  return SECTION_KEYWORDS.some((s) => t.includes(s));
}

/**
 * Tokenize a single line of ChordPro into syllable groups.
 * A "syllable" is a (chord, lyric) pair where the chord (if any) sits above
 * its lyric chunk. Word boundaries are split into separate tokens so that
 * long lines wrap at word boundaries (not mid-word).
 */
function tokenizeLine(line) {
  const tokens = [];
  let currentChord = '';
  let buffer = '';
  let i = 0;

  const flush = () => {
    if (buffer || currentChord) {
      tokens.push({ chord: currentChord, lyric: buffer });
      currentChord = '';
      buffer = '';
    }
  };

  while (i < line.length) {
    const ch = line[i];
    if (ch === '[') {
      flush();
      const close = line.indexOf(']', i);
      if (close === -1) { buffer += line.slice(i); break; }
      currentChord = line.slice(i + 1, close);
      i = close + 1;
    } else if (ch === ' ') {
      buffer += ch;
      flush();
      i++;
    } else {
      buffer += ch;
      i++;
    }
  }
  flush();
  return tokens;
}

// Nashville uses a major reference scale, including the relative major for minor songs.
function numberKey(key) {
  const m = /^([A-G][#b]?)\s*(major|maj|minor|min|m)?$/i.exec((key||'').trim().replace('♭','b').replace('♯','#'));
  if (!m) return null;
  const root = NOTE_MAP[m[1].toUpperCase()];
  if (root == null) return null;
  const minor = /^(m|min|minor)$/i.test(m[2]||'') && m[2] !== 'M';
  return {base:(root+(minor?3:0))%12,minor};
}

export { numberKey, FLAT_NOTES, NOTE_MAP, SHARP_NOTES, isSectionTag, shouldUseFlats, tokenizeLine, transposeChord };
