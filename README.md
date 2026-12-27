<div align="center">

# 🎸 RiffDeck

### The stage-ready setlist for working musicians.

**Charts, chords, metronome, and real-time band sync — in one PWA that works offline at the gig.**

[![Live Demo](https://img.shields.io/badge/live%20demo-open-7c3aed?style=for-the-badge&logo=googlechrome&logoColor=white)](https://macchant.github.io/Riffdeck/)
[![License: MIT](https://img.shields.io/badge/license-MIT-22c55e?style=for-the-badge)](LICENSE)
[![PWA](https://img.shields.io/badge/PWA-installable-0ea5e9?style=for-the-badge&logo=pwa&logoColor=white)](https://macchant.github.io/Riffdeck/)
[![Version](https://img.shields.io/badge/version-1.7-1f2937?style=for-the-badge)](#changelog)

</div>

---

## Why RiffDeck exists

I'm a working musician. Every existing setlist app either (a) costs money to do basic things, (b) needs a constant internet connection on stage, or (c) is built by people who've never had to flip a chord chart at 124 BPM with sweaty hands.

RiffDeck is the app I wished existed: **a fast, offline-first chord chart that scrolls at your chosen speed, transposes on the fly, and stays in sync across devices** for the rest of the band.

> _Built for musicians who play. Not for designers who don't._

---

## ✨ Features

### Chord Library

Open **Chord library** in the sidebar or the phone’s **•••** menu. Tap a chord on a chart and choose **Explore chord** to start with the shape you are playing. The explorer pauses auto-scroll and is unavailable while Stage is locked.

- Press **/** to search by chord or suffix. Counts are distinct songs across the current Band or Personal library, independent of setlist filters.
- **Original** uses the written charts. **As played** applies each song’s saved transpose, including slash bass notes.
- Change guitar positions and use **Hear chord** to hear the selected voicing. Unsupported extensions retain their song locations without a guessed diagram.
- Select a song and use **Next match** to move through a read-only chord chart. Close it to return to the explorer without changing the player’s song.

The index is built locally on demand. The two libraries never share an index. Run `node --experimental-default-type=module --test tools/test-chord-index.mjs` for the music tests and `node tools/test-chord-library.cjs` with Playwright for the browser tests.

### 🎤 On stage
- **Smooth auto-scroll** — `requestAnimationFrame`-driven constant-rate scrolling (`1–10` speed), remembered per song.
- **Web Audio metronome** — drift-free, accent on beat 1, restarts cleanly when BPM changes.
- **BPM nudge** — `−` / `+` buttons (hold to repeat) or `[` / `]` keys.
- **One-handed keyboard control** — full operation from a footswitch / Bluetooth pedal. Press `?` to see all shortcuts.
- **PWA** — install to home screen, works offline. App shell cached, songs from `localStorage` if Firebase is down.

### 🎼 Charting
- **ChordPro `[bracket]` parsing** — `[Am]Hello darkness [F]my old friend`.
- **Chromatic transpose** with slash-chord support — `[G/B]` → `[Ab/C]`.
- **Per-song memory** — transpose offset and scroll speed remember themselves per song, per device.
- **Print mode** — clean black-on-white serif chart, strips all UI chrome. Letter / A4 portrait optimized.
- **YouTube reference panel** — paste a YouTube video URL or 11-character ID. Overwriting a chart with an empty video field keeps the existing video. Clear the field in Edit song to remove it.

### Band and Personal libraries

Choose **Band** or **Personal** in the sidebar. On phones, open the menu first.

- **Band** is public. Anyone can read and cache its songs and setlists. Only the owner and invited Google accounts can edit or delete them while connected. Use Personal for private material.
- Open **Band → Band · Read only → Sign in with Google** in the sidebar. The owner can grant or remove editor access by exact Google email. Adding access sends no email. A removed editor retains public viewing access. Signing out of Band leaves Personal signed in separately.
- Sign in as an editor online once per browser. **Edit → Save** on an existing Band song stores a draft in that browser before upload, even offline. Pending drafts survive reloads. Reconnect with the same Google account to sync. If the SDK was unavailable at startup, reload online when ready. Keep this browser’s site data until sync completes.
- Open **Pending sync** or **Review edits** in the sidebar. When the shared copy changed, compare both versions. Choose **Use mine**, **Use Band** or explicitly restore a deleted song. Both versions are archived locally before the decision. Download copies or conflict history from Band access. These local files and drafts are device data. Use a trusted browser.
- New songs, deletions, bulk import and setlist changes still require a connection. Personal sync and history remain separate.
- **Personal** keeps songs and setlists in this browser profile on this site. It never connects to the Band database. Bookmark [Personal](https://macchant.github.io/Riffdeck/?library=personal) to open it directly.
- Edit a song to enter comma-separated categories such as `Japanese, J-Rock, Anime`. Choose a category in the sidebar and use the star next to a song to mark it as a favorite. The star beside the category filter shows only favorites. Favorites are local to each library and browser. Categories on Band songs are shared.
- On opening Personal, RiffDeck copies the Japan library and setlists once if they exist in the same browser profile and origin. It keeps the original data intact, tags new songs as Japanese and remaps setlist references. Existing matching songs are kept.
- To transfer songs across browsers, use **Personal → Bulk import → Export personal songs**. Import the file in Personal on the other browser. Band rejects these marked backups. Song exports include categories and personal favorites, but omit setlists.

Browser storage is accessible to anyone using that profile and to scripts on the same origin. Clearing site data removes local songs. Keep backups outside the public repository.

### Personal backups and sync

Open **Personal → Backups & sync**. The last eight saved versions are kept in IndexedDB on this device. **Download backup** saves a file including songs, setlists and favorites. **Restore file** or **Restore selected version** replaces the Personal library after confirmation. To merge just the songs, use Bulk import. Keep a downloaded copy on another device in case browser data is cleared.

Personal cloud sync is optional on RiffDeck. It uses Google sign-in and a private Firestore document per account in Jakarta. Band data stays separate. Local backup and restore work without login. Choose **Set up Google sign-in** to load the cloud tools, then **Sign in with Google** and compare copies before enabling sync. **Use this device** uploads your local library. **Use cloud copy** replaces this device's Personal library. While connected, edits upload automatically. Changes from another device pause sync so you can choose which version to keep. Google sign-in persists in the same browser. Sync resumes only if previously enabled and the copies agree. An empty device cannot overwrite a populated cloud library. Closing the page during a pending upload may leave only the local version updated. The cloud snapshot limit is 900 KB. Disconnecting leaves the local library and backup history on this device.

#### Operator setup

1. Keep `cloudEnabled` off in `personal-sync.js` until permissions are verified. Use the Firebase project configured in the app. Enable Google sign-in, authorize the hosting domain and configure Cloud Firestore in Native mode.
2. Review existing Firestore rules before deployment. Merge the owner-only match from `firestore.rules` into any existing policy, preserving unrelated protections. An overlapping permissive rule would also grant access. Never publish the sample policy over unrelated collections.
3. Run `tools/test-private-rules.cjs` and `tools/test-cloud-sync.cjs` against a local Firestore emulator on port 8188 with project ID `demo-riffdeck`. Tests use synthetic records, Playwright, Firebase JS 11.10.0 and rules-unit-testing 4.0.1. Run `tools/test-personal-sync.cjs` for local-only behavior.
4. Deploy only reviewed Firestore rules. Confirm the production rules, provider and domain before enabling the flag and publishing. No Band Realtime Database rules changes are required.

### Japanese and Korean lyrics

Choose **Original**, **Romanization**, or **Both** above the chart. Both shows the reading below each lyric line. Chords, section headings and instrumental lines appear once. The display preference stays in this browser, separately for Band and Personal.

RiffDeck detects kana and Hangul. For kanji-only or Latin-only charts, set Japanese or Korean in **Edit song → Japanese / Korean lyrics**, or use the corresponding category. Automatic readings run locally using WanaKana, IPADIC and Revised Romanization for Korean. The PWA caches the reading files for offline use. Kanji readings, word boundaries and sung pronunciations may need corrections.

In the editor, enter one companion line for each sung line, including English. Omit sections, blank lines and instrumental passages. Use `-` for a line that needs no override and `|` to mark chord changes. Without separators RiffDeck estimates the chord positions. A chart written only in Latin letters needs original lyrics before Original and Both become available.

Example bulk import with a manual Japanese reading and automatic Korean reading

```json
{
  "songs": [
    {
      "title": "Japanese example",
      "language": "ja",
      "content": "[Verse]\n[C]君と[G]歩いた道",
      "romanization": "Kimi to |aruita michi"
    },
    {
      "title": "Korean example",
      "language": "ko",
      "content": "[Verse]\n[D]안녕하세요"
    }
  ]
}
```

For existing romanized charts, keep the chord chart in `content` and supply the companion text in `originalLyrics`. See [third-party notices](vendor/NOTICES.txt) for library and dictionary credits.

### 👥 Band sync
- **Firebase Realtime Database** updates the shared library. Reopen a chart to pick up a remote edit to the currently displayed song.
- **Direct setlist URLs** — `?s=<setlistId>` opens the same set on bandmates' phones.
- **Editors can drag-reorder** songs within a setlist. Multiple named setlists (Friday Gig, Acoustic, Rehearsal).

---

## 🚀 Try it now

1. **Open the demo** → [macchant.github.io/Riffdeck](https://macchant.github.io/Riffdeck/)
2. Click **Install** in your browser to add it as an app.
3. Press `?` to learn the keyboard shortcuts.
4. Read on if you want to run your own copy.

---

## 🧠 Engineering highlights

The interesting parts you can't see from the demo:

### Smooth `requestAnimationFrame` auto-scroll
Use − and + beside PLAY to adjust the speed while reading. The button shows the saved level for this song. The ten levels range from 8 to 132 pixels per second. The animation carries fractional pixels across frames, limits jumps after a stall, follows manual scrolling and stops at the bottom. Press PLAY again at the bottom to restart.

### Web Audio metronome that doesn't drift
JavaScript timers (`setInterval`) drift by ~10–50ms per minute on busy threads. RiffDeck schedules clicks via the **Web Audio API's sample-accurate clock** (`audioCtx.currentTime + offset`), looking ~100ms ahead and dropping `OscillatorNode`s onto a precise timeline. Result: a metronome that stays locked to the BPM for an entire 90-minute set.

### Transpose engine
Parses ChordPro tokens with a regex aware of slash chords (`G/B`), accidentals (`F#m7`, `Bb6`), and extensions (`Cmaj7add9`). Transposition operates on the **root + bass** independently using a 12-note chromatic table, then re-prints in the user's preferred accidental style.

### Optimistic offline-first
Band reads cached public charts while Firebase connects. The app enables changes after verifying the editor role and receiving both library snapshots. Save confirmation requires a server acknowledgement. The optional Personal sync uses a separate Firebase app and Firestore rules.

### Print stylesheet as a "nuclear reset"
The print CSS strips every screen color, shadow, font, and chrome element to render a pure black-on-white serif chart. Browsers' default headers/footers are the only thing the user has to disable.

---

## 🛠️ Tech stack

| Layer | Choice | Why |
|---|---|---|
| **Build** | Native ES modules, no build step | Fast iteration, easy GitHub Pages deploy, no `node_modules` to babysit. |
| **Realtime** | Firebase Realtime DB | Public Band charts and restricted edits. |
| **Audio** | Web Audio API | Sample-accurate metronome scheduling. |
| **State** | `localStorage` + Firebase | Cached Band reading and separate Personal storage. |
| **Offline** | Service worker + cached app shell | App shell cached; works at the gig with no wifi. |
| **UI** | Vanilla JS + Custom CSS | Tiny bundle, CSS custom properties, dark & light themes. |
| **Fonts** | Inter (UI) + IBM Plex Mono (chords) | Maximum chord-chart legibility. |

---

## 🏃 Run locally

The page markup lives in `index.html`. `js/app.js` starts the player and loads `personal-sync.js` only for the Personal library.

| Folder | Responsibilities |
|---|---|
| `js/core/` | DOM references, preferences, shortcuts and Firebase configuration |
| `js/data/` | Import formats, local storage and Band sync |
| `js/music/` | Chord parsing, Nashville numbers and guitar shapes |
| `js/player/` | Stage controls, chart position, playback, metronome, video and screen wake lock |
| `js/ui/` | Chart rendering, library, dialogs and responsive controls |

When adding a module or stylesheet, include it in `APP_SHELL` in `sw.js` and update the cache name for the release. Run `node tools/test-offline.cjs` with Playwright and Chromium installed to verify an offline reload.

### 1. Clone

```bash
git clone https://github.com/macchant/Riffdeck.git
cd Riffdeck
```

### 2. Serve over HTTP

ES modules and the service worker require HTTP on localhost or HTTPS. Avoid `file://`, and start a local server.

```bash
# Python
python -m http.server 8080 --bind 127.0.0.1

# or Node
npx http-server -a 127.0.0.1 -p 8080
```

Open `http://localhost:8080`.

### 3. (Optional) point at your own Firebase

The bundled web configuration points to a public Band library. For your own deployment use a separate project and keep credentials and backups outside the web root.

1. Create a Realtime Database and enable Google sign-in. Authorize the hosting domain and set the public web configuration in `js/core/config.js`.
2. Review `database.rules.json`. Songs and setlists are publicly readable. The root and editor directory are restricted. A private band needs a different read policy.
3. Back up data and rules before changing an existing instance. Review any existing role entries. Test against a loopback Database emulator on port 9104 with project ID `demo-riffdeck`. Run `node tools/test-band-rules.cjs` then `node tools/test-band-access.cjs` with Firebase 11.10, @firebase/rules-unit-testing 4 and Playwright installed.
4. Deploy only Realtime Database rules. Verify public root access is denied before using an administrator account in Firebase Console to set `bandRoles/<encoded-address>` to the string `owner`. Lowercase the verified Google email and replace every dot with a comma. Never store real roles in Git or expose them through public paths. Only administrators can assign or change ownership.
5. Sign in on Band to manage invited editors. Personal sign-in, local history and Firestore rules are independent.

### 4. Deploy

Push to GitHub. In **Settings → Pages**, set source to the `main` branch. Done.

---

## ⌨️ Keyboard shortcuts

Choose **Stage** to lock editing, chord diagrams and accidental seeking. Playback, song changes, section jumps and speed remain accessible. Use the lock button or **L** to unlock, and **Esc** to leave Stage. The app requests a screen wake lock while Stage or auto-scroll is active on supported devices.

Pedals that send keyboard events use the same controls. Page Up and Page Down move by section, or by 80% of a screen on charts without section headings.

| Key | Action | Key | Action |
|---|---|---|---|
| `Space` | Play / pause auto-scroll | `M` | Toggle metronome |
| `↑` / `↓` | Increase / decrease scroll speed | `[` / `]` | BPM −1 / +1 |
| `Page Up` / `Page Down` | Previous / next section | `L` | Toggle Stage lock |
| `J` / `K` or `←` / `→` | Prev / next song | `−` / `=` | Transpose −1 / +1 |
| `V` | Toggle YouTube panel | `0` | Reset transpose |
| `S` | Open setlist | `N` | New song |
| `E` | Edit current song | `F` | Toggle fullscreen |
| `/` | Focus search | `Esc` | Close panel |
| `?` | Show this list | | |

---

## 🗄️ Data model

### Song — `setlist/{songId}`
```json
{
  "id": "s_a1b2c3d4",
  "title": "Starlight",
  "artist": "Muse",
  "key": "B",
  "bpm": 122,
  "duration": "3:42",
  "youtube_id": "Pgum6OT_VH8",
  "content": "[Verse 1]\n[B]Far away...",
  "updatedAt": 1714291200000
}
```

### Setlist — `setlists/{listId}`
```json
{
  "id": "sl_friday1",
  "name": "Friday Night Acoustic",
  "songIds": ["s_a1b2", "s_c3d4", "s_e5f6"],
  "updatedAt": 1714291200000
}
```

The virtual `"all"` setlist is computed client-side and contains every song in the library, sorted alphabetically.

---

## 🗺️ Roadmap

- [ ] **v1.8** — backing-track audio (per-song MP3 + lockscreen / Media Session controls)
- [ ] **v1.9** — section quick-jump pills above the chart
- [ ] **v2.0** — band sync ("Stage Sync") — multi-device scroll position via Firebase
- [ ] **v2.1** — chord diagrams on tap, role views (singer / guitarist / drummer)
- [ ] **Future** — AI chord-from-YouTube extraction, count-in metronome, MIDI pedalboard, native iOS / Android wrapper

---

## 📜 Changelog

### Unreleased

- Added eight-version Personal backup history, full JSON restore and optional Google account sync with Firestore ownership checks.

- Protected unsaved edits when dismissing the song editor and kept keyboard shortcuts inactive inside dialogs.
- Added YouTube URL support, preserved video IDs during chart-only reimports and improved low-speed scrolling.

- Added local Japanese and Korean lyric readings, three display modes and editable companion lyrics.

- Separate Personal songs and setlists from Band sync, migrate local Japan data and filter songs by category or favorites.
- **Light theme legibility pass** — secondary text was set in gray-400 on light surfaces (~2:1 contrast, effectively unreadable for the small labels: drop-zone hint, stat labels, artist lines, form hints). Fixed by darkening the muted text ramp (`--fg-3` → `#4b5563`, `--fg-4` → `#5b6472`), darkening the amber "duplicate" stat colour, giving the drop zone a visible dashed edge, and fixing the track-pill values that were hard-coded to white (invisible on light pills). Every light-theme text now passes WCAG AA (≥ 4.5:1); the dark theme is untouched.
- **Bulk import / export** — a "Bulk import" button in the sidebar takes many songs at once: a `.json` library, or a batch of ChordPro `.pro` / `.chopro` / `.txt` files. Duplicate preview (new / duplicate / skipped), skip-or-overwrite policy, target library or setlist, plus **Export library** and a **JSON template** download. Imports are additive — nothing already in your library is ever removed.

### v1.7 — BPM nudge + mobile coach mark
- Removed TAP tempo (confused first-time users).
- Added BPM nudge buttons (`−` / `+`, hold to auto-repeat, range 20–300).
- Added `[` / `]` shortcuts.
- First-time mobile coach mark points new users at the hamburger menu.

### v1.6 — Print feature
- New print button → clean black-on-white chord chart for paper or PDF.
- Print-only header (title, artist, key, BPM, duration, capo / transpose).
- Nuclear-reset stylesheet strips every screen color and UI chrome.

### v1.0 — Premium SaaS rebuild
- From-scratch redesign with the core feature set every gigging musician actually needs.
- Slate + electric violet palette, Inter + JetBrains Mono, full dark mode (WCAG AA).

---

## 🤝 Contributing

PRs welcome. Please:
1. Open an issue first if it's a bigger feature.
2. Match the existing vanilla-JS style (no build step).
3. Test on a phone before submitting — half the users are on stage with one.

---

## 📄 License

MIT. Use it, fork it, gig with it. See [LICENSE](LICENSE).

---

<sub>Built by [@macchant](https://github.com/macchant) — because I needed it for my next gig.</sub>
