import { earSession } from './ear.js';
import { describeChord } from '../music/chord-details.js';
import { fretboard } from './fretboard.js';

function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length-1; i>0; i--) {
    const j = Math.floor(Math.random()*(i+1));
    [copy[i],copy[j]] = [copy[j],copy[i]];
  }
  return copy;
}

// Keep one spelling per sounding pitch set and bass. Reject incomplete
// voicings so even a hidden diagram has one unambiguous answer.
export function trainingPool(index) {
  const seen = new Set(), pool = [];
  const tuning = [40,45,50,55,59,64];
  for (const entry of index.entries.values()) {
    const {info, shapes} = describeChord(entry.symbol);
    const key = info.bass + ':' + [...info.tones].sort((a,b)=>a-b).join(',');
    if (seen.has(key)) continue;
    const shape = shapes.find(frets=>{
      const notes = frets.flatMap((f,i)=>f==null?[]:[tuning[i]+f]);
      const tones = new Set(notes.map(n=>n%12));
      return Math.min(...notes)%12===info.bass && tones.size===info.tones.length &&
        info.tones.every(pc=>tones.has(pc));
    });
    if (shape) {
      seen.add(key);
      pool.push({symbol:entry.symbol, id:entry.id, info, shape});
    }
  }
  return pool;
}

