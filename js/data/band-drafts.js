import { $, toast, setStatus } from '../core/dom.js';
import { personal, state, libraryEvents, currentSong } from '../core/state.js';
import { downloadJson } from './format.js';

// Keep the public cache clean. A saved draft is an immutable, account-scoped
// record. Delete only the exact revision acknowledged by Firebase.
const prefix = 'riff.band.pending.v1.';
const remembered = 'riff.band.lastEditor.v1';
let account = '', allowed = false, commit, busy = false, blocked = false;
let drafts = [];
const errors = new Set(), conflicts = new Set();
export let publicSongs = [];
const accountPrefix = () => prefix + encodeURIComponent(account) + ':';
export const canDraft = () => !personal && !!account && allowed;
export const hasDraft = id => drafts.some(d => d.song.id === id);
const byId = id => publicSongs.find(s => s.id === id) || null;
const visibleDraft = id => drafts.findLast(d => d.song.id === id);

// RTDB omits empty arrays. Compare the full record, including timestamps,
// so even edits from older clients without a revision counter are detected.
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().filter(k => value[k] != null &&
    !(Array.isArray(value[k]) && !value[k].length)).map(k => [k,canonical(value[k])]));
}
const same = (a,b) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
const normalize = s => s && {...s,id:String(s.id)};

export function beginBandEdit(song) {
  if (!canDraft() || !song) return null;
  const existing = visibleDraft(song.id);
  return {account,base:existing ? existing.base : structuredClone(byId(song.id)),previous:existing?.key};
}

export function saveBandEdit(song, edit) {
  if (!edit || edit.account !== account || !canDraft()) {
    toast('Band access changed. Copy your draft before closing.', 'warn');
    return false;
  }
  try {
    const key = accountPrefix()+crypto.randomUUID();
    localStorage.setItem(key,JSON.stringify({song,base:edit.base,at:Date.now()}));
    if (edit.previous) localStorage.removeItem(edit.previous);
  } catch {
    toast('Draft not saved. Free browser storage or copy your changes.', 'err');
    return false;
  }
  toast('Saved on this device · Pending sync');
  refresh();
  return true;
}

export function acceptSongs(songs) {
  publicSongs = songs;
  publish();
}

function publish() {
  const before = currentSong();
  const map = new Map(publicSongs.map(s=>[s.id,{...s}]));
  drafts.forEach(d=>map.set(d.song.id,{...d.song}));
  state.library = [...map.values()];
  libraryEvents.dispatchEvent(new Event('library-change'));
  if (before && currentSong()?.id === before.id && !same(before,currentSong())) {
    libraryEvents.dispatchEvent(new Event('band-chart-change'));
  }
  paintDrafts();
}

