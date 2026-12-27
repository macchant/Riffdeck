import { canEdit } from '../data/band.js';
import { dom, toast } from '../core/dom.js';
import { currentSong, state } from '../core/state.js';
import { saveSong } from '../data/library.js';

// METRONOME — Web Audio scheduler (no drift)
function getAudioCtx() {
  if (!state.metro.ctx) {
    try { state.metro.ctx = new (window.AudioContext || window.webkitAudioContext)(); }
    catch { return null; }
  }
  if (state.metro.ctx.state === 'suspended') state.metro.ctx.resume();
  return state.metro.ctx;
}

// Web Audio starts notes ahead of time. Cancel pending audio and UI beats
// together on a tempo change, track change or stop.
const pendingClicks = new Set();
const flashes = new Set();
function later(fn, delay) {
  const timer = setTimeout(() => { flashes.delete(timer); fn(); }, delay);
  flashes.add(timer);
}

function scheduleClick(time, accent) {
  const ctx = getAudioCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.connect(gain); gain.connect(ctx.destination);
  osc.frequency.value = accent ? 1400 : 880;
  gain.gain.setValueAtTime(accent ? 0.32 : 0.18, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.045);
  pendingClicks.add(osc);
  osc.onended = () => pendingClicks.delete(osc);
  osc.start(time); osc.stop(time + 0.06);
}

function startMetronome() {
  const song = currentSong();
  const bpm = Number.isFinite(+song?.bpm) && +song.bpm > 0 ? Math.min(400,+song.bpm) : 120;
  state.metro.beat = 0;
  const beatSec = 60 / bpm;
  const ctx = getAudioCtx();

  state.metro.playing = true;
  dom.btnMetro.classList.add('active');
  dom.btnMetro.setAttribute('aria-pressed', 'true');

  if (!ctx) {
    // Fallback (older browsers)
    state.metro.scheduler = setInterval(() => {
      const accent = state.metro.beat % 4 === 0;
      flashBeat(accent);
      state.metro.beat++;
    }, beatSec * 1000);
    return;
  }

  state.metro.nextBeat = ctx.currentTime + 0.05;

  function flashBeat(accent) {
    dom.beatDot.classList.add('tick');
    dom.beatBar?.classList.add('beat-hit');
    dom.pillBpm?.classList.add('beat-hit');
    if (accent) {
      dom.beatDot.classList.add('accent');
      dom.beatBar?.classList.add('beat-accent');
      dom.pillBpm?.classList.add('beat-accent');
    }
    later(() => {
      dom.beatDot.classList.remove('tick', 'accent');
      dom.beatBar?.classList.remove('beat-hit', 'beat-accent');
      dom.pillBpm?.classList.remove('beat-hit', 'beat-accent');
    }, 95);
  }

  function tick() {
    if (state.metro.nextBeat < ctx.currentTime - beatSec) state.metro.nextBeat = ctx.currentTime;
    while (state.metro.nextBeat < ctx.currentTime + 0.1) {
      const accent = state.metro.beat % 4 === 0;
      scheduleClick(state.metro.nextBeat, accent);
      const delay = (state.metro.nextBeat - ctx.currentTime) * 1000;
      later(() => flashBeat(accent), Math.max(0, delay));
      state.metro.nextBeat += beatSec;
      state.metro.beat++;
    }
  }
  tick();
  state.metro.scheduler = setInterval(tick, 25);
}

function stopMetronome() {
  state.metro.playing = false;
  dom.btnMetro.classList.remove('active');
  dom.btnMetro.setAttribute('aria-pressed', 'false');
  clearInterval(state.metro.scheduler);
  for (const osc of pendingClicks) osc.stop();
  pendingClicks.clear();
  for (const timer of flashes) clearTimeout(timer);
  flashes.clear();
  state.metro.scheduler = null;
  dom.beatDot.classList.remove('tick', 'accent');
  dom.beatBar?.classList.remove('beat-hit', 'beat-accent');
  dom.pillBpm?.classList.remove('beat-hit', 'beat-accent');
}

function toggleMetronome() {
  state.metro.playing ? stopMetronome() : startMetronome();
}
dom.btnMetro.addEventListener('click', toggleMetronome);

// BPM NUDGE — quick tempo adjust (replaces tap-tempo)
// Click  = ±1 BPM
// Hold   = auto-repeat ±1 every 80ms (after 400ms hold)
let bpmSaveTimer = null;
function nudgeBpm(delta) {
  if (state.stageLocked) return;
  const song = currentSong();
  if (!song) { toast('Open a song first'); return; }
  const cur = +song.bpm > 0 ? +song.bpm : 120;
  const next = Math.max(20, Math.min(300, cur + delta));
  if (next === cur) return;
  song.bpm = next;
  dom.uiBpm.textContent = next;
  if (state.metro.playing) { stopMetronome(); startMetronome(); }
  clearTimeout(bpmSaveTimer);
  if (!canEdit()) return; // Viewer tempo adjustments stay on this device.
  bpmSaveTimer = setTimeout(() => {
    // A pending BPM adjustment must never rewrite a newer edit or resurrect a deletion.
    if (state.library.includes(song)) saveSong(song, true);
  }, 500);
}

function bindBpmHold(btn, delta) {
  let holdTimer = null;
  let repeatTimer = null;
  const stop = () => {
    if (holdTimer)   { clearTimeout(holdTimer);  holdTimer = null; }
    if (repeatTimer) { clearInterval(repeatTimer); repeatTimer = null; }
  };
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    btn.setPointerCapture?.(e.pointerId);
    nudgeBpm(delta);
    holdTimer = setTimeout(() => {
      repeatTimer = setInterval(() => nudgeBpm(delta), 80);
    }, 400);
  });
  btn.addEventListener('pointerup', stop);
  btn.addEventListener('click',e=>{if(e.detail===0) nudgeBpm(delta);});
  btn.addEventListener('pointerleave', stop);
  btn.addEventListener('pointercancel', stop);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
}
bindBpmHold(dom.btnBpmDown, -1);
bindBpmHold(dom.btnBpmUp,   +1);

export { nudgeBpm, startMetronome, stopMetronome, toggleMetronome };
