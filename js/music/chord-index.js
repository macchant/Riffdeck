import { chartLine, isSectionTag, spellingFor, transposeChord } from './chords.js';
import { chartChord } from './guitar.js';

// Normalize note spelling without folding M (major) into m (minor).
function normalize(symbol) {
  return symbol.trim().replaceAll('♭', 'b').replaceAll('♯', '#');
}

export function identifyChord(symbol) {
  if (typeof symbol !== 'string') return null;
  const chord = chartChord(normalize(symbol));
  if (!chord) return null;
  const { tones: [rootPc], quality, bass: bassPc } = chord;
  return { id: [rootPc, quality, bassPc].join(':'), rootPc, quality, bassPc };
}

// Preserve unsupported extensions such as C13, C7alt and F#maj11 for review.
// Restrict the prefix and alphabet so [Capo], [Guitar], markup, etc. stay out.
const unsupportedExtension = /^[A-G][#b]?(?:[0-9#+°øΔ/()−-]|maj|min|dim|aug|sus|add|alt|omit|no|dom|[mM]\d)[a-zA-Z0-9#b+°øΔ/(),−-]*$/;

function resolveEntry(symbol, entries) {
  const identity = identifyChord(symbol);
  if (!identity) return null;
  let entry = entries.get(identity.id);
  if (!entry) {
    entry = { ...identity, symbol, aliases: [], songCount: 0, occurrenceCount: 0, uses: new Map() };
    entries.set(identity.id, entry);
  }
  if (!entry.aliases.includes(symbol)) entry.aliases.push(symbol);
  return entry;
}

function offsetFor(id, offsets) {
  if (offsets == null || !Object.hasOwn(offsets, id)) return 0;
  const steps = offsets[id];
  return Number.isInteger(steps) ? steps : 0;
}

/** Build an independent, in-memory index of one library. No song objects are retained. */
export function buildChordIndex(songs, { mode = 'original', transposeById = {} } = {}) {
  if (mode !== 'original' && mode !== 'played') throw new RangeError('Invalid chord index mode');
  const entries = new Map();
  // Cache only recognized chord tokens, within one library build. Two songs
  // at the same offset may still need different sharp/flat spellings.
  const spellings = new Map();
  const unknown = [];
  const seen = new Set();

  for (const song of Array.isArray(songs) ? songs : []) {
    const { id: songId, content, key } = song ?? {};
    if (typeof songId !== 'string' || !songId.trim() || seen.has(songId) ||
        typeof content !== 'string' || !content.trim()) continue;
    seen.add(songId);
    const offset = mode === 'played' ? offsetFor(songId, transposeById) : 0;
    const spelling = spellingFor({ key: typeof key === 'string' ? normalize(key) : '' }, offset);
    const context = offset + (spelling.flats ? 'b' : '#') + spelling.shift;
    if (!spellings.has(context)) spellings.set(context, new Map());
    const cache = spellings.get(context);
    let section = 'Start';
    let sectionLine = -1;

    for (const [lineIndex, raw] of content.split(/\r?\n/).entries()) {
      const { line, section: label, end } = chartLine(raw);
      if (label || end) {
        section = label || 'Start';
        sectionLine = label ? lineIndex : -1;
      }
      if (!line) continue;
      // tokenizeLine drops empty tokens and splits lyric words. Here every
      // closed pair of brackets occupies a position, even an ignored token.
      let tokenIndex = -1;
      for (const match of line.matchAll(/\[([^\[\]]*)\]/g)) {
        tokenIndex++;
        const originalSymbol = match[1].trim();
        let matchInfo = cache.get(originalSymbol);
        if (!matchInfo) {
          if (!originalSymbol || /[<>]/.test(originalSymbol)) continue;
          if (isSectionTag(originalSymbol)) {
            section = originalSymbol;
            sectionLine = lineIndex;
            continue;
          }
          if (!/^[A-G]/.test(originalSymbol)) continue;
          const written = normalize(originalSymbol);
          const displayedSymbol = transposeChord(written, offset, spelling);
          const entry = resolveEntry(displayedSymbol, entries);
          if (!entry && !unsupportedExtension.test(written)) continue;
          matchInfo = { entry, displayedSymbol };
          if (entry) cache.set(originalSymbol, matchInfo);
        }
        const { entry, displayedSymbol } = matchInfo;
        const hit = { songId, lineIndex, tokenIndex, sectionLine, section,
          originalSymbol, displayedSymbol, offset };
        if (!entry) {
          unknown.push(hit);
          continue;
        }
        let hits = entry.uses.get(songId);
        if (!hits) {
          hits = [];
          entry.uses.set(songId, hits);
          entry.songCount = entry.uses.size;
        }
        hits.push(hit);
        entry.occurrenceCount++;
      }
    }
  }
  return { mode, entries, unknown };
}

// Expand shorthand before text matching. In particular, CM7 and Cm7
// remain distinct even when the query is just the suffix.
function searchText(symbol) {
  return symbol.replace(/M(?=\d)|Δ/g, 'maj').toLowerCase();
}

function compare(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function searchChordIndex(index, query = '', { sort = 'most' } = {}) {
  if (sort !== 'most' && sort !== 'name') throw new RangeError('Invalid chord sort');
  const raw = normalize(query).replace(/^[a-g]/, note => note.toUpperCase())
    .replace(/\/([a-g])$/, ending => ending.toUpperCase());
  const exactId = identifyChord(raw)?.id;
  const needle = searchText(raw);
  const results = [];
  for (const entry of index.entries.values()) {
    if (!needle || entry.id === exactId ||
        entry.aliases.some(alias => searchText(alias).includes(needle))) {
      results.push(entry);
    }
  }
  return results.sort((a, b) =>
    Number(b.id === exactId) - Number(a.id === exactId) ||
    (sort === 'most' ? b.songCount - a.songCount : 0) ||
    compare(a.symbol, b.symbol) || compare(a.id, b.id));
}
