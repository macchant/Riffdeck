import { $, dom } from '../core/dom.js';
import { currentSong, savePrefs, state } from '../core/state.js';
import { categoriesOf, escHtml } from '../core/utils.js';
import { chartLine, chordParts, isSectionTag, shouldUseFlats, tokenizeLine, transposeChord } from '../music/chords.js';
import { numberKey, numberedChord, scaleDegrees } from '../music/nashville.js';
import { captureLine, restoreLine } from '../player/position.js';

function chordButton(original,chord) {
  const label=chordMarkup(original,chord);
  if (!chordParts(chord)) return '<span class="syl-chord">'+label+'</span>';
  const safe=escHtml(chord);
  return '<button type="button" class="syl-chord" data-guitar="'+safe+'" aria-haspopup="dialog" title="Guitar positions · '+safe+'">'+label+'</button>';
}
function chordMarkup(original,chord) {
  if(!chord) return '';
  const mode=$('notation').value, key=numberKey(currentSong()?.key);
  const normal=escHtml(chord);
  if(!key || mode==='chords') return normal;
  const number=numberedChord(original,key,mode==='roman');
  if(number===original) return normal;
  return mode==='both' ? '<span class="degree">'+escHtml(number)+'</span>'+normal.replace(/^([A-G])b/,'$1♭') : escHtml(number);
}
function displayedKey(song, steps = state.transpose) {
  const name = (song.key || '').trim().replace('♭','b').replace('♯','#');
  return name.replace(/^[A-G][#b]?/i, root =>
    transposeChord(root, steps, shouldUseFlats(song, steps)));
}
function updateNotation(song) {
  const key=numberKey(song.key), select=$('notation');
  select.value=key?state.prefs.notation||'chords':'chords';
  select.disabled=!key;
  const base = key && scaleDegrees(displayedKey(song)).find(d=>d.number===1).note;
  $('number-note').textContent=!key ? 'Edit song to set key' : select.value==='chords' ? '' :
    '1 = '+base+(key.minor?' · minor 6m':'');
  dom.uiTabs.classList.toggle('dual',select.value==='both');
}
$('notation').onchange=async e=>{
  const song=currentSong(); if(!song) return;
  const anchor = captureLine();
  state.prefs.notation=e.target.value;savePrefs();updateNotation(song);
  await displayLyrics(song,shouldUseFlats(song,state.transpose));
  if(song===currentSong()) restoreLine(anchor);
};
function renderChartLine(line, useFlats = false) {
  // Empty line
  if (!line.trim()) return '<div class="line empty"></div>';

  // Whole-line section tag, e.g. "[Chorus]" or "[Verse 1]"
  const m = line.trim().match(/^\[([^\]]+)\]$/);
  if (m && isSectionTag(m[1])) {
    const label = m[1];
    const kind = /chorus|hook|refrain/i.test(label) ? 'chorus' : (/bridge|solo/i.test(label) ? 'bridge' : '');
    return `<div class="section"${kind ? ` data-kind="${kind}"` : ''}>${escHtml(label)}</div>`;
  }

  const tokens = tokenizeLine(line);
  const hasChord = tokens.some((t) => t.chord);

  // No chords on this line — render as plain lyric (no wasted chord row)
  if (!hasChord) {
    return `<div class="line lyric-only">${escHtml(line)}</div>`;
  }

  let html = '<div class="line">';
  for (const t of tokens) {
    if (t.chord && isSectionTag(t.chord)) {
      html += `<span class="section-inline">${escHtml(t.chord)}</span>`;
      if (t.lyric) {
        html += `<span class="syl"><span class="syl-chord"></span><span class="syl-lyric">${escHtml(t.lyric)}</span></span>`;
      }
      continue;
    }
    const chord = t.chord ? transposeChord(t.chord, state.transpose, useFlats) : '';
    html += `<span class="syl">${chordButton(t.chord,chord)}<span class="syl-lyric">${escHtml(t.lyric || ' ')}</span></span>`;
  }
  html += '</div>';
  return html;
}

const nativeLyrics = /[ぁ-ヿ一-龯々가-힣]/;
const lyricText = line => line.replace(/\[[^\]]+\]/g, '');
const hasWords = line => /[\p{L}\p{N}]/u.test(lyricText(line));
function lyricLanguage(song) {
  if (['ja','ko'].includes(song.language)) return song.language;
  const tags = categoriesOf(song.categories);
  if (tags.includes('Korean') || /[가-힣]/.test(song.content)) return 'ko';
  if (tags.includes('Japanese') || /[ぁ-ヿ]/.test(song.content)) return 'ja';
  return song.originalLyrics || song.romanization ? 'auto' : '';
}

