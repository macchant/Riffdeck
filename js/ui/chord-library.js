import { $ } from '../core/dom.js';
import { state, libraryName, libraryEvents } from '../core/state.js';
import { buildChordIndex, identifyChord, searchChordIndex } from '../music/chord-index.js';
import { describeChord } from '../music/chord-details.js';
import { stopScroll } from '../player/scroll.js';
import { displayedKey } from './chart.js';
import { setTheme } from './view.js';
import { markup } from './chord-template.js';
import { fretboard, soundChord, silence } from './fretboard.js';

const dialog = $('chord-library');
const narrow = matchMedia('(max-width:760px)');
let lastId;

function node(tag, text = '', className = '') {
  const el = document.createElement(tag);
  el.textContent = text;
  el.className = className;
  return el;
}

function icon(ref) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS(svg.namespaceURI, 'use');
  use.setAttribute('href', '#' + ref);
  svg.setAttribute('aria-hidden', 'true');
  svg.append(use);
  return svg;
}

// The page already owns exactly one library. No second source, storage access
// or cross-workspace cache. A fresh snapshot also picks up edits between visits.
function snapshot(mode) {
  const transposeById = Object.assign(Object.create(null), state.prefs.transpose);
  if (state.currentSongId != null) transposeById[state.currentSongId] = state.transpose;
  const index = buildChordIndex(state.library, { mode, transposeById });
  const songs = new Map();
  for (const song of state.library) {
    if (song && typeof song.content === 'string' && song.content.trim() && !songs.has(song.id)) {
      songs.set(song.id, song);
    }
  }
  // Keep unrecognized extensions searchable, without synthesizing a fallback chord.
  for (const hit of index.unknown) {
    const symbol = hit.displayedSymbol;
    const id = 'unknown:' + symbol;
    if (!index.entries.has(id)) {
      index.entries.set(id, {id, symbol, aliases:[symbol], uses:new Map(), songCount:0, occurrenceCount:0});
    }
    const item = index.entries.get(id);
    if (!item.uses.has(hit.songId)) item.uses.set(hit.songId, []);
    item.uses.get(hit.songId).push(hit);
    item.songCount = item.uses.size;
    item.occurrenceCount++;
  }
  return { index, songs };
}

// Reassemble the selected chart from its source coordinates. Never change the
// player's current song, notation, transpose, setlist or scroll position.
function songChart(index, songId, selectedId) {
  const hits = [];
  for (const item of index.entries.values()) {
    for (const hit of item.uses.get(songId) || []) {
      hits.push({hit, selected:item.id === selectedId});
    }
  }
  hits.sort((a,b) => a.hit.lineIndex - b.hit.lineIndex || a.hit.tokenIndex - b.hit.tokenIndex);
  const fragment = document.createDocumentFragment();
  const matches = [];
  let previous, bar;
  for (const {hit, selected} of hits) {
    if (!previous || hit.sectionLine !== previous.sectionLine || hit.section !== previous.section) {
      if (hit.sectionLine >= 0) fragment.append(node('h3', hit.section));
      bar = null;
    }
    if (!bar || hit.lineIndex !== previous.lineIndex) {
      bar = node('div', '', 'bar');
      fragment.append(bar);
    }
    const symbol = node('span', hit.displayedSymbol);
    if (selected) {
      symbol.className = 'match';
      matches.push({symbol, section:hit.section});
    }
    bar.append(symbol);
    previous = hit;
  }
  return {fragment, matches};
}

