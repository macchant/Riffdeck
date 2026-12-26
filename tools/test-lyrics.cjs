// Run from the repository root with Playwright and Chromium installed.
const {chromium} = require('playwright');
const assert=require('node:assert/strict');
(async()=>{
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try{
const p=await b.newPage({serviceWorkers:'block'});
p.setDefaultTimeout(3000);
const errors=[];
p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
await p.route('**/*',r=>{
const u=new URL(r.request().url());
if(u.hostname==='localhost'&&['/','/vendor/latin.js','/vendor/jp-readings.js'].includes(u.pathname))return r.fulfill({path:u.pathname==='/'?'index.html':u.pathname.slice(1)});
if(/firebase/.test(u.href))errors.push('Firebase');
return r.abort();
});
await require('./workspace-assets.cjs')(p);
await p.goto('http://localhost:8123/?library=personal');
const items=[
{title:'A',language:'ja',content:'[Verse 1]\n[C]君と[G]歩いた道\nこんにちは\n[Am] [F]\nカタカナ'},
{title:'B',language:'ko',content:'[Intro]\n[D]안녕하세요 [F#m]사랑해요\nHello world'},
{title:'C',categories:['Japanese'],content:'[C]Kimi to [G]aruita michi'},
{title:'D',content:'[D]Other'},
{title:'E',content:'[A]こんにちは [G]せかい',romanization:'Konnichiwa |sekai'},
{title:'F',language:'ko',content:'[D]saranghae',originalLyrics:'사랑해'}
];
await p.click('#library-actions summary');
await p.click('#btn-import');await p.setInputFiles('#import-file',{name:'test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(items))});await p.click('#import-run');
async function showView(){
  if(!await p.isVisible('#view-size')) await p.click('#view-options summary');
}
const mode=async m=>{await showView();await p.click('[data-lyrics="'+m+'"]');await p.keyboard.press('Escape')}, chart=()=>p.locator('#ui-tabs').innerText(),song=i=>p.locator('.song-row').nth(i).click();
await mode('both');await p.waitForSelector('.reading');
assert.equal(await p.locator('.reading').count(),3);
assert.match(await chart(),/kimi to aruita michi/);assert.match(await chart(),/aruita/);assert.match(await chart(),/katakana/);
await mode('romanization');assert.doesNotMatch(await chart(),/[君道]/);
await p.click('#btn-trans-up');assert.equal(await p.locator('.syl-chord').first().innerText(),'C#');
await song(1);assert.match(await chart(),/annyeonghaseyo/);
await mode('both');assert.match(await chart(),/사랑해요/);assert.equal(await p.locator('.reading').count(),1);
await song(2);assert.equal(await p.isDisabled('[data-lyrics="both"]'),true);await p.click('#btn-edit');await p.fill('#edit-reading','君と|歩いた道');await p.click('#editor-save');await mode('both');assert.match(await chart(),/君と/);assert.match(await chart(),/Kimi/);
await song(3);assert.equal(await p.isVisible('#lyrics-tools'),false);
await song(4);
assert.deepEqual(await p.locator('#ui-tabs .aligned .reading').allTextContents(), ['Konnichiwa','sekai']);
await song(5);assert.match(await chart(),/사랑해/);assert.match(await chart(),/saranghae/);
await p.reload();await p.waitForSelector('.reading');assert.equal(await p.getAttribute('[data-lyrics="both"]','aria-pressed'),'true');
for(const width of [320,360,390,768,1280]){
await p.setViewportSize({width,height:700});await p.waitForTimeout(160);
assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth && dom.tabPanel.scrollWidth<=dom.tabPanel.clientWidth),true,'overflow at '+width);
}
assert.deepEqual(errors,[]);console.log('PASS');
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
