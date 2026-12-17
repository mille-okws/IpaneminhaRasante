const TAU=2*Math.PI;
const clamp=x=>Math.min(1,Math.max(0,x));
function gain(c,out,amount=0){
 const n=c.createGain();n.gain.value=amount;n.connect(out);return n;
}
function filter(c,out,type,freq,q=.7){
 const n=c.createBiquadFilter();n.type=type;n.frequency.value=freq;n.Q.value=q;n.connect(out);return n;
}
// Two engine revolutions per firing cycle. Bake the irregular pulse train once,
// then drive its playback speed directly from the simulated propeller.
export function mixer(c){
 const limiter=c.createDynamicsCompressor();
 limiter.threshold.value=-12;limiter.knee.value=9;limiter.ratio.value=5;
 limiter.attack.value=.004;limiter.release.value=.17;
 limiter.connect(c.destination);
 const main=gain(c,limiter,.55),bus=gain(c,main),fx=gain(c,bus,1);
 const sr=24000,N=sr*4;
 const prop=c.createBuffer(1,N,sr),air=c.createBuffer(2,N,sr);
 const data=prop.getChannelData(0),left=air.getChannelData(0),right=air.getChannelData(1);
 let seed=21879;
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2147483648-1);
 let exhaust=0,wash=0;
 for(let i=0;i<N;i++){
  const u=TAU*i/N;
  const a=128*u+.056*Math.sin(3*u)+.021*Math.sin(19*u)+.011*Math.sin(67*u);
  const firing=3*a+.09*Math.sin(.5*a)+.07*Math.sin(1.5*a);
  const pulse=(.5+.5*Math.cos(firing))**6;
  const blade=(.5+.5*Math.cos(2*a))**3;
  exhaust+=.32*(rand()-exhaust);wash+=.09*(rand()-wash);
  const block=.28*Math.sin(firing)+.12*Math.sin(firing*2+.87)+.081*Math.sin(firing*3+.43)+.043*Math.sin(firing*5+1.8);
  const beat=.32*Math.sin(2*a+.23)+.11*Math.sin(4*a+.82)+.07*Math.sin(a)+.06*Math.sin(1.5*a);
  data[i]=Math.tanh(1.45*(block+beat+exhaust*(.17+.73*pulse)+wash*(.28+1.34*blade)))*(.93+.05*Math.sin(9*u)+.02*Math.cos(21*u));
  left[i]=rand();right[i]=rand();
 }
 function loop(buffer,to){
  const s=c.createBufferSource();s.buffer=buffer;s.loop=true;s.connect(to);s.start();return s;
 }
 const power=gain(c,bus),tone=filter(c,power,'lowpass',1400);
 const motor=loop(prop,filter(c,tone,'highpass',46));
 const gust=gain(c,bus),wind=filter(c,gust,'lowpass',1050);
 loop(air,filter(c,wind,'highpass',109));
 const wheels=gain(c,bus);
 loop(air,filter(c,wheels,'bandpass',99,.75));
 const target=(p,x,time=.075)=>p.setTargetAtTime(x,c.currentTime,time);
 function note(out,hz,end,amount,duration,delay=0,type='sine'){
  const n=c.createOscillator(),e=gain(c,out),t=c.currentTime+delay;
  n.type=type;n.frequency.setValueAtTime(hz,t);n.frequency.exponentialRampToValueAtTime(end,t+duration);
  e.gain.setValueAtTime(0,t);e.gain.linearRampToValueAtTime(amount,t+.009);
  e.gain.exponentialRampToValueAtTime(.0001,t+duration);
  n.connect(e);n.start(t);n.stop(t+duration+.01);
 }
 function burst(out,hz,amount,duration,delay=0,q=.84){
  const s=c.createBufferSource(),e=gain(c,out),t=c.currentTime+delay;
  s.buffer=air;s.connect(filter(c,e,'bandpass',hz,q));
  e.gain.setValueAtTime(0,t);e.gain.linearRampToValueAtTime(amount,t+.012);
  e.gain.exponentialRampToValueAtTime(.0001,t+duration);
  s.start(t,Math.random());s.stop(t+duration+.01);
 }
 let flaps=0,ground=false,warning=0,isPlaying=false;
 return {
  volume(v){target(main.gain,v,.018)},
  run(play,sim){
   if(play===isPlaying)return;
   isPlaying=play;
   target(bus.gain,play?1:0,play?.055:.015);
   if(play){flaps=sim.flapLevel;ground=sim.grounded;warning=0}
   if(!play&&sim.crash){
    const tree=sim.crash.includes('araucária');
    note(main,126,31,.52,.62);
    burst(main,166,2.1,.96);burst(main,tree?2900:1350,.56,.49);
    for(let i=0;i<5;i++)burst(main,tree?1700+i*245:440+i*294,.37/(1+i*.32),.23,.06+i*.069,2);
   }
  },
  score(points){
   const melody=points===500?[659,831,988,1319]:points===250?[587,740,880]:[523,784];
   burst(fx,1580,.11,.31);
   melody.forEach((f,i)=>{
    note(fx,f,f,.21,.48,i*.084);
    note(fx,f*2.006,f*2,.043,.22,i*.084);
   });
  },
  update(sim,keys){
   if(!isPlaying)return;
   const e=clamp(sim.engine),speed=clamp(sim.speed/80);
   target(motor.playbackRate,(78+196*Math.sqrt(e))/(32*TAU),.055);
   target(power.gain,.18+.39*Math.sqrt(e));
   target(tone.frequency,690+e*1730);
   target(gust.gain,.52*speed**1.7*(1+.13*Math.sin(sim.time*2.7)+.45*sim.flap));
   target(wind.frequency,530+speed*1760);
   target(wheels.gain,sim.grounded?clamp(sim.speed/21)*(keys.has('KeyB')?1.6:.95):0);
   if(sim.grounded&&!ground){burst(fx,178,1,.37);note(fx,119,54,.32,.21)}
   ground=sim.grounded;
   if(flaps!==sim.flapLevel){
    const down=sim.flapLevel>flaps;
    note(fx,down?390:270,down?272:420,.09,.86,0,'triangle');
    burst(fx,710,.22,.72);burst(fx,370,.36,.13,.54);flaps=sim.flapLevel;
   }
   if(!ground&&sim.time>=warning&&(Math.abs(sim.alpha)>.245||sim.speed>78)){
    const f=sim.speed>78?1080:730;
    note(fx,f,f,.13,.21,0,'triangle');note(fx,f,f,.11,.19,.23,'triangle');
    warning=sim.time+1.15;
   }
  }
 };
}
export function flightAudio(){
 const button=document.getElementById('mute'),slider=document.getElementById('volume');
 let ctx,mix,value=.55,muted=false;
 try{
  const saved=JSON.parse(localStorage.getItem('ipaneAudio'));
  if(saved&&typeof saved.value==='number'){value=clamp(saved.value);muted=!!saved.muted}
 }catch{}
 function sync(){
  slider.value=Math.round(value*100);
  button.textContent=muted||!value?'Ativar som':'Silenciar';
  button.setAttribute('aria-pressed',String(muted||!value));
  mix?.volume(muted?0:value);
  try{localStorage.setItem('ipaneAudio',JSON.stringify({value,muted}))}catch{}
 }
 function toggle(){if(!value){value=.55;muted=false}else muted=!muted;sync()}
 button.onclick=toggle;
 slider.oninput=()=>{value=Number(slider.value)/100;muted=false;sync()};
 slider.onkeydown=e=>{if(e.key.startsWith('Arrow'))e.stopPropagation()};
 sync();
 return {
  toggle,
  run(play,sim){
   try{
    if(play&&!ctx){ctx=new AudioContext();mix=mixer(ctx);sync()}
    if(play&&ctx.state==='suspended')ctx.resume().catch(()=>{});
    mix?.run(play,sim);
   }catch(e){console.warn('Áudio indisponível',e)}
  },
  score(points){mix?.score(points)},
  update(sim,keys){mix?.update(sim,keys)}
 };
}