let jpDictionary;
const scriptLoads = new Map();
function loadReadingScript(name) {
  if (!scriptLoads.has(name)) scriptLoads.set(name, new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = './vendor/' + name + '.js';
    script.onload = resolve;
    script.onerror = () => { scriptLoads.delete(name); reject(new Error('Reading data unavailable')); };
    document.head.append(script);
  }));
  return scriptLoads.get(name);
}
async function prepareReadings(text) {
  const tasks = [loadReadingScript('latin')];
  if (/[一-龯]/.test(text) && !jpDictionary) tasks.push(loadReadingScript('jp-readings'));
  await Promise.all(tasks);
  if (window.jpReadings && !jpDictionary) {
    jpDictionary = new Map(window.jpReadings.split('\n').map(pair => pair.split(' ')));
    delete window.jpReadings;
  }
}

function japaneseReading(text) {
  // Longest matching IPADIC stem. Keep unknown characters intact for correction.
  let kana = '';
  let matched = false;
  for (let i = 0; i < text.length;) {
    let end = Math.min(i + 12, text.length);
    while (end > i && !jpDictionary?.has(text.slice(i,end))) end--;
    if (end > i) {
      if (kana && /[一-龯]/.test(text[i])) kana += ' ';
      kana += jpDictionary.get(text.slice(i,end));
      matched = true;
      i = end;
    } else {
      const char = text[i++];
      const boundary = i === text.length || /[一-龯]/.test(text[i]);
      const particle = matched && boundary && 'はをにへとのがもで'.includes(char);
      if (particle) kana += ' ';
      if ((particle || (i > 1 && boundary)) && char === 'は') kana += 'わ';
      else if (particle && char === 'へ') kana += 'え';
      else kana += char;
    }
  }
  return window.RiffLatin.toRomaji(kana).toLowerCase();
}
function autoReading(line) {
  return line.normalize('NFC').replace(/([ぁ-ヿ一-龯々])(?=\[[^\]]+\][ぁ-ヿ一-龯々])/g, '$1 ').replace(/\[[^\]]+\]|[가-힣]+|[ぁ-ヿ一-龯々]+/g, word => {
    if (word.startsWith('[')) return word;
    return /[가-힣]/.test(word) ? window.RiffLatin.romanize(word) : japaneseReading(word);
  });
}

// The chart owns all chords. Manual lines can mark chord changes with | or matching [chords].
function pairLine(base, other) {
  const pieces = base.split(/(\[[^\]]+\])/g);
  const slots = [];
  for (let i=0; i<pieces.length; i+=2) if (pieces[i].trim()) slots.push(i);
  const explicit = other.split(/\||\[[^\]]+\]/g).filter(s => s.trim());
  if (!slots.length || !explicit.length) return base;
  const text = explicit.join(' ');
  const units = /\s/.test(text.trim()) && text.trim().split(/\s+/).length >= slots.length
    ? text.trim().match(/\S+\s*/g) : Array.from(text);
  slots.forEach((slot,i) => {
    pieces[slot] = explicit.length === slots.length ? explicit[i] :
      units.slice(Math.round(i*units.length/slots.length), Math.round((i+1)*units.length/slots.length)).join('');
  });
  return pieces.join('');
}

function companionLines(value) {
  return typeof value === 'string' ? value.split(/\r?\n/).filter(line => hasWords(line) || line.trim() === '-') : [];
}

