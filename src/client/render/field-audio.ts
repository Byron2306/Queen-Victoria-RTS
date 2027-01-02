import type {score} from './score';
import { takes, type ArmyLine } from './company-lines';
import { assetUrl } from '../assets/base-url';

import { dialogue, type Line } from './royal-dialogue';
import { Speakers } from './speakers';
const effects = ['hoof','boot','swing','clang','cloth','hammer'] as const;
export type Effect = typeof effects[number];

class FieldAudio {
  private context?: AudioContext;
  private music?: typeof score;
  private buffers = new Map<string,Promise<AudioBuffer | null>>();
  private playing = new Set<AudioBufferSourceNode>();
  private speech?: AudioBufferSourceNode;
  private serial = 0;
  private quietUntil = 0;
  readonly speakers = new Speakers();
  private pending:(Line|ArmyLine)[] = [];
  private talking = false;
  private complete: (()=>void) | undefined;
  private timer?:number;
  enabled = true;

  // Start inside the title button gesture, before Phaser loads.
  start(music:typeof score, enabled:boolean) {
    this.speakers.mount(line=>this.scene([line,...this.pending],true));
    this.music = music;
    this.enabled = enabled;
    if (typeof AudioContext === 'undefined') return;
    let ctx:AudioContext;
    try { ctx = this.context ??= new AudioContext(); } catch { return; }
    void ctx.resume().catch(()=>{});
    if(enabled)this.prepareEffects();
  }

  private prepareEffects(){
    const ctx=this.context;
    if(!ctx)return;
    for(const id of effects)this.prepareClip(id);
  }

  // Pin short effects. Keep only the eight most recent speech clips.
  private prepareClip(id:string){
    const ctx=this.context;
    if(!ctx)return;
    const prior=this.buffers.get(id);
    if(prior){
      this.buffers.delete(id);
      this.buffers.set(id,prior);
      return;
    }
    const path=id.startsWith('company/')?id:'field/'+id;
    const pending=fetch(assetUrl('assets/audio/'+path+'.mp3'))
      .then(r=>{if(!r.ok)throw Error('Audio unavailable');return r.arrayBuffer();})
      .then(bytes=>ctx.decodeAudioData(bytes))
      .catch(()=>{
        if(this.buffers.get(id)===pending)this.buffers.delete(id);
        return null;
      });
    this.buffers.set(id,pending);
    const speech=[...this.buffers.keys()].filter(key=>!effects.some(effect=>effect===key));
    if(speech.length>8)this.buffers.delete(speech[0]!);
  }

  prepareVoice(voice:number) {
    if(this.enabled)this.prepareClip('company/'+voice);
  }

  background(hidden:boolean) {
    if(hidden){
      for(const source of this.playing)source.stop();
      this.playing.clear();
      void this.context?.suspend().catch(()=>{});
    }else if(this.enabled)void this.context?.resume().catch(()=>{});
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.enabled) {
      this.prepareEffects();
      void this.context?.resume().catch(()=>{});
      void this.music?.play().catch(()=>{});
    } else {
      this.music?.pause();
      this.speech?.stop();
      for (const source of this.playing) source.stop();
      this.playing.clear();
      void this.context?.suspend().catch(()=>{});
    }
  }

  scene(lines:readonly (Line|ArmyLine)[], replace=false, complete?:()=>void) {
    if (typeof document==='undefined') return;
    if (replace) {
      this.complete = complete;
      this.quietUntil=0;
      this.serial++;
      this.speech?.stop();
      delete this.speech;
      window.clearTimeout(this.timer);
      this.speakers.clear();
      this.music?.duck(false);
      this.pending = [];
      this.talking = false;
    }
    this.pending.push(...lines);
    if (!this.talking) this.next();
  }

  troop(line:ArmyLine,priority=false) {
    if (typeof document==='undefined') return;
    if (priority) this.scene([line],true);
    else if (!this.talking && performance.now()>=this.quietUntil) this.scene([line]);
  }

  say(line:Line) {
    if (typeof document==='undefined' || this.talking || performance.now()<this.quietUntil) return;
    this.scene([line]);
  }

  private next() {
    const line = this.pending.shift();
    this.talking = !!line;
    if (!line) {
      const done = this.complete;
      this.complete = undefined;
      done?.();
      return;
    }
    this.quietUntil = performance.now()+4100;
    const token = ++this.serial;
    const troop=typeof line==='string'?null:line;
    const [offset,end]=troop?takes[troop.take]:[0,0];
    const rate=troop?.soldier.rate??1;
    if (typeof line==='string') this.speakers.show(line);
    else this.speakers.troop(line);
    const finish = ()=>{
      if (token!==this.serial) return;
      this.serial++;
      delete this.speech;
      this.speakers.clear();
      this.music?.duck(false);
      this.timer = window.setTimeout(()=>this.next(),260);
    };
    // Muted, missing and slow-loading audio still get readable subtitles.
    this.timer = window.setTimeout(finish, Math.max(2000,typeof line==='string'?dialogue[line].length*85:(end-offset)*1000));
    const ctx = this.context;
    if (!ctx || !this.enabled) return;
    if (troop) this.prepareVoice(troop.soldier.voice);
    if(typeof line==='string')this.prepareClip(line);
    void this.buffers.get(typeof line==='string'?line:'company/'+line.soldier.voice)?.then(buffer=>{
      if (!buffer || token!==this.serial || !this.enabled || ctx.state!=='running') return;
      window.clearTimeout(this.timer);
      const source = this.speech = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      this.music?.duck(true);
      source.playbackRate.value=rate;
      const duration=troop?end-offset:buffer.duration;
      const start = ctx.currentTime-offset/rate;
      const samples = buffer.getChannelData(0);
      const animate = ()=>{
        if (token!==this.serial || !this.speech || document.documentElement?.classList.contains('royal-still')) return;
        const offset = Math.floor((ctx.currentTime-start)*rate*buffer.sampleRate);
        let peak = 0;
        for (let i=offset;i<Math.min(samples.length,offset+900);i+=5)
          peak = Math.max(peak,Math.abs(samples[i]!));
        this.speakers.level(Math.min(1,peak*2.4));
        requestAnimationFrame(animate);
      };
      source.onended = ()=>{
        if (token!==this.serial) return;
        delete this.speech;
        this.timer = window.setTimeout(finish,Math.max(80,1600-duration*1000/rate));
      };
      source.start(0,offset,duration);
      animate();
    });
  }

  async play(id:Effect, volume:number, rate:number) {
    const ctx = this.context;
    if (!ctx || !this.enabled) return;
    const time = performance.now();
    const buffer = await this.buffers.get(id);
    if (!buffer || !this.enabled || this.playing.size>=8 || ctx.state!=='running' || performance.now()-time>120) return;
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    gain.gain.value = volume * (this.speech ? .52 : 1);
    source.buffer = buffer;
    source.playbackRate.value = rate;
    source.connect(gain).connect(ctx.destination);
    this.playing.add(source);
    source.onended = ()=>this.playing.delete(source);
    source.start();
  }
}
export const fieldAudio = new FieldAudio();