export function openTrainer(dialog,index,scope,mode) {
  const pool = trainingPool(index);
  const storageKey = 'riff.trainer.v1.'+scope.toLowerCase();
  // Static template only. Library content never goes through innerHTML.
  dialog.innerHTML = `
    <header><button class="icon" aria-label="Back to chord library" autofocus><svg class="back"><use href="#arr"/></svg></button>
      <strong>Chord trainer</strong><span class="source"></span></header>
    <section class="practice">
      <div class="modes"><button data-tab="quiz">Diagram quiz</button><button data-tab="ear">Ear training</button><button data-tab="switch">Changes</button></div>
      <div class="exercise"></div><p class="record"></p>
    </section>`;
  const find = q => dialog.querySelector(q);
  const box = find('.exercise');
  find('.source').textContent = scope+' · '+(mode==='played'?'As played':'Original');
  find('.icon').onclick = ()=>dialog.close();
  let clock, active, saveFailed = false;
  const keyForTab = () => active?.dataset.tab==='ear' ? storageKey+'.ear' : storageKey;
  let release;
  function read() {
    try {
      const data = JSON.parse(localStorage.getItem(keyForTab()));
      if (data && typeof data==='object' && !Array.isArray(data)) return data;
    } catch { saveFailed=true; }
    return {};
  }
  const count = n => Number.isSafeInteger(n) && n>0 ? n : 0;
  function stats(update) {
    const data = read();
    if (update) {
      update(data);
      try { localStorage.setItem(keyForTab(),JSON.stringify(data)); }
      catch { saveFailed=true; }
    }
    const score = count(data.total) ? count(data.right)+' of '+count(data.total)+' correct' : 'First round';
    find('.record').textContent = saveFailed ? 'Local progress unavailable' :
      scope+' · '+(active?.dataset.tab==='switch'?'Pair records':score)+' · This browser';
    return data;
  }
  function add(tag,text,cls='',parent=box) {
    const el=document.createElement(tag);
    el.className=cls;
    el.textContent=text;
    parent.append(el);
    return el;
  }
  function button(label,fn,cls='primary',parent=box) {
    const b=add('button',label,cls,parent);
    b.onclick=fn;
    return b;
  }
  function clear() {
    clearInterval(clock);
    release?.();
    release=null;
    box.replaceChildren();
    dialog.scrollTop=0;
  }
  function draw(item,hidden=false,parent=box) {
    const board=add('div','','training-board',parent);
    board.append(fretboard(item.shape,item.info,board.clientWidth,hidden));
    return board;
  }
  function quiz(round=shuffle(pool).slice(0,5)) {
    let i=0;
    const missed=[];
    function question() {
      clear();
      const answer=round[i];
      add('p','Question '+(i+1)+' / '+round.length,'eyebrow');
      const heading=add('h2','Which chord is this?');
      heading.tabIndex=-1;
      const steps=add('div','','steps');
      for (const chord of round) add('i','',missed.includes(chord)?'miss':'',steps);
      for (const step of [...steps.children].slice(0,i+1)) step.classList.add('filled');
      const board=draw(answer,true);
      const choices=add('div','','answers');
      const feedback=add('p',matchMedia('(max-width:560px)').matches ? 'Tap the matching chord.' : 'Choose a chord or use the number keys.','feedback');
      feedback.setAttribute('role','status');
      let answered=false;
      const options=shuffle([answer,...shuffle(pool.filter(c=>c!==answer)).slice(0,3)]);
      function choose(pick) {
        if (answered) return;
        answered=true;
        const hit=pick===answer;
        if (!hit) missed.push(answer);
        stats(d=>{d.total=count(d.total)+1; d.right=count(d.right)+Number(hit);});
        board.replaceChildren(fretboard(answer.shape,answer.info,board.clientWidth));
        [...choices.children].forEach((b,j)=>{
          b.disabled=true;
          if(options[j]===answer) b.classList.add('correct');
          else if(options[j]===pick) b.classList.add('wrong');
        });
        feedback.textContent=(hit?'Correct · ':'Answer · ')+answer.symbol+'  —  '+answer.info.notes.join(' · ');
        const action=button(i+1===round.length?'See results':'Next question',()=>{
          if (++i<round.length) return question();
          clear();
          add('p','Round complete','eyebrow');
          add('h2',(round.length-missed.length)+' / '+round.length+' correct');
          add('p',missed.length?'Review '+missed.map(c=>c.symbol).join(', '):'You recognised every shape.','feedback');
          if(missed.length) button('Retry missed chords',()=>quiz(shuffle(missed)));
          button('New round',()=>quiz(),missed.length?'secondary':'primary');
          box.querySelector('button').focus();
        });
        action.focus({preventScroll:true});
        action.scrollIntoView({block:'nearest'});
      }
      options.forEach((option,j)=>{
        const b=button(option.symbol,()=>choose(option),'',choices);
        b.prepend(Object.assign(document.createElement('small'),{textContent:j+1}));
      });
      heading.focus({preventScroll:true});
    }
    question();
  }

  function changes() {
    clear();
    add('p','30 seconds · Standard tuning','eyebrow');
    add('h2','Clean chord changes');
    const pair=add('div','','pair');
    const menus=[0,1].map(i=>{
      const col=add('div','','',pair);
      const select=add('select','','',col);
      select.setAttribute('aria-label',i?'Second chord':'First chord');
      pool.forEach((item,j)=>select.add(new Option(item.symbol,j)));
      select.value=i;
      select.onchange=refresh;
      return select;
    });
    const result=add('p','','feedback');
    result.setAttribute('role','status');
    const controls=add('div','','change-controls');
    function refresh() {
      clearInterval(clock);
      controls.replaceChildren();
      const items=menus.map(select=>pool[+select.value]);
      menus.forEach((select,i)=>{
        select.disabled=false;
        select.nextElementSibling?.remove();
        draw(items[i],false,select.parentElement);
      });
      if(items[0]===items[1]) {
        result.textContent='Choose two different chords.';
        return;
      }
      const key='best.'+items.map(c=>c.id).sort().join('/');
      const best=count(stats()[key]);
      result.textContent='Count each clean switch. Enter your total when time is up.'+(best?' Best: '+best:'');
      button('Start 30 seconds',()=>{
        menus.forEach(s=>s.disabled=true);
        controls.replaceChildren();
        const display=add('output','30','',controls);
        display.setAttribute('aria-live','off');
        const end=performance.now()+30000;
        result.textContent='Switch back and forth at your own pace.';
        button('Cancel',refresh,'secondary',controls);
        controls.scrollIntoView({block:'nearest'});
        clock=setInterval(()=>{
          const left=Math.ceil((end-performance.now())/1000);
          if (left>0) { display.textContent=left; return; }
          clearInterval(clock);
          result.textContent='Time! How many clean changes?';
          controls.replaceChildren();
          const input=add('input','','',controls);
          Object.assign(input,{type:'number',min:'0',max:'999',required:true,inputMode:'numeric'});
          input.setAttribute('aria-label','Clean changes');
          button('Save result',()=>{
            if (!input.reportValidity()) return;
            const n=Number(input.value);
            const record=stats(d=>{d[key]=Math.max(n,count(d[key]));});
            refresh();
            result.textContent='This round: '+n+' · Best for this pair: '+record[key];
          },'primary',controls);
          button('Discard',refresh,'secondary',controls);
          input.focus();
        },150);
      },'primary',controls);
    }
    refresh();
  }
  dialog.showModal();
  const tabs=[...dialog.querySelectorAll('[data-tab]')];
  for(const tab of tabs) tab.onclick=()=>{
    if(active===tab) return;
    clear();
    active=tab;
    stats();
    tabs.forEach(b=>b.setAttribute('aria-pressed',String(b===tab)));
    if(tab.dataset.tab==='ear'){
      release=earSession({box,index,add,button,draw,stats,count,shuffle,dialog});
    } else if(pool.length<2){
      add('h2','Add a few chords');
      add('p','This exercise needs two distinct playable shapes. Try Ear training or add a song with chords like [G] and [Am].','feedback');
      button('Back to library',()=>dialog.close());
    } else if(tab.dataset.tab==='quiz') quiz();
    else changes();
  };
  tabs[0].click();
  dialog.onkeydown=e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.repeat||active?.dataset.tab!=='quiz')return;
    if(/^[1-4]$/.test(e.key)) find('.answers')?.children[+e.key-1]?.click();
  };
  dialog.addEventListener('close',()=>{
    clear();
    dialog.onkeydown=null;
    dialog.replaceChildren();
  },{once:true});
}