let renderSequence = 0;
async function displayLyrics(song, useFlats) {
  const sequence = ++renderSequence;
  const box = $('lyrics-tools');
  const note = $('lyrics-note');
  const content = song.content || '';
  const rows = content.split('\n').map(chartLine);
  const lines = rows.map(row => row.line || '');
  // Keep one element per source line for scroll anchors and Library jumps.
  function renderRow(line, i) {
    const row = rows[i];
    if (row.end) return '<div aria-hidden="true"></div>';
    if (row.section) return '<div class="section">'+escHtml(row.section)+'</div>';
    if (row.note !== undefined) return '<div class="chart-note">'+escHtml(row.note)+'</div>';
    return renderChartLine(line, useFlats);
  }
  const language = lyricLanguage(song);
  box.hidden = !language;
  dom.uiTabs.classList.toggle('multilingual', !!language);
  const originalBase = nativeLyrics.test(lyricText(lines.join('\n')));
  const manual = companionLines(originalBase ? song.romanization : song.originalLyrics);
  const missing = !originalBase && !manual.length;
  const mode = !language ? 'original' : missing ? 'romanization' : state.prefs.lyricsMode || 'original';
  for (const btn of box.querySelectorAll('[data-lyrics]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.lyrics === mode));
    btn.disabled = missing && btn.dataset.lyrics !== 'romanization';
  }
  note.textContent = missing ? 'Add original lyrics in Edit song' : '';
  const plain = () => lines.map(renderRow).join('');
  if (!language || missing || (originalBase && mode === 'original') || (!originalBase && mode === 'romanization')) {
    dom.uiTabs.innerHTML = plain();
    return;
  }
  const needAuto = originalBase && (manual.length < lines.filter(hasWords).length || manual.some(l => l.trim() === '-'));
  if (needAuto && (!window.RiffLatin || (/[一-龯]/.test(content) && !jpDictionary))) {
    dom.uiTabs.innerHTML = plain();
    note.textContent = 'Loading readings…';
    try { await prepareReadings(content); }
    catch {
      if (sequence === renderSequence) note.textContent = 'Readings unavailable · Add a manual version in Edit song';
      return;
    }
    if (sequence !== renderSequence || currentSong()?.id !== song.id) return;
  }
  let index = 0, incomplete = false;
  const html = lines.map((line,i) => {
    if (!hasWords(line)) return renderRow(line,i);
    const override = manual[index++]?.trim();
    const other = override && override !== '-' ? pairLine(line, override)
      : originalBase && nativeLyrics.test(line) ? autoReading(line) : line;
    const original = originalBase ? line : other;
    const roman = originalBase ? other : line;
    if (nativeLyrics.test(roman) || (!originalBase && other === line)) incomplete = true;
    // Match explicit reading boundaries to chord groups, even when a row wraps.
    if(mode==='both' && originalBase && override?.includes('|') && nativeLyrics.test(original)){
      const parts=original.split(/(?=\[[^\]]+\])/g), gloss=override.split('|');
      if(parts.length===gloss.length && parts.every(part=>/^\[[^\]]+\]/.test(part))){
        return '<div class="lyric-pair aligned"><div class="line">'+parts.map((part,i)=>{
          const close=part.indexOf(']'), ch=part.slice(1,close);
          return '<span class="syl">'+chordButton(ch,transposeChord(ch,state.transpose,useFlats))+'<span class="syl-lyric">'+escHtml(part.slice(close+1).trim())+'</span><span class="reading">'+escHtml(gloss[i].trim())+'</span></span>';
        }).join('')+'</div></div>';
      }
    }
    const rendered = renderChartLine(mode === 'romanization' ? roman : original, useFlats);
    if (mode !== 'both' || lyricText(roman).trim() === lyricText(original).trim()) return rendered;
    return '<div class="lyric-pair">' + rendered + '<div class="reading">' + escHtml(lyricText(roman)) + '</div></div>';
  }).join('');
  dom.uiTabs.innerHTML = html;
  note.textContent = incomplete ? 'Some lines need a reading in Edit song' : needAuto ? 'Auto · Edit to correct' : '';
}

$('lyrics-tools').addEventListener('click', async event => {
  const mode = event.target.closest('[data-lyrics]')?.dataset.lyrics;
  const song = currentSong();
  if (!mode || !song) return;
  const anchor=captureLine();
  state.prefs.lyricsMode = mode;
  savePrefs();
  await displayLyrics(song, shouldUseFlats(song,state.transpose));
  if (currentSong() === song && state.prefs.lyricsMode === mode) restoreLine(anchor);
});

function cancelLyrics() { renderSequence++; }

function renderTabs() {
  const song = currentSong();
  if (!song) return;

  dom.emptyStage.style.display = 'none';
  dom.uiTabs.hidden = false;
  updateNotation(song);

  const useFlats = shouldUseFlats(song, state.transpose);
  displayLyrics(song, useFlats);

  // Key display with offset hint
  dom.uiKey.textContent = displayedKey(song) || '—';
  $('pill-key').disabled = !numberKey(song.key);
  if ($('scale-ref').open) $('scale-ref').close();
  const sign = state.transpose > 0 ? `+${state.transpose}` : (state.transpose < 0 ? `${state.transpose}` : '±0');
  dom.uiTrans.textContent = sign;
  dom.uiTrans.classList.toggle('active', state.transpose !== 0);

  // Populate the print-only header
  dom.printTitle.textContent  = song.title || 'Untitled';
  dom.printArtist.textContent = song.artist || '';
  const metaParts = [];
  if (song.key)      metaParts.push(`Key: ${dom.uiKey.textContent}`);
  if (song.bpm)      metaParts.push(`BPM: ${song.bpm}`);
  if (song.duration) metaParts.push(`Duration: ${song.duration}`);
  if (state.transpose) metaParts.push(`Capo/Transpose: ${sign}`);
  dom.printMeta.textContent = metaParts.join('  ·  ');
}

function setTranspose(n) {
  if (state.stageLocked) return;
  const anchor=captureLine();
  state.transpose = Math.max(-12, Math.min(12, n));
  if (state.currentSongId) {
    state.prefs.transpose = state.prefs.transpose || {};
    state.prefs.transpose[state.currentSongId] = state.transpose;
    savePrefs();
  }
  renderTabs();
  restoreLine(anchor);
}

// TRANSPOSE BUTTONS
dom.btnTransUp.addEventListener('click', () => setTranspose(state.transpose + 1));
dom.btnTransDown.addEventListener('click', () => setTranspose(state.transpose - 1));
dom.uiTrans.addEventListener('click', () => setTranspose(0)); // click value to reset

export { cancelLyrics, displayedKey, lyricLanguage, lyricText, nativeLyrics, renderTabs, setTranspose };
