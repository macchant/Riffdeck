import test from 'node:test';
import assert from 'node:assert/strict';
import { chartLine, chordParts, transposeChord, spellingFor, isSectionTag } from '../js/music/chords.js';
import { numberKey, numberedChord } from '../js/music/nashville.js';
import { normalizeSong, parseChordPro } from '../js/data/format.js';
import { buildChordIndex } from '../js/music/chord-index.js';

test('quality, bass, aliases and labels', () => {
  for (const label of ['Capo 2','Bridge','Chorus','End','Guitar Solo','Break','N.C.','D.S.','Fret 2']) {
    assert.equal(chordParts(label),null);
    assert.equal(transposeChord(label,3),label);
  }
  assert.equal(transposeChord('D/F♯',1,true),'Eb/G');
  assert.equal(transposeChord('B♭6/9/D',2),'C6/9/E');
  assert.equal(transposeChord('C#mMaj7/G#',-1),'CmMaj7/G');
  assert.equal(numberedChord('G6/9/B',numberKey('C')),'5⁶/⁹/7');
});

test('metadata, comments, section offsets and unknown directives survive import', () => {
  const source = '{t: Test}\r\n{artist: Band}\r\n{key: G}\r\n{tempo: 102}\r\n{soc:Hook}\r\n{c: [C] rest}\r\n{D/F#}line\r\n{eoc}\r\n{custom: [G]}';
  const parsed = parseChordPro(source,true);
  const song = Object.freeze(normalizeSong({id:'demo',content:source}));
  assert.equal(song.title,'Test');
  assert.equal(song.bpm,102);
  assert.equal(song.key,'G');
  assert.equal(song.content,parsed.content);
  assert.equal(chartLine('{c: [C] rest}').note,'[C] rest');
  assert.equal(parseChordPro('{start_of_verse}').content,'{start_of_verse}');
  assert.equal(chartLine('{C}').line,'[C]');
  assert.equal(parseChordPro('{Verse 1}').content,'[Verse 1]');
  assert.equal(chartLine('{start_of_bridge}').section,'Bridge');
  const index=buildChordIndex([song],{mode:'played',transposeById:{demo:1}});
  assert.equal(index.entries.size,1);
  const hit=[...index.entries.values()][0].uses.get('demo')[0];
  assert.deepEqual([hit.section, hit.sectionLine, hit.lineIndex, hit.displayedSymbol],['Hook',0,2,'Eb/G']);
  assert.deepEqual(normalizeSong(song),song);
});

test('borrowed chords, slash bass and section aliases', () => {
  for (const [key,steps,chord,expected] of [
    ['C',7,'Eb','Bb'], ['C',7,'Ab','Eb'], ['E',-2,'C','Bb'],
    ['G',3,'G/B','Bb/D'], ['',5,'F','Bb'], ['Db',12,'Gb','Gb']
  ]) assert.equal(transposeChord(chord,steps,spellingFor({key},steps)),expected);
  for (const label of ['Coda','Ending','Reff 2','Bait','\u30b5\u30d3','\ud6c4\ub834']) {
    assert(isSectionTag(label));
    assert.equal(transposeChord(label,7),label);
  }
});
