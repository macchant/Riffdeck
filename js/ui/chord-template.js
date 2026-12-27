// Static markup only. Song and chord data are added as text nodes.
export const markup = `<svg class="defs" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <symbol id="find" viewBox="0 0 24 24"><circle cx="10" cy="10" r="7"/><path d="M15.5 15.5 21 21"/></symbol>
  <symbol id="right" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></symbol>
  <symbol id="down" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></symbol>
  <symbol id="close" viewBox="0 0 24 24"><path d="m6 6 12 12M6 18 18 6"/></symbol>
  <symbol id="sound" viewBox="0 0 24 24"><path d="M3 10v4m4-8v12m5-15v18m5-15v12m4-8v4"/></symbol>
  <symbol id="sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"/></symbol>
  <symbol id="moon" viewBox="0 0 24 24"><path d="M20.5 14.2A9 9 0 0 1 9.8 3.5a9 9 0 1 0 10.7 10.7Z"/></symbol>
  <symbol id="book" viewBox="0 0 24 24"><path d="M4 4v16M9 4v16m5-15 5 14"/></symbol>
  <symbol id="arr" viewBox="0 0 24 24"><path d="M4 12h16m-7-7 7 7-7 7"/></symbol>
</svg>
<header>
  <button id="exit" class="icon" aria-label="Back to player" title="Back to player" autofocus><svg class="back"><use href="#arr"/></svg></button>
  <div class="brand"><i></i>Riff<em>Deck</em></div>
  <span class="page">Chord library</span>
  <span class="source"><svg><use href="#book"/></svg><span id="scope"></span></span>
  <button id="train" aria-haspopup="dialog">Train <svg><use href="#arr"/></svg></button>
  <button id="theme" class="icon" aria-label="Switch to light theme"><svg><use href="#sun"/></svg></button>
</header>
<div class="layout">
  <aside id="rail" aria-label="Chord browser">
    <div id="browser">
      <div class="searchrow"><label class="search"><svg><use href="#find"/></svg><input id="query" type="search" aria-label="Search chords" placeholder="Search chords" autocomplete="off" spellcheck="false"><kbd>/</kbd></label><button class="icon mobile" id="cancel" aria-label="Close chord browser"><svg><use href="#close"/></svg></button></div>
      <div class="sortrow">
      <label class="sort"><select aria-label="Sort chords" id="sort"><option value="most">Most used</option><option value="name">A to Z</option></select><svg><use href="#down"/></svg></label>
      <span>Songs</span></div>
      <div id="chords" aria-label="Chords in this library"></div>
      <p id="empty" hidden>No matching chords. Try a root like G or a suffix like maj7.</p>
    </div>
  </aside>
  <main id="main">
    <div class="inner">
      <div class="top">
        <button id="browse" class="mobile" aria-haspopup="dialog"><svg><use href="#find"/></svg>Find chord</button>
        <div class="modes" role="group" aria-label="Chord source">
          <button data-mode="original" aria-pressed="true" title="Use chords as written">Original</button>
          <button data-mode="played" aria-pressed="false" title="Apply the saved transpose of each song">As played</button>
        </div>
      </div>
      <p id="blank" role="status" hidden></p>
      <div class="hero">
        <div><h1 id="symbol" aria-live="polite"></h1><p id="quality"></p></div>
        <button id="hear"><svg><use href="#sound"/></svg><span>Hear chord</span></button>
      </div>
      <div class="instrument">
        <section class="guitar">
          <div class="subhead"><h2>Guitar</h2><span class="tuning">Standard tuning</span>
            <div class="stepper"><button class="icon" id="prev" aria-label="Previous guitar position"><svg class="back"><use href="#right"/></svg></button><span id="pos"></span><button class="icon" id="next" aria-label="Next guitar position"><svg><use href="#right"/></svg></button></div>
          </div>
          <div id="board"></div>
          <div class="legend"><span class="root">Root</span><span class="tone">Chord tone</span><span class="open">Open</span><span class="mute">Muted</span><output id="frets" aria-label="Frets, from low E to high E"></output></div>
        </section>
        <section class="notes"><div class="subhead"><h2>Chord tones</h2><span id="formula"></span></div><div id="tones"></div></section>
      </div>
      <section class="usage">
        <div class="subhead"><h2 id="used"></h2><span id="context"></span></div>
        <div id="songs"></div>
      </section>
    </div>
  </main>
</div>
<dialog id="trainer" aria-label="Chord trainer"></dialog>
<dialog id="picker" aria-label="Browse chords"></dialog>
<dialog id="sheet" aria-labelledby="songTitle">
  <div class="sheetHeader"><div><h2 id="songTitle"></h2><p id="songArtist"></p></div><button id="dismiss" class="icon" aria-label="Close song"><svg><use href="#close"/></svg></button></div>
  <div id="sheetInfo"></div>
  <div id="chart" tabindex="0" aria-label="Read-only chord chart"></div>
  <div class="sheetFoot"><span id="which" aria-live="polite"></span><button id="another">Next match <svg><use href="#arr"/></svg></button></div>
</dialog>
<p id="notice" role="status"></p>`;
