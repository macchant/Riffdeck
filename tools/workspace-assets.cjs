// Register after the page's catch-all mock. Keep browser tests fully offline.
const fs = require('node:fs');

// Test-only access to selected module exports. Production has no window test hooks.
const modules = {
  'core/dom': 'dom',
  'core/state': 'state currentSong favorites',
  'data/library': 'saveSong saveSetlist deleteSong',
  'data/format': 'extractYouTubeId',
  'ui/library': 'renderAll saveFavorites',
  'ui/chart': 'renderTabs',
  'ui/view': 'setTheme',
  'music/chords': 'SHARP_NOTES FLAT_NOTES',
  'music/nashville': 'numberKey numberedChord scaleDegrees',
  'music/guitar': 'guitarShapes chartChord chartShapes chordIntervals',
  'player/song': 'loadSong',
  'player/position': 'markPosition',
  'player/scroll': 'startScroll stopScroll'
};
const testBindings = Object.entries(modules).map(([file,names],i) =>
  "import * as test"+i+" from './"+file+".js';\n" +
  names.split(' ').map(name=>'window.'+name+' = test'+i+'.'+name+';').join('\n')
).join('\n');

module.exports = async page => {
  await page.route(/^http:\/\/(localhost|127\.0\.0\.1):\d+\/js\/(?:[\w-]+\/)?[\w-]+\.js$/, route => {
    const path = new URL(route.request().url()).pathname.slice(1);
    const send = body => route.fulfill({contentType:'application/javascript',body});
    if (path==='js/core/config.js') return send('export const firebaseConfig={projectId:"demo-riffdeck",apiKey:"demo",appId:"demo"};');
    if (path==='js/app.js') return send(fs.readFileSync(path,'utf8')+'\n'+testBindings);
    return route.fulfill({path});
  });
  await page.route(/\/(styles\/[\w-]+\.css|assets\/fonts\/[\w-]+\.woff2)$/, route => {
    const url = new URL(route.request().url());
    if (!['localhost', '127.0.0.1'].includes(url.hostname)) return route.abort();
    return route.fulfill({path:url.pathname.slice(1)});
  });
};
