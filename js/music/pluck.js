// Karplus–Strong. Fractional delay compensates for the half-sample
// delay of the smoothing filter. Identical excitation on each replay.
function stringVoice(hz,rate,length,seed){
  const period=rate/hz, n=Math.floor(period-.5), frac=period-.5-n;
  const y=new Float32Array(length);
  let mean=0;
  for(let i=0;i<n;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    y[i]=seed/2147483648-1;
    mean+=y[i]/n;
  }
  for(let i=0;i<n;i++) y[i]-=mean;
  const decay=Math.exp(-3.3/hz);
  for(let i=n;i<length;i++){
    const j=i-n;
    const a=y[j], prev=y[j>0?j-1:n-1], prev2=y[j>1?j-2:n+j-2];
    y[i]=decay*.5*((1-frac)*a+prev+frac*prev2);
  }
  let smooth=0;
  for(let i=0;i<length;i++){
    smooth+=.24*(y[i]-smooth);
    y[i]=smooth*Math.min(1,i/(rate*.002),(length-1-i)/(rate*.04));
  }
  return y;
}

export function pluck(frets,tuning,rate) {
  const mix=new Float32Array(Math.round(rate*2));
  frets.forEach((f,i)=>{
    if(f==null) return;
    const hz=440*2**((tuning[i]+f-69)/12);
    const voice=stringVoice(hz,rate,mix.length,8731+i*1871);
    for(let j=0;j<mix.length;j++) mix[j]+=voice[j];
  });
  // Match energy across shapes while preserving peak headroom.
  let energy=0,peak=0;
  for(const v of mix){energy+=v*v;peak=Math.max(peak,Math.abs(v));}
  if(peak){
    const gain=Math.min(.028/Math.sqrt(energy/mix.length),.8/peak);
    for(let j=0;j<mix.length;j++) mix[j]*=gain;
  }
  return mix;
}
