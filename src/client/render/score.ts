import {assetUrl} from '../assets/base-url';

const tracks = [
  ['first-command', 'The Queen’s First Command', 1],
  ['cartographer', 'The Cartographer', 1],
  ['privy-garden', 'The Privy Garden', 1],
  ['west-road', 'Lanterns on the West Road', 1],
  ['before-the-walls', 'Before the Walls', 1],
  ['battle-loop', 'Battle march', .21],
  ['title-theme', 'Royal theme', .24],
] as const;
const key='victoria.music.volume';
let level=45;
try {
  const raw=localStorage.getItem(key);
  if(raw!==null && Number.isFinite(+raw))level=Math.min(100,Math.max(0,+raw));
} catch { /* Use the session default. */ }

class Score {
  private audio?:HTMLAudioElement;
  private index=0;
  private quiet=false;
  private gain?:GainNode;
  private label?:HTMLElement;
  private mix(){
    const a=this.audio;
    if(!a)return;
    const edge=Math.max(0,Math.min(1,a.currentTime/2,Number.isFinite(a.duration)?(a.duration-a.currentTime)/3:1));
    const volume=tracks[this.index]![2]*level/100*edge*(this.quiet ? .23 : 1);
    if(this.gain)this.gain.gain.setTargetAtTime(volume,this.gain.context.currentTime,.08);
    else a.volume=volume;
    a.muted=level===0;
  }
  private load(){
    const [file,title]=tracks[this.index]!;
    if(this.label)this.label.textContent=title;
    this.audio!.src=assetUrl('assets/audio/'+file+'.mp3');
    this.mix();
  }
  next(){
    const resume=this.audio && (!this.audio.paused||this.audio.ended);
    this.index=(this.index+1)%tracks.length;
    if(this.audio)this.load();
    if(resume)void this.play().catch(()=>{});
  }
  async play(){
    if(!this.audio){
      const a=this.audio=new Audio();
      // Native volume is read-only on some phones.
      try {
        const ctx=new AudioContext();
        const gain=ctx.createGain();
        gain.connect(ctx.destination);
        ctx.createMediaElementSource(a).connect(gain);
        this.gain=gain;
      } catch { /* HTML media fallback */ }
      a.onended=()=>this.next();
      a.ontimeupdate=()=>this.mix();
      this.load();
    }
    if(this.gain?.context.state==='suspended')void (this.gain.context as AudioContext).resume().catch(()=>{});
    return this.audio.play();
  }
  pause(){this.audio?.pause()}
  duck(on:boolean){this.quiet=on;this.mix()}
  controls(pane:HTMLElement){
    const row=document.createElement('div');
    row.className='score';
    row.innerHTML='<label>Music <output></output><input type="range" aria-label="Music volume" min="0" max="100"></label><span></span><button type="button">Next track</button>';
    const slider=row.querySelector('input')!;
    const out=row.querySelector('output')!;
    slider.value=String(level);
    out.value=level+'%';
    slider.oninput=()=>{
      level=slider.valueAsNumber;
      out.value=level+'%';
      this.mix();
      try{localStorage.setItem(key,String(level))}catch{}
    };
    this.label=row.querySelector('span')!;
    this.label.textContent=tracks[this.index]![1];
    row.querySelector('button')!.onclick=()=>{this.next();this.label!.textContent=tracks[this.index]![1]};
    pane.append(row);
  }
}
export const score=new Score();
