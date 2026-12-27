import { guitarShapes, chartChord } from '../music/guitar.js';
import { pluck } from '../music/pluck.js';
import { chordContext, tuning } from './fretboard.js';

// Keep register, bass, string count and fingering constant except the third.
export function earPair(pc) {
  const root=['C','Db','D','Eb','E','F','F#','G','Ab','A','Bb','B'][pc];
  return ['', 'm'].map(quality=>{
    const symbol=root+quality;
    return {symbol,info:chartChord(symbol),shape:guitarShapes({pc,quality})[0]};
  });
}

export function earSession({box,index,add,button,draw,stats,count,shuffle,dialog}) {
  const roots=[...new Set([...index.entries.values()].map(entry=>entry.rootPc))];
  const fallback=[4,9,2,7,0].filter(pc=>!roots.includes(pc));
  let source, generation=0, playing, shortcut;
  const events=new AbortController();
  function stop(){
    generation++;
    if(source){
      source.onended=null;
      source.stop();
      source.disconnect();
      source=null;
    }
    playing?.classList.remove('sounding');
    playing=null;
  }
  function reset(){
    stop();
    shortcut=null;
    box.replaceChildren();
    dialog.scrollTop=0;
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();},{signal:events.signal});
  dialog.addEventListener('keydown',e=>{
    if(!shortcut||e.ctrlKey||e.altKey||e.metaKey||e.repeat)return;
    if(['1','2','r','R'].includes(e.key)){
      e.preventDefault();
      shortcut(e.key.toLowerCase());
    }
  },{signal:events.signal});

  function round(items=[...shuffle(roots),...shuffle(fallback)].slice(0,5).map(pc=>({pc,answer:Math.floor(Math.random()*2)}))){
    const missed=[];
    let i=0;
    function question(){
      reset();
      const {pc,answer}=items[i];
      const pair=earPair(pc), target=pair[answer];
      const buffers=new Map();
      let answered=false;
      add('p','Ear training  ·  '+(i+1)+' / '+items.length,'eyebrow');
      const title=add('h2','Major or minor?');
      title.tabIndex=-1;
      title.focus({preventScroll:true});
      const progress=add('div','','steps');
      items.forEach((item,j)=>add('i','',missed.includes(item)?'filled miss':j<=i?'filled':'',progress));
      const listen=add('div','','ear-listen');
      const play=button('',()=>hear(answer,play),'ear-play',listen);
      const bars=add('span','','ear-wave',play);
      bars.setAttribute('aria-hidden','true');
      for(const h of [8,15,28,42,22,14,34,50,29,18,24,12,7]){
        add('i','','',bars).style.height=h+'px';
      }
      const label=add('span','Play chord','',play);
      const options=add('div','','ear-options');
      const note=add('p','Listen first. Replay as often as you like.','feedback');
      note.setAttribute('role','status');
      const error=add('div','','ear-error');
      error.setAttribute('role','alert');
      const answers=['Major','Minor'].map((name,j)=>{
        const b=button(name,()=>choose(j),'',options);
        b.disabled=true;
        return b;
      });
      shortcut=key=>key==='r'?play.click():answers[Number(key)-1].click();

      async function hear(j,b){
        stop();
        const id=generation;
        error.textContent='';
        try{
          const ctx=chordContext();
          await ctx.resume();
          if(id!==generation || !dialog.open || document.hidden)return;
          if(ctx.state!=='running')throw Error('Audio suspended');
          if(!buffers.has(j)){
            const samples=pluck(pair[j].shape,tuning,ctx.sampleRate);
            const buf=ctx.createBuffer(1,samples.length,ctx.sampleRate);
            buf.copyToChannel(samples,0);
            buffers.set(j,buf);
          }
          source=ctx.createBufferSource();
          source.buffer=buffers.get(j);
          source.connect(ctx.destination);
          playing=b;
          b.classList.add('sounding');
          source.onended=()=>{if(id===generation)stop();};
          source.start();
          if(!answered){
            label.textContent='Replay chord';
            answers.forEach(option=>option.disabled=false);
            note.textContent='Choose the sound you heard.';
          }
        }catch{
          if(id!==generation)return;
          stop();
          error.textContent='Audio unavailable. Check your output and tap play again.';
        }
      }
      function choose(j){
        if(answered || answers[j].disabled)return;
        answered=true;
        stop();
        const hit=j===answer;
        if(!hit)missed.push(items[i]);
        stats(d=>{d.total=count(d.total)+1;d.right=count(d.right)+Number(hit);});
        title.textContent=(hit?'Correct · ':'Answer · ')+target.symbol;
        const names=['major','minor'];
        function explain(k){
          const item=pair[k], [root,third]=item.info.notes;
          listen.replaceChildren();
          draw(item,false,listen);
          note.textContent=item.info.notes.join(' · ')+'  —  '+third+' is the '+names[k]+' third, '+(k?3:4)+' semitones above '+root+'.';
        }
        explain(answer);
        options.replaceChildren();
        const compare=pair.map((item,k)=>{
          const b=button('▶  '+item.symbol+(k===answer?' · Answer':''),()=>{
            explain(k);
            compare.forEach((btn,n)=>btn.setAttribute('aria-pressed',String(n===k)));
            hear(k,b);
          },k===answer?'target':'',options);
          b.setAttribute('aria-pressed',String(k===answer));
          return b;
        });
        shortcut=key=>compare[key==='r'?answer:Number(key)-1].click();
        const next=button(i+1<items.length?'Next question':'See results',()=>{
          if(++i<items.length)return question();
          reset();
          add('p','Ear training · Round complete','eyebrow');
          add('h2',(items.length-missed.length)+' / '+items.length+' correct');
          add('p',missed.length?'Review '+missed.map(m=>earPair(m.pc)[m.answer].symbol).join(', '):'You heard every third correctly.','feedback');
          if(missed.length)button('Retry missed chords',()=>round(shuffle(missed)));
          button('New round',()=>round(),missed.length?'secondary':'primary');
          box.querySelector('button').focus();
        });
        next.focus({preventScroll:true});
        next.scrollIntoView({block:'nearest'});
      }
    }
    question();
  }
  round();
  return ()=>{events.abort();stop();};
}
