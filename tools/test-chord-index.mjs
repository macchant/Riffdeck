import test from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { identifyChord, buildChordIndex, searchChordIndex } from '../js/music/chord-index.js';
import { chordIntervals } from '../js/music/guitar.js';
import { describeChord } from '../js/music/chord-details.js';

const songs = Object.freeze([
  { id:'a', key:'G', content:'[Intro]\n[Cmaj7]one [CM7]two\n\n[Verse 1]\n[D/F#] [Cmaj7]' },
  { id:'b', key:'C', content:'[Chorus]\n[CΔ7] [C7] [Cm7] [C13] [N.C.]' },
  { id:'c', key:'D', content:'[Dmaj7]\n[Bridge]\n[A#] [Bb] [C6/9]' }
].map(Object.freeze));
const transposeById = Object.freeze({a:2,c:-2});
const played = Object.freeze({mode:'played', transposeById});
const single = content => buildChordIndex([{id:'one',content}]);
const entry = (index, symbol) => index.entries.get(identifyChord(symbol).id);
const symbols = (index, query, sort) => searchChordIndex(index,query,{sort}).map(e=>e.symbol);

test('identity uses root, quality and bass, preserving major/minor case', () => {
  const major = {id:'0:maj7:0',rootPc:0,quality:'maj7',bassPc:0};
  for (const s of ['Cmaj7',' CM7 ','CΔ7']) assert.deepEqual(identifyChord(s),major);
  assert.equal(identifyChord('C').id,'0::0');
  assert.equal(identifyChord('Cm7').id,'0:m7:0');
  assert.equal(identifyChord('C7').id,'0:7:0');
  assert.equal(identifyChord('C6/9').id,'0:6/9:0');
  assert.equal(identifyChord('D/F♯').id,'2::6');
  assert.notEqual(identifyChord('D').id,identifyChord('D/F#').id);
  assert.deepEqual(identifyChord('A♯'),identifyChord('B♭'));
  for (const value of [null,undefined,7,{},'', '0:maj7:0','C13','N.C.','H7','<a>']) {
    assert.equal(identifyChord(value),null);
  }
});

test('all qualities supported by the existing parser are indexed', () => {
  const names = [...chordIntervals.keys()].map(quality=>'C'+quality);
  const index = single(names.map(name=>'['+name+']').join(''));
  assert.deepEqual([...index.entries.values()].map(e=>e.symbol),names);
  assert.deepEqual(index.unknown,[]);
});

test('explorer distinguishes extensions, slash bass and unsupported symbols', () => {
  const formula = symbol => describeChord(symbol).rows.map(row=>row.degree);
  assert.deepEqual(formula('C6/9'),['1','3','5','6','9']);
  assert.deepEqual(formula('Cdim7'),['1','♭3','♭5','♭♭7']);
  assert.deepEqual(formula('F#7#9'),['1','3','5','♭7','♯9']);
  assert.deepEqual(formula('D/F#'),['1','3','5']);
  assert.deepEqual(formula('C/F#'),['1','3','5','Bass']);
  assert.equal(describeChord('C13'),null);
});

test('original mode counts songs separately from hits and preserves ordered aliases', () => {
  const index = buildChordIndex(songs,{transposeById});
  assert.equal(index.mode,'original');
  const c = index.entries.get('0:maj7:0');
  assert.equal(c.symbol,'Cmaj7');
  assert.deepEqual(c.aliases,['Cmaj7','CM7','CΔ7']);
  assert.equal(c.songCount,2);
  assert.equal(c.occurrenceCount,4);
  assert.deepEqual([...c.uses.keys()],['a','b']);
  assert.deepEqual(c.uses.get('a').map(h=>[h.lineIndex,h.tokenIndex,h.sectionLine,h.section]),
    [[1,0,0,'Intro'],[1,1,0,'Intro'],[4,1,3,'Verse 1']]);
  assert.deepEqual(c.uses.get('b')[0],{songId:'b',lineIndex:1,tokenIndex:0,sectionLine:0,
    section:'Chorus',originalSymbol:'CΔ7',displayedSymbol:'CΔ7',offset:0});
  const bb = entry(index,'Bb');
  assert.equal(bb.symbol,'A#');
  assert.deepEqual(bb.aliases,['A#','Bb']);
  assert.equal(bb.songCount,1);
  assert.equal(bb.occurrenceCount,2);
  assert.equal(entry(index,'C6/9').songCount,1);
  assert.equal(entry(index,'C'),undefined);
  assert.deepEqual(index.unknown,[{songId:'b',lineIndex:1,tokenIndex:3,sectionLine:0,
    section:'Chorus',originalSymbol:'C13',displayedSymbol:'C13',offset:0}]);
});

