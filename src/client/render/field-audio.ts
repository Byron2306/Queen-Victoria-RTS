import { assetUrl } from '../assets/base-url';

export const dialogue = {
  march: 'The western fires went dark last night. My brother was on watch.',
  crossing: 'Two short flashes! That’s his signal. He’s alive, beyond the crossing.',
  throne: 'The Shadow King wants my crown in exchange for my brother. Let him try.',
  home: 'Light the way home. My brother rides with us tonight.',
  onward: 'Onward!', colours: 'Raise the colours!', crown: 'For the Crown!',
  hold: 'Hold the line!', land: 'This land is ours.', ride: 'I ride with you.',
};
export const story = ['march','crossing','throne'] as const;
export type Line = keyof typeof dialogue;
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
  private caption?: HTMLElement;
  enabled = true;

  // Start inside the title button gesture, before Phaser loads.
  start(music:HTMLAudioElement, enabled:boolean) {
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
      this.stopVoice();
      for (const source of this.playing) source.stop();
      this.playing.clear();
      void this.context?.suspend();
    }
  }

  private stopVoice() {
    this.serial++;
    this.speech?.stop();
    delete this.speech;
    this.caption?.remove();
    if (this.music) this.music.volume = .42;
  }

  async say(line:Line, priority=false) {
    if (typeof document==='undefined' || (!priority && (this.speech || performance.now()<this.quietUntil))) return;
    this.stopVoice();
    const token = this.serial;
    this.quietUntil = performance.now() + (priority ? 5600 : 4100);
    const caption = this.caption = document.createElement('div');
    caption.className = 'royal-caption';
    caption.setAttribute('role','status');
    caption.textContent = dialogue[line];
    document.body.append(caption);
    setTimeout(()=>caption.remove(), dialogue[line].length>30 ? 5800 : 2000);
    const ctx = this.context;
    if (!ctx || !this.enabled) return;
    const buffer = await this.buffers.get(line);
    if (!buffer || token!==this.serial || !this.enabled || ctx.state!=='running') return;
    const source = this.speech = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    if (this.music) this.music.volume = .10;
    source.onended = ()=>{ if (token===this.serial) {
      delete this.speech;
      if (this.music) this.music.volume = .42;
    }};
    source.start();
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