function refresh() {
  drafts = [];
  blocked = false;
  try {
    if (account) {
      for (const key of Object.keys(localStorage)) {
        if (!key.startsWith(accountPrefix())) continue;
        const d = JSON.parse(localStorage.getItem(key));
        if (typeof d?.song?.id === 'string' && d.song.id && !/[.#$\[\]\/]/.test(d.song.id) && typeof d.song.content === 'string') drafts.push({...d,key});
        else blocked = true;
      }
      drafts.sort((a,b)=>a.at-b.at);
    }
  } catch { blocked = true; }
  publish();
  if (!blocked && !drafts.length) libraryEvents.dispatchEvent(new Event('draft-status'));
  void flush();
}

export function initRecovery() {
  if (personal) return;
  try { account = localStorage.getItem(remembered) || ''; } catch {}
  allowed = !!account;
  window.addEventListener('storage',e=>{
    if (e.key === remembered && e.newValue !== account && !state.bandWritable) { account = ''; allowed = false; commit = null; refresh(); }
    if (!e.key || e.key.startsWith(prefix)) refresh();
  });
  refresh();
}

export function setIdentity(uid, verified) {
  // A cached Auth SDK can restore the previous user before RTDB can
  // confirm membership. Keep drafting locally, never start a write yet.
  allowed = verified === null ? !!uid && uid === account && allowed : !!verified;
  account = uid || '';
  commit = null;
  conflicts.clear();
  errors.clear();
  try {
    if (allowed) localStorage.setItem(remembered,account);
    else if (!account || verified === false) localStorage.removeItem(remembered);
  } catch {}
  refresh();
}

export function connectRecovery(uid, writer) {
  commit = canDraft() && account === uid ? writer : null;
  paintDrafts();
  void flush();
}

async function flush() {
  if (!commit || busy || blocked) return;
  const draft = drafts.find(d=>!errors.has(d.key) && !conflicts.has(d.key));
  if (!draft) return;
  busy = true;
  const {key,song,base} = draft;
  try {
    const result = await commit(song.id, current => {
      const server = normalize(current);
      if (same(server,song)) return current;
      if (same(server,base)) return song;
      return undefined; // abort on concurrent change, including deletion
    });
    if (result.committed) localStorage.removeItem(key);
    else conflicts.add(key);
  } catch {
    errors.add(key);
  } finally {
    busy = false;
    refresh();
  }
}

function action(label, fn) {
  const button = document.createElement('button');
  button.className = 'btn-ghost';
  button.textContent = label;
  button.onclick = fn;
  return button;
}

function resolve(d, useMine, server) {
  if (!drafts.includes(d) || !commit || !same(server,byId(d.song.id))) return refresh();
  if (!confirm(useMine ? 'Replace the Band version with this edit?' : 'Use the current Band version and archive this draft?')) return;
  try {
    localStorage.setItem('riff.band.archive.'+d.key,JSON.stringify({local:d.song,server,base:d.base}));
    if (useMine) saveBandEdit(d.song,{account,base:server,previous:d.key});
    else { localStorage.removeItem(d.key); refresh(); }
  } catch { toast('Could not archive both copies. Download them before continuing.', 'err'); }
}

export function paintDrafts() {
  if (personal) return;
  document.body.classList.toggle('band-draftable',canDraft());
  const panel = $('band-pending');
  panel.replaceChildren();
  const badge = $('band-review');
  badge.hidden = !drafts.length && !blocked;
  const archive = $('band-archive');
  archive.hidden = true;
  archive.onclick = null;
  if (account) {
    try {
      const history = Object.keys(localStorage).filter(k=>k.startsWith('riff.band.archive.'+accountPrefix()));
      if (history.length) {
        archive.hidden = false;
        archive.onclick = () => downloadJson('band-conflicts.json', history.map(k=>JSON.parse(localStorage.getItem(k))));
      }
    } catch {}
  }
  if (badge.hidden) return;
  const issue = drafts.some(d=>conflicts.has(d.key) || errors.has(d.key));
  const label = blocked ? 'Check storage' : issue ? 'Review edits' : 'Pending sync';
  setStatus(false,label.toUpperCase());
  badge.textContent = label+' · '+drafts.length+' ›';
  badge.onclick = () => $('band-access').showModal();
  if (blocked) panel.append('Storage unavailable or damaged. Sync paused.');
  for (const d of drafts) {
    const row = document.createElement('article');
    const server = byId(d.song.id);
    const conflict = conflicts.has(d.key);
    const failed = errors.has(d.key);
    const heading = document.createElement('strong');
    heading.textContent = d.song.title+' · '+(conflict?'Conflict':failed?'Sync failed':'Saved locally');
    row.append(heading);
    if (conflict) {
      for (const [title,song] of [['This device',d.song],['Band',server]]) {
        const pre = document.createElement('pre');
        pre.textContent = song ? [song.title,song.artist,song.key,song.bpm,song.duration,song.youtube_id,
          song.categories,song.content,song.originalLyrics,song.romanization].filter(Boolean).join('\n') : 'Deleted on Band';
        row.append(document.createElement('br'),title,pre);
      }
      if (commit) row.append(action(server?'Use mine':'Restore to Band',()=>resolve(d,true,server)),
        action('Use Band',()=>resolve(d,false,server)));
    }
    if (failed && commit) row.append(action('Retry',()=>{errors.delete(d.key);void flush();}));
    row.append(action('Download copies',()=>downloadJson('band-recovery.json',{local:d.song,server,base:d.base})));
    panel.append(row);
  }
}