test('played mode transposes slash bass and roots, retaining original positions', () => {
  const index = buildChordIndex(songs,played);
  assert.equal(index.mode,'played');
  const c = entry(index,'Cmaj7');
  assert.deepEqual([...c.uses.keys()],['b','c']);
  assert.equal(c.occurrenceCount,2);
  assert.deepEqual(c.aliases,['CΔ7','Cmaj7']);
  assert.deepEqual(c.uses.get('c')[0],{songId:'c',lineIndex:0,tokenIndex:0,sectionLine:-1,
    section:'Start',originalSymbol:'Dmaj7',displayedSymbol:'Cmaj7',offset:-2});
  assert.equal(entry(index,'Dmaj7').uses.get('a').length,3);
  assert.deepEqual(entry(index,'Dmaj7').aliases,['Dmaj7','DM7']);
  assert.deepEqual(entry(index,'E/G#').uses.get('a')[0],{songId:'a',lineIndex:4,
    tokenIndex:0,sectionLine:3,section:'Verse 1',originalSymbol:'D/F#',displayedSymbol:'E/G#',offset:2});
  assert.deepEqual(symbols(index,'D/F#'),[]);
  assert.equal(entry(index,'Bb'),undefined);
  assert.equal(entry(index,'Ab').occurrenceCount,2);
});

test('counts all closed tokens per line, including inline headings and ignored tokens', () => {
  const index = single('[] [NC] [ C ] text\r\n\r\n[ Verse 1 ][N.C.][C] x [Bridge][C]\r\n'+
    '[Bridge][Capo 2][C][broken\r\n[[G] [C');
  assert.deepEqual(entry(index,'C').uses.get('one').map(h=>
    [h.lineIndex,h.tokenIndex,h.sectionLine,h.section]),[
      [0,2,-1,'Start'],[2,2,2,'Verse 1'],[2,4,2,'Bridge'],[3,2,3,'Bridge']]);
  assert.equal(entry(index,'G').uses.get('one')[0].tokenIndex,0);
  assert.deepEqual(index.unknown,[]);
});

test('Unicode symbols retain their source spelling and follow the new key for flats', () => {
  const raw=[{id:'x',key:'G',content:'[A♯] [B♭] [D/F♯] [C13]'}];
  const original=entry(buildChordIndex(raw),'Bb');
  assert.deepEqual(original.aliases,['A#','Bb']);
  assert.equal(original.uses.get('x')[0].originalSymbol,'A♯');
  const shifted=buildChordIndex(raw,{mode:'played',transposeById:{x:1}});
  assert.equal(entry(shifted,'Eb/G').symbol,'Eb/G');
  assert.deepEqual(shifted.unknown.map(h=>[h.originalSymbol,h.displayedSymbol,h.offset]),
    [['C13','Db13',1]]);
});

test('ignore non-chord annotations, HTML-like tags, and unclosed brackets', () => {
  const index=single('[<img src=x>][<b>Verse</b>][Guitar][Capo 2][N.C.][NC][C7alt][C][F#maj11][G');
  assert.deepEqual(index.unknown.map(h=>[h.originalSymbol,h.tokenIndex]),[['C7alt',6],['F#maj11',8]]);
  assert.deepEqual(symbols(index),['C']);
  const hit=entry(index,'C').uses.get('one')[0];
  assert.equal(hit.tokenIndex,7);
  assert.equal(hit.section,'Start');
});

test('repeated symbols keep the spelling of each song and each offset', () => {
  const batch = [
    {id:'sharp', key:'Ab', content:'[D] [D]'},
    {id:'sameTarget', key:'F#', content:'[D]'},
    {id:'flat', key:'G', content:'[D]'},
    {id:'flat2', key:'G', content:'[D]'},
    {id:'plain', key:'G', content:'[D]'}
  ];
  const index = buildChordIndex(batch, {
    mode:'played', transposeById:{sharp:1, sameTarget:1, flat:1, flat2:1}
  });
  const shifted=entry(index,'Eb');
  assert.deepEqual(shifted.aliases,['D#','Eb']);
  assert.equal(shifted.uses.get('sharp')[1].displayedSymbol,'D#');
  assert.equal(shifted.uses.get('sameTarget')[0].displayedSymbol,'Eb');
  assert.equal(shifted.uses.get('flat2')[0].displayedSymbol,'Eb');
  assert.deepEqual([...entry(index,'D').uses.keys()],['plain']);
});

test('transpose keeps every quality and moves both root and bass across octaves', () => {
  const qualities=[...chordIntervals.keys()];
  const content=qualities.map(q=>'[D'+q+'/F#]').join(' ');
  for (let steps=-12;steps<=12;steps++) {
    const index=buildChordIndex([{id:'x',key:'D',content}],{
      mode:'played', transposeById:{x:steps}
    });
    const ids=qualities.map(q=>[(2+steps+12)%12,q,(6+steps+12)%12].join(':'));
    assert.deepEqual([...index.entries.keys()],ids);
    assert.deepEqual(index.unknown,[]);
  }
});