function mount(root, initialSymbol) {
  const get = id => root.getElementById(id);
  const host = root.host;
  const picker = get('picker'), sheet = get('sheet'), query = get('query');
  const controls = root.querySelectorAll('[data-mode]');
  let mode = initialSymbol ? 'played' : 'original';
  let index, songs, current, details, position, timer, soundId = 0;
  const events = new AbortController();
  const {signal} = events;
  get('scope').textContent = libraryName;
  dialog.setAttribute('aria-label', libraryName + ' chord library');

  function syncTheme() {
    const light = document.documentElement.dataset.theme === 'light';
    host.dataset.theme = light ? 'light' : 'dark';
    get('theme').replaceChildren(icon(light ? 'moon' : 'sun'));
    get('theme').setAttribute('aria-label',light ? 'Use dark theme' : 'Use light theme');
  }
  syncTheme();
  get('theme').onclick = () => {
    setTheme(host.dataset.theme === 'light' ? 'dark' : 'light');
    syncTheme();
  };

  function stop() {
    soundId++;
    silence();
    clearTimeout(timer);
    get('hear').classList.remove('playing');
    get('hear').querySelector('span').textContent = 'Hear chord';
    get('notice').textContent = '';
  }
  const trainer = get('trainer');
  get('train').onclick = async () => {
    stop();
    const button = get('train');
    button.disabled = true;
    try {
      const { openTrainer } = await import('./trainer.js');
      if (!signal.aborted && !trainer.open) openTrainer(trainer, index, libraryName, mode);
    } catch {
      get('notice').textContent = 'Trainer unavailable. Reload when online.';
    } finally {
      button.disabled = false;
    }
  };
  function showDiagram() {
    const board = get('board');
    if (!details || !details.shapes.length) {
      board.replaceChildren(node('p','No verified guitar position.'));
      return;
    }
    board.replaceChildren(fretboard(details.shapes[position], details.info, board.clientWidth));
  }
  function setShape(n) {
    stop();
    position = n;
    const shapes = details?.shapes ?? [];
    get('pos').textContent = shapes.length ? (n+1)+' / '+shapes.length : '—';
    get('frets').textContent = shapes[n]?.map(f=>f??'×').join(' ') || '';
    get('prev').disabled = get('next').disabled = shapes.length < 2;
    get('hear').disabled = !shapes.length;
    root.querySelector('.legend').hidden = !shapes.length;
    showDiagram();
  }
  get('prev').onclick = () => setShape((position+details.shapes.length-1)%details.shapes.length);
  get('next').onclick = () => setShape((position+1)%details.shapes.length);
  const observer = new ResizeObserver(showDiagram);
  observer.observe(get('board'));
  get('hear').onclick = async () => {
    if (get('hear').classList.contains('playing')) return stop();
    const id = ++soundId;
    get('hear').classList.add('playing');
    get('hear').querySelector('span').textContent = 'Stop sound';
    try {
      await soundChord(details.shapes[position]);
      if (id === soundId) timer = setTimeout(stop,1900);
    } catch {
      if (id !== soundId) return;
      stop();
      get('notice').textContent = 'Audio is unavailable in this browser.';
    }
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); }, {signal});

  function showSong(song, key, steps) {
    stop();
    get('songTitle').textContent = song.title || 'Untitled';
    get('songArtist').textContent = song.artist || '';
    const delta = steps > 0 ? '+'+steps : steps;
    get('sheetInfo').textContent = [key && 'Key '+key, steps ? 'Transposed '+delta : 'Original key',
      libraryName].filter(Boolean).join('  ·  ');
    const {fragment, matches} = songChart(index, song.id, current.id);
    const chart = get('chart');
    chart.replaceChildren(fragment);
    let selected = -1;
    function advance() {
      if (selected >= 0) matches[selected].symbol.classList.remove('current');
      selected = (selected+1) % matches.length;
      const {symbol, section} = matches[selected];
      symbol.classList.add('current');
      chart.scrollTop += symbol.getBoundingClientRect().top-chart.getBoundingClientRect().top-62;
      get('which').textContent = section+' · '+(selected+1)+' of '+matches.length;
    }
    get('another').hidden = matches.length < 2;
    get('another').onclick = advance;
    sheet.showModal();
    advance();
  }

  function showUses(entry, symbol) {
    get('used').textContent = entry.songCount+(entry.songCount===1?' song':' songs')+' with '+symbol;
    get('context').textContent = mode==='played' ? 'Saved transpose' : 'Original keys';
    const rows = [];
    for (const [id,hits] of entry.uses) {
      const song = songs.get(id);
      const {section,offset} = hits[0];
      const sections = new Set(hits.map(h=>h.sectionLine+' / '+h.section));
      const where = section+(sections.size>1?' +'+(sections.size-1):'');
      const key = typeof song.key === 'string' ? displayedKey(song,offset) : '';
      const meta = node('span','','track');
      meta.append(node('strong',song.title || 'Untitled'));
      if (song.artist) meta.append(node('span',song.artist));
      const keyText = key+(offset?' ('+(offset>0?'+':'')+offset+')':'');
      const b = node('button','','song');
      b.append(node('span',String(rows.length+1).padStart(2,'0'),'no'),meta,
        node('span',keyText,'songKey'),node('span',where,'sections'),icon('right'));
      b.title = 'Open '+(song.title || 'Untitled')+' at '+section;
      b.onclick = () => showSong(song,key,offset);
      rows.push(b);
    }
    if (!rows.length) {
      rows.push(node('p',mode === 'played' ? 'No matches after transposing. Switch to Original or choose another chord.' :
        'No matches in the original keys. Switch to As played or choose another chord.', 'no-uses'));
    }
    get('songs').replaceChildren(...rows);
  }

  function select(entry, preferred) {
    current = entry;
    lastId = entry.id;
    for (const b of get('chords').children) b.setAttribute('aria-pressed',String(b.dataset.id===entry.id));
    const symbol = entry.aliases.includes(preferred) ? preferred : entry.symbol;
    details = describeChord(symbol);
    get('symbol').textContent = symbol;
    get('symbol').classList.toggle('long',symbol.length > 5);
    get('quality').textContent = details?.name || 'Unrecognized chord · chart locations only';
    root.querySelector('.instrument').hidden = !details;
    const rows = details?.rows || [];
    get('tones').replaceChildren(...rows.map(({note,label,degree},i)=>{
      const line = node('div','',i===0?'note root':degree==='Bass'?'note bass':'note');
      line.append(node('b',note),node('span',label),node('small',degree));
      return line;
    }));
    get('formula').textContent = rows.map(row=>row.degree).join(' · ');
    setShape(0);
    showUses(entry,symbol);
    get('main').scrollTop = 0;
  }

  function list() {
    const entries = searchChordIndex(index,query.value,{sort:get('sort').value});
    get('empty').hidden = !!entries.length || !index.entries.size;
    get('chords').replaceChildren(...entries.map(item=>{
      const b = node('button');
      b.append(node('b',item.symbol),node('small',item.songCount));
      b.setAttribute('aria-label',item.symbol+', '+item.songCount+(item.songCount===1?' song':' songs'));
      b.dataset.id = item.id;
      b.setAttribute('aria-pressed',String(item.id===current?.id));
      b.onclick = () => {
        if (picker.open) picker.close();
        select(item);
        if (narrow.matches) get('browse').focus({preventScroll:true});
      };
      return b;
    }));
    return entries;
  }

  function rebuild(symbol, switchingMode = false) {
    stop();
    if (sheet.open) sheet.close();
    get('chart').replaceChildren();
    for (const id of ['songTitle','songArtist','sheetInfo','which']) get(id).textContent = '';
    get('another').onclick = null;
    ({index,songs} = snapshot(mode));
    for (const b of controls) b.setAttribute('aria-pressed',String(mode===b.dataset.mode));
    query.value = '';
    const entries = list();
    get('blank').hidden = !!entries.length;
    get('browse').disabled = query.disabled = get('sort').disabled = !entries.length;
    if (!entries.length) {
      current = details = null;
      lastId = null;
      if (picker.open) picker.close();
      for (const id of ['symbol','quality','used','formula','pos','frets']) get(id).textContent = '';
      get('tones').replaceChildren();
      get('songs').replaceChildren();
      get('blank').textContent = songs.size ? 'No chords found. Add chords in brackets to your song charts.' :
        'Your '+libraryName+' library is empty. Go back to the player to add a song.';
      return;
    }
    const id = symbol ? identifyChord(symbol)?.id : lastId;
    // Keep the comparison anchored to the chord a player chose, even if the
    // other mode has zero matches. Never add it to that mode's search index.
    const chosen = index.entries.get(id) || (switchingMode && current
      ? {id:current.id, symbol:current.symbol, aliases:current.aliases, uses:new Map(), songCount:0}
      : entries[0]);
    select(chosen,symbol);
    get('chords').querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
  }

  for (const b of controls) b.onclick = () => {
    if (mode === b.dataset.mode) return;
    mode = b.dataset.mode;
    rebuild(undefined,true);
  };
  get('sort').onchange = list;
  query.oninput = list;
  query.onkeydown = e => {
    if (e.isComposing) return;
    if (e.key==='Enter') {e.preventDefault();get('chords').firstElementChild?.click();}
    if (e.key==='ArrowDown') {e.preventDefault();get('chords').firstElementChild?.focus();}
  };
  function moveBrowser() {
    if (picker.open) picker.close();
    get(narrow.matches?'picker':'rail').append(get('browser'));
  }
  function browse() {
    if (query.disabled) return;
    if (narrow.matches && !picker.open) picker.showModal();
    query.focus();
    query.select();
  }
  moveBrowser();
  narrow.addEventListener('change',moveBrowser,{signal});
  get('browse').onclick = browse;
  root.addEventListener('keydown',e=>{
    if (trainer.open) return;
    if (e.key==='/' && !e.ctrlKey && !e.metaKey && !e.altKey && e.target!==query && !sheet.open) {
      e.preventDefault();
      browse();
    }
  });
  get('dismiss').onclick = () => sheet.close();
  get('cancel').onclick = () => picker.close();
  get('exit').onclick = () => dialog.close();
  libraryEvents.addEventListener('library-rendered',()=>rebuild(),{signal});
  dialog.addEventListener('close',()=>{
    stop();
    if (trainer.open) trainer.close();
    events.abort();
    observer.disconnect();
    host.remove();
  },{once:true});
  rebuild(initialSymbol);
}

export async function openLibrary(symbol) {
  const host = document.createElement('div');
  const root = host.attachShadow({mode:'open'});
  root.innerHTML = markup;
  const style = document.createElement('link');
  style.rel = 'stylesheet';
  style.href = new URL('../../styles/chord-library.css',import.meta.url).href;
  const loaded = new Promise((resolve,reject)=>{
    style.onload = resolve;
    style.onerror = reject;
  });
  root.prepend(style);
  dialog.replaceChildren(host);
  try {
    await loaded;
    if (state.stageLocked || (symbol && !$('scale-ref').open)) return host.remove();
    if (symbol) $('scale-ref').close();
    if (state.scrolling) stopScroll();
    dialog.showModal();
    mount(root,symbol);
  } catch (error) {
    if (dialog.open) dialog.close();
    host.remove();
    throw error;
  }
}
