import { personal } from '../core/state.js';
import { dom, toast } from '../core/dom.js';
import { uid } from '../core/utils.js';
import { saveSong } from '../data/library.js';
import { loadSong } from '../player/song.js';

/* ── Sample charts for first-run empty stage ── */
dom.emptySample?.addEventListener('click', () => {
  if (!personal) return;
  const samples = [
    {
      id: uid('s'),
      title: 'Midnight Acoustic (Demo)',
      artist: 'RiffDeck Samples',
      key: 'G',
      bpm: 96,
      duration: '3:20',
      content: '[Intro]\n[G]  [D/F#]  [Em7]  [Cadd9]\n\n[Verse 1]\n[G]Late night [D/F#]highway, [Em7]dashlights glow[Cadd9]ing\n[G]Six strings [D/F#]ringing in the [Cadd9]backseat air\n\n[Chorus]\n[Cadd9]Play it [G]loud, [D]hold the [Em7]groove\n[Cadd9]Every [G]chord right [D]where it [G]moves\n\n[Bridge]\n[Am7]Drop the capo, [Bm7]shift the key\n[Cadd9]Built for stage [D]clarity',
      updatedAt: Date.now()
    },
    {
      id: uid('s'),
      title: 'Neon Soundcheck (Demo)',
      artist: 'RiffDeck Samples',
      key: 'Dm',
      bpm: 118,
      duration: '2:55',
      content: '[Verse 1]\n[Dm]Four-on-the-floor at [Bb]soundcheck time\n[F]Click in the ear and a [C]steady line\n\n[Chorus]\n[Bb]Turn it [F]up, [C]lock the [Dm]beat\n[Bb]Stage-ready [F]charts right [C]at your [Dm]feet',
      updatedAt: Date.now()
    }
  ];
  samples.forEach((s) => saveSong(s, true));
  loadSong(samples[0].id);
  toast('Loaded 2 sample charts', 'ok');
});
