import { assetUrl } from '../assets/base-url';

import { dialogue, type Line } from './royal-dialogue';
import { Speakers } from './speakers';
const effects = ['hoof','boot','swing','clang','cloth','hammer'] as const;
export type Effect = typeof effects[number];

class FieldAudio {
  private context?: AudioContext;
  private music?: HTMLAudioElement;
  private buffers = new Map<string,Promise<AudioBuffer | null>>();
  private playing = new Set<AudioBufferSourceNode>();
  private speech?: AudioBufferSourceNode;
  private serial = 0;
  private quietUntil = 0;
  readonly speakers = new Speakers();
  private pending:Line[] = [];
  private talking = false;
  private complete: (()=>void) | undefined;
  private timer?:number;
  enabled = true;

  // Start inside the title button gesture, before Phaser loads.
  start(music:HTMLAudioElement, enabled:boolean) {
    this.speakers.mount(line=>this.scene([line,...this.pending],true));
    this.music = music;
    this.enabled = enabled;
    if (typeof AudioContext === 'undefined') return;
    let ctx:AudioContext;
    try { ctx = this.context = new AudioContext(); } catch { return; }
    void ctx.resume().catch(()=>{});
    for (const id of [...Object.keys(dialogue), ...effects]) {
      this.buffers.set(id, fetch(assetUrl('assets/audio/field/'+id+'.mp3'))
        .then(r=>r.arrayBuffer()).then(bytes=>ctx.decodeAudioData(bytes)).catch(()=>null));
    }
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.enabled) {
      void this.context?.resume();
      void this.music?.play().catch(()=>{});
    } else {
      this.music?.pause();
      this.speech?.stop();
      for (const source of this.playing) source.stop();
      this.playing.clear();
      void this.context?.suspend();
    }
  }

  scene(lines:readonly Line[], replace=false, complete?:()=>void) {
    if (typeof document==='undefined') return;
    if (replace) {
      this.complete = complete;
      this.serial++;
      this.speech?.stop();
      delete this.speech;
      window.clearTimeout(this.timer);
      this.speakers.clear();
      if (this.music) this.music.volume = .42;
      this.pending = [];
      this.talking = false;
    }
    this.pending.push(...lines);
    if (!this.talking) this.next();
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
    this.speakers.show(line);
    const finish = ()=>{
      if (token!==this.serial) return;
      this.serial++;
      delete this.speech;
      this.speakers.clear();
      if (this.music) this.music.volume = .42;
      this.timer = window.setTimeout(()=>this.next(),260);
    };
    // Muted, missing and slow-loading audio still get readable subtitles.
    this.timer = window.setTimeout(finish, Math.max(2000,dialogue[line].length*85));
    const ctx = this.context;
    if (!ctx || !this.enabled) return;
    void this.buffers.get(line)?.then(buffer=>{
      if (!buffer || token!==this.serial || !this.enabled || ctx.state!=='running') return;
      window.clearTimeout(this.timer);
      const source = this.speech = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      if (this.music) this.music.volume = .10;
      const start = ctx.currentTime;
      const samples = buffer.getChannelData(0);
      const animate = ()=>{
        if (token!==this.serial || !this.speech) return;
        const offset = Math.floor((ctx.currentTime-start)*buffer.sampleRate);
        let peak = 0;
        for (let i=offset;i<Math.min(samples.length,offset+900);i+=5)
          peak = Math.max(peak,Math.abs(samples[i]!));
        this.speakers.level(Math.min(1,peak*2.4));
        requestAnimationFrame(animate);
      };
      source.onended = ()=>{
        if (token!==this.serial) return;
        delete this.speech;
        this.timer = window.setTimeout(finish,Math.max(80,1600-buffer.duration*1000));
      };
      source.start();
      animate();
    });
  }

  async play(id:Effect, volume:number, rate:number) {
    const ctx = this.context;
    if (!ctx || !this.enabled) return;
    const time = performance.now();
    const buffer = await this.buffers.get(id);
    if (!buffer || !this.enabled || ctx.state!=='running' || performance.now()-time>120) return;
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
