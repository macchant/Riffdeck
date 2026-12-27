import { test } from 'node:test';
import assert from 'node:assert/strict';
import { earPair } from '../js/ui/ear.js';
import { tuning } from '../js/ui/fretboard.js';
import { pluck } from '../js/music/pluck.js';

test('12 major/minor pairs keep bass, register and strings. Only the third moves',()=>{
  for(let pc=0;pc<12;pc++){
    const [maj,min]=earPair(pc);
    assert.deepEqual(maj.info.tones,[pc,(pc+4)%12,(pc+7)%12]);
    assert.deepEqual(min.info.tones,[pc,(pc+3)%12,(pc+7)%12]);
    for(const chord of [maj,min]){
      const notes=chord.shape.flatMap((f,i)=>f===null?[]:[tuning[i]+f]);
      assert.equal(Math.min(...notes)%12,pc);
      assert.deepEqual(new Set(notes.map(n=>n%12)),new Set(chord.info.tones));
    }
    assert.deepEqual(maj.shape.map((f,i)=>f==null?null:(tuning[i]+f)%12===(pc+4)%12?f-1:f),min.shape);
  }
});

test('all 24 guitar voicings render within audio headroom at 44.1 and 48 kHz',()=>{
  for(const rate of [44100,48000]){
    for(let pc=0;pc<12;pc++){
      for(const {shape} of earPair(pc)){
        const y=pluck(shape,tuning,rate);
        assert.equal(y.length,rate*2);
        let peak=0,sum=0;
        for(const v of y){ peak=Math.max(peak,Math.abs(v)); sum+=v*v; }
        assert(peak<.81);
        assert(Math.abs(Math.sqrt(sum/y.length)-.028)<.0001);
      }
    }
  }
});