test('empty and invalid inputs, duplicate IDs and invalid modes', () => {
  for(const value of [undefined,null,{},[],[null,3,{}, {id:'',content:'[C]'},
    {id:1,content:'[C]'},{id:'x',content:1},{id:'y',content:'  '}]]){
    assert.deepEqual(buildChordIndex(value),{mode:'original',entries:new Map(),unknown:[]});
  }
  const index=buildChordIndex([{id:'x',key:5,content:'[C]'},{id:'x',content:'[D]'}],
    {mode:'played',transposeById:{x:1}});
  assert.deepEqual(symbols(index),['C#']);
  assert.throws(()=>buildChordIndex([],{mode:'invalid'}),RangeError);
  assert.throws(()=>searchChordIndex(index,'',{sort:'invalid'}),RangeError);
});

test('only own, finite integer offsets are used, including special string IDs', () => {
  const offsets={
    __proto__: {inherited:5},
    ['__proto__']:2, fraction:1.25, nan:NaN, infinity:Infinity, string:'3'
  };
  assert.ok(Object.hasOwn(offsets,'__proto__'));
  assert.ok(!Object.hasOwn(offsets,'inherited'));
  const ids=['__proto__','inherited','constructor','fraction','nan','infinity','string'];
  const raw=ids.map(id=>({id,content:'[C]'}));
  const index=buildChordIndex(raw,{mode:'played',transposeById:offsets});
  assert.deepEqual([...entry(index,'D').uses.keys()],['__proto__']);
  assert.deepEqual([...entry(index,'C').uses.keys()],ids.slice(1));
  assert.equal(entry(buildChordIndex(raw,{mode:'played',transposeById:null}),'C').songCount,ids.length);
});

test('search prioritizes exact and enharmonic matches, then sorts without mutation', () => {
  const index=buildChordIndex([
    {id:'a',content:'[C] [Cmaj7] [Cm7] [C7] [C7] [A#] [Fmaj7]'},
    {id:'b',content:'[Cm7] [Fmaj7]'}
  ]);
  const before=structuredClone(index);
  assert.deepEqual(symbols(index,'b♭'),['A#']);
  assert.deepEqual(symbols(index,'C'),['C','Cm7','C7','Cmaj7']);
  assert.deepEqual(symbols(index,'CM7'),['Cmaj7']);
  assert.deepEqual(symbols(index,'cm7'),['Cm7']);
  assert.deepEqual(symbols(index,'maj7'),['Fmaj7','Cmaj7']);
  assert.deepEqual(symbols(index,'maj7','name'),['Cmaj7','Fmaj7']);
  assert.deepEqual(symbols(index,''),['Cm7','Fmaj7','A#','C','C7','Cmaj7']);
  assert.deepEqual(symbols(index,'','name'),['A#','C','C7','Cm7','Cmaj7','Fmaj7']);
  assert.deepEqual(symbols(index,'C13'),[]);
  assert.deepEqual(index,before);
  assert.deepEqual(symbols(single('[Cm7][CM7]'),'maj7'),['CM7']);
});

test('separate workspaces with overlapping IDs and frozen inputs never share state', () => {
  const a=buildChordIndex(songs,played);
  const b=buildChordIndex([{id:'a',content:'[Em]'}]);
  assert.deepEqual(symbols(b),['Em']);
  assert.deepEqual(symbols(a,'Em'),[]);
  assert.deepEqual(a,buildChordIndex(songs,played));
  assert.deepEqual(symbols(single('[C]'),'D'),[]);
  assert.equal(songs[0].key,'G');
});

test('reads each chart once and keeps only hit metadata', () => {
  let reads=0;
  const index=buildChordIndex([{id:'x',get content(){reads++;return 'text [C]words [G]words'}}]);
  assert.equal(reads,1);
  const e=entry(index,'C');
  assert.deepEqual(Object.keys(e).sort(),['aliases','bassPc','id','occurrenceCount','quality',
    'rootPc','songCount','symbol','uses']);
  assert.deepEqual(Object.keys(e.uses.get('x')[0]).sort(),['displayedSymbol','lineIndex','offset',
    'originalSymbol','section','sectionLine','songId','tokenIndex']);
});

test('benchmark: 1,000 synthetic charts with 80 chord tokens each', t => {
  const content='[Cmaj7][CM7][D/F#][Bb][A#][G7][C6/9][Am7]\n'.repeat(10);
  const batch=Array.from({length:1000},(_,i)=>({id:String(i),key:'G',content}));
  const start=performance.now();
  const index=buildChordIndex(batch);
  const elapsed=performance.now()-start;
  const hits=[...index.entries.values()].reduce((n,e)=>n+e.occurrenceCount,0);
  t.diagnostic(hits+' hits, '+index.entries.size+' unique chords in '+elapsed.toFixed(1)+' ms');
  assert.equal(hits,80000);
  assert.equal(index.entries.size,6);
  assert.equal(entry(index,'Cmaj7').songCount,1000);
  assert.equal(entry(index,'Bb').occurrenceCount,20000);
  assert.equal(index.unknown.length,0);
});
