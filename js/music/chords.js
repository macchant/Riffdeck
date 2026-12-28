
// TRANSPOSE + CHORD RENDERING
const SHARP_NOTES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const FLAT_NOTES  = ['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
const NOTE_MAP = {
  'B#':0,'CB':11,'E#':5,'FB':4,'C':0,'C#':1,'DB':1,'D':2,'D#':3,'EB':3,'E':4,
  'F':5,'F#':6,'GB':6,'G':7,'G#':8,'AB':8,'A':9,'A#':10,'BB':10,'B':11
};
const SECTION_KEYWORDS = ['intro','verse','chorus','pre-chorus','pre chorus','bridge','solo','outro','instrumental','interlude','refrain','tag','break','hook','riff','coda','ending','reff','bait','refrein','turnaround','vamp','\u30b5\u30d3','\ud6c4\ub834'];

function shouldUseFlats(song, steps) {
  if (!song || !song.key) return false;
  const m = song.key.trim().replace("♭","b").replace("♯","#").match(/^([A-G][#b]?)(m?)/i);
  if (!m) return false;
  const idx = NOTE_MAP[m[1].toUpperCase()];
  if (idx === undefined) return m[1].includes('b');
  const n = ((idx + steps) % 12 + 12) % 12;
  const minor = numberKey(song.key)?.minor ?? (m[2].toLowerCase() === 'm');
  const flatRoots = minor ? [0, 2, 3, 5, 7, 10] : [1, 3, 5, 6, 8, 10];
  return flatRoots.includes(n);
}

const letters = 'CDEFGAB';
// Keep the written interval from the tonic, including borrowed chords and bass notes.
export function spellingFor(song, steps) {
  const key = typeof song?.key === 'string' ? song.key.trim() : '';
  const flats = shouldUseFlats({key}, steps);
  const interval = ((steps % 12) + 12) % 12;
  // Without a key, semitone steps and tritones have no clear letter distance.
  if (!numberKey(key)) return { flats, shift:[0,null,1,2,2,3,null,4,5,5,6,null][interval] };
  const tonic = key.replace('\u266d','b').replace('\u266f','#').match(/^[A-G][#b]?/i)[0];
  const target = transposeNote(tonic, steps, flats);
  return { flats, shift:(letters.indexOf(target[0]) - letters.indexOf(tonic[0].toUpperCase()) + 7) % 7 };
}

function transposeNote(note, steps, useFlats = false) {
  if (!note) return '';
  const idx = NOTE_MAP[note.toUpperCase()];
  if (idx === undefined) return note;
  let n = (idx + steps) % 12;
  if (n < 0) n += 12;
  if (useFlats?.shift != null) {
    const letter = letters[(letters.indexOf(note[0]) + useFlats.shift) % 7];
    const delta = (n - NOTE_MAP[letter] + 12) % 12;
    if (delta === 0 || delta === 1 || delta === 11) return letter + (delta === 1 ? '#' : delta ? 'b' : '');
    // Avoid double accidentals in performance charts.
  }
  return ((useFlats?.flats ?? useFlats) ? FLAT_NOTES : SHARP_NOTES)[n];
}
// One grammar for the chart, Nashville, fretboard and chord index.
// A numeric slash (6/9) belongs to the quality. Only a note is a bass.
export function chordParts(symbol) {
  if (typeof symbol !== 'string') return null;
  const normalized = symbol.trim().replaceAll('♭','b').replaceAll('♯','#');
  const match = /^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/.exec(normalized);
  if (!match || !/^(?:maj|Maj|min|dim|aug|sus|add|no|omit|alt|dom|[Mm]|6\/9|[0-9b#°ø(),+Δ−-])*$/.test(match[2])) return null;
  return match;
}

function transposeChord(chord, steps, useFlats = spellingFor(null, steps)) {
  if (!steps || steps % 12 === 0) return chord;
  const parts = chordParts(chord);
  if (!parts) return chord;
  const [, root, quality, bass] = parts;
  return transposeNote(root, steps, useFlats) + quality +
    (bass ? '/' + transposeNote(bass, steps, useFlats) : '');
}

export function chartLine(raw) {
  const text = raw.trim();
  const directive = /^\{([\w-]+)(?:\s*:\s*(.*))?\}$/i.exec(text);
  if (directive && !chordParts(text.slice(1,-1))) {
    const name = directive[1].toLowerCase(), value = directive[2] || '';
    const section = /^(?:start_of_(verse|chorus|bridge|tab|grid)|so([vcbtg]))$/.exec(name);
    if (section) {
      const label = section[1] || ({v:'verse',c:'chorus',b:'bridge',t:'tab',g:'grid'})[section[2]];
      return {section: value || label[0].toUpperCase()+label.slice(1)};
    }
    if (/^(?:end_of_(verse|chorus|bridge|tab|grid)|eo[vcbtg])$/.test(name)) return {end:true};
    if (/^(?:comment|comment_italic|comment_box|c|ci|cb)$/.test(name)) return {note:value};
    if (directive[2] === undefined && isSectionTag(directive[1])) return {section:directive[1]};
    return {note:text};
  }
  if (/^#(?:\s|$)/.test(text)) return {note:text};
  return {line:raw.replace(/\{([^{}\n]+)\}/g,(all,token)=>isChartToken(token)?'['+token+']':all)};
}

export function isChartToken(text) {
  return chordParts(text) || (!/[:_]/.test(text) && isSectionTag(text));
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
