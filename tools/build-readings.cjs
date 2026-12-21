// Optional rebuild from repo root. Install the pinned packages in a temporary directory
// npm i --ignore-scripts wanakana@5.3.1 @romanize/korean@0.1.3 kuromoji@0.1.2 esbuild@0.25.12
// node tools/build-readings.cjs <temporary directory>
const {createRequire} = require('node:module');
const {resolve, dirname} = require('node:path');
const fs = require('node:fs');
const deps = createRequire(resolve(process.argv[2], 'package.json'));
const root = dirname(deps.resolve('kuromoji/package.json'));
const read = name => require('node:zlib').gunzipSync(fs.readFileSync(resolve(root, 'dict', name+'.dat.gz')));
const info = read('tid'), pos = read('tid_pos');
const readings = new Map();
for (let i=0; i+10<=info.length; i+=10) {
  const start = info.readUInt32LE(i+6);
  if (!start && i) break;
  const fields = pos.toString('utf8',start,pos.indexOf(0,start)).split(',');
  let word = fields[0], kana = fields[8];
  if (!kana || fields[2]==='固有名詞' || !/^[一-龯々ぁ-んァ-ンー]+$/.test(word) || !/[一-龯]/.test(word) || !/^[ァ-ヶー]+$/.test(kana)) continue;
  // Collapse conjugations sharing a stem. Keep at least one kana after the kanji.
  while (/[ぁ-ん]{2}$/.test(word) && word.charCodeAt(word.length-1)+96===kana.charCodeAt(kana.length-1)) {
    word=word.slice(0,-1);
    kana=kana.slice(0,-1);
  }
  const cost=info.readInt16LE(i+4);
  if (!readings.has(word) || cost<readings.get(word).cost) readings.set(word,{kana,cost});
}
const entries = [...readings].map(([word,{kana}])=>word+' '+kana);
fs.mkdirSync('vendor',{recursive:true});
fs.writeFileSync('vendor/jp-readings.js','// Derived from IPADIC. See NOTICES.txt\nwindow.jpReadings='+JSON.stringify(entries.join('\n'))+';\n');
const korean = fs.readFileSync(deps.resolve('@romanize/korean'),'utf8').replace('var B=require("node:module");','');
deps('esbuild').buildSync({
  stdin:{contents:"export {toRomaji} from 'wanakana'; export const romanize=(()=>{const module={exports:{}}; " + korean + ";return module.exports.romanize})();",resolveDir:resolve(process.argv[2])},
  bundle:true,globalName:'RiffLatin',minify:true,format:'iife',outfile:'vendor/latin.js',
  banner:{js:'// WanaKana 5.3.1 and @romanize/korean 0.1.3. See NOTICES.txt'}
});
const mit=fs.readFileSync(resolve(dirname(deps.resolve('wanakana')),'../LICENSE'),'utf8');
fs.writeFileSync('vendor/NOTICES.txt','WanaKana 5.3.1\n'+mit+'\n@romanize/korean 0.1.3\n'+mit.replace(/Copyright[^\n]+/,'Copyright (c) Kenneth Tang')+'\nIPADIC readings extracted from kuromoji 0.1.2, filtered and deduplicated\n'+fs.readFileSync(resolve(root,'NOTICE.md'),'utf8'));
