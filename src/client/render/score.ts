import { assetUrl } from '../assets/base-url';

const tracks = [
  ['first-command', 'The Queen’s First Command', 1],
  ['cartographer', 'The Cartographer', 1],
  ['privy-garden', 'The Privy Garden', 1],
  ['west-road', 'Lanterns on the West Road', 1],
  ['before-the-walls', 'Before the Walls', 1],
  ['battle-loop', 'Battle march', 0.21],
  ['title-theme', 'Royal theme', 0.24],
  ['shadow-king', 'The Hollow Host', 1],
  ['assault', 'Drums at the Gate', 1],
  ['last-watch', 'The Last Watch', 1],
  ['coronation', 'Victoria Ascendant', 1],
] as const;
export type Theme = (typeof tracks)[number][0];
const key = 'victoria.music.volume';
let level = 45;
try {
  const raw = localStorage.getItem(key);
  if (raw !== null && Number.isFinite(+raw))
    level = Math.min(100, Math.max(0, +raw));
} catch {
  /* Use the session default. */
}

class Score {
  private audio?: HTMLAudioElement;
  private index = 0;
  private quiet = false;
  private theme?: Theme;
  private fade?: ReturnType<typeof setTimeout> | undefined;
  private overlays = new Map<HTMLElement, Theme>();
  private current() {
    return [...this.overlays.values()].at(-1) ?? this.theme;
  }
  cue(theme: Theme) {
    if (theme === this.theme) return;
    this.theme = theme;
    this.transition();
  }
  accompany(panel: HTMLDialogElement, theme: Theme) {
    this.overlays.set(panel, theme);
    this.transition();
    panel.addEventListener(
      'close',
      () => {
        this.overlays.delete(panel);
        this.transition();
      },
      { once: true },
    );
  }
  private transition() {
    clearTimeout(this.fade);
    this.fade = undefined;
    const next = tracks.findIndex(
      (t) => t[0] === (this.current() ?? 'first-command'),
    );
    if (next < 0 || next === this.index) {
      this.mix();
      return;
    }
    if (!this.audio || this.audio.paused) {
      this.index = next;
      if (this.audio) this.load();
      return;
    }
    this.fade = setTimeout(() => {
      this.fade = undefined;
      const playing = !this.audio!.paused || this.audio!.ended;
      this.index = next;
      this.load();
      if (playing) void this.play().catch(() => {});
    }, 420);
    this.mix();
  }
  private gain?: GainNode;
  private label?: HTMLElement;
  private mix() {
    const a = this.audio;
    if (!a) return;
    const edge = Math.max(
      0,
      Math.min(
        1,
        a.currentTime / 2,
        Number.isFinite(a.duration) ? (a.duration - a.currentTime) / 3 : 1,
      ),
    );
    const volume = this.fade
      ? 0
      : ((tracks[this.index]![2] * level) / 100) *
        edge *
        (this.quiet ? 0.23 : 1);
    if (this.gain)
      this.gain.gain.setTargetAtTime(
        volume,
        this.gain.context.currentTime,
        0.08,
      );
    else a.volume = volume;
    a.muted = level === 0;
  }
  private load() {
    const [file, title] = tracks[this.index]!;
    if (this.label) this.label.textContent = title;
    this.audio!.src = assetUrl('assets/audio/' + file + '.mp3');
    this.mix();
  }
  next() {
    clearTimeout(this.fade);
    this.fade = undefined;
    const resume = this.audio && (!this.audio.paused || this.audio.ended);
    this.index = (this.index + 1) % tracks.length;
    if (this.audio) this.load();
    if (resume) void this.play().catch(() => {});
  }
  async play() {
    if (!this.audio) {
      const a = (this.audio = new Audio());
      // Native volume is read-only on some phones.
      try {
        const ctx = new AudioContext();
        const gain = ctx.createGain();
        gain.connect(ctx.destination);
        ctx.createMediaElementSource(a).connect(gain);
        this.gain = gain;
      } catch {
        /* HTML media fallback */
      }
      a.onended = () => {
        if (this.fade) return;
        if (!this.current()) return this.next();
        this.index = tracks.findIndex((t) => t[0] === this.current());
        a.currentTime = 0;
        this.load();
        void this.play().catch(() => {});
      };
      a.ontimeupdate = () => this.mix();
      this.load();
    }
    if (this.gain?.context.state === 'suspended')
      void (this.gain.context as AudioContext).resume().catch(() => {});
    return this.audio.play();
  }
  private resumeOnReturn=false;
  background(hidden:boolean) {
    if(hidden){
      if(this.audio && !this.audio.paused){
        this.resumeOnReturn=true;
        this.audio.pause();
      }
    }else if(this.resumeOnReturn){
      this.resumeOnReturn=false;
      void this.play().catch(()=>{});
    }
  }
  pause() {
    this.resumeOnReturn=false;
    this.audio?.pause();
  }
  duck(on: boolean) {
    this.quiet = on;
    this.mix();
  }
  controls(pane: HTMLElement) {
    const row = document.createElement('div');
    row.className = 'score';
    row.innerHTML =
      '<label>Music <output></output><input type="range" aria-label="Music volume" min="0" max="100"></label><span></span><button type="button">Next track</button>';
    const slider = row.querySelector('input')!;
    const out = row.querySelector('output')!;
    slider.value = String(level);
    out.value = level + '%';
    slider.oninput = () => {
      level = slider.valueAsNumber;
      out.value = level + '%';
      this.mix();
      try {
        localStorage.setItem(key, String(level));
      } catch {}
    };
    this.label = row.querySelector('span')!;
    this.label.textContent = tracks[this.index]![1];
    row.querySelector('button')!.onclick = () => {
      this.next();
      this.label!.textContent = tracks[this.index]![1];
    };
    pane.append(row);
  }
}
export const score = new Score();
