import { cameo, words, type ArmyLine } from './company-lines';
import { dialogue, speaker, type Line } from './royal-dialogue';

function portrait(line:Line) {
  const face = document.createElement('span');
  face.className = 'royal-face '+(speaker(line)==='Victoria'?'queen':'shadow');
  return face;
}

export class Speakers {
  private history:Line[] = [];
  private caption?:HTMLElement;
  private active?:HTMLElement;

  mount(repeat:(line:Line)=>void) {
    for (const line of ['ride','worth'] as const) {
      const face = document.createElement('button');
      face.className = 'royal-speaker '+(line==='ride'?'queen':'shadow');
      face.title = speaker(line)+' · Dialogue history';
      face.setAttribute('aria-label',face.title);
      face.append(portrait(line));
      face.onclick = ()=>this.journal(line,repeat);
      document.body.append(face);
    }
  }

  private journal(who:Line,repeat:(line:Line)=>void) {
    const panel = document.createElement('dialog');
    panel.className = 'field-guide journal';
    const close = document.createElement('button');
    close.className = 'dismiss';
    close.textContent = 'Close';
    close.onclick = ()=>panel.close();
    const title = document.createElement('h2');
    title.textContent = 'Royal correspondence';
    panel.append(close,title);
    const lines = [...this.history].reverse();
    const index = lines.findIndex(l=>speaker(l)===speaker(who));
    if (index>0) lines.unshift(...lines.splice(index,1));
    for (const line of lines) {
      const button = document.createElement('button');
      const text = document.createElement('span');
      text.textContent = '▶ '+speaker(line)+' · '+dialogue[line];
      button.append(portrait(line),text);
      button.onclick = ()=>{ panel.close(); repeat(line); };
      panel.append(button);
    }
    panel.onclose = ()=>panel.remove();
    document.body.append(panel);
    panel.showModal();
  }

  troop({soldier,take}:ArmyLine) {
    this.clear();
    const caption=this.caption=document.createElement('div');
    caption.className='royal-caption queen';
    caption.setAttribute('role','status');
    const name=document.createElement('strong');
    name.textContent=soldier.name;
    const text=document.createElement('span');
    text.append(name,words[soldier.voice]![take]!);
    caption.append(cameo(soldier),text);
    this.dock();
  }

  show(line:Line) {
    this.clear();
    this.history = [...this.history.filter(item=>item!==line),line];
    const side = speaker(line)==='Victoria'?'queen':'shadow';
    const face = document.querySelector<HTMLElement>('.royal-speaker.'+side);
    if (face) {
      this.active = face;
      face.classList.add('speaking');
    }
    const caption = this.caption = document.createElement('div');
    caption.className = 'royal-caption '+side;
    caption.setAttribute('role','status');
    const name = document.createElement('strong');
    name.textContent = speaker(line);
    const text = document.createElement('span');
    text.append(name,dialogue[line]);
    caption.append(portrait(line),text);
    this.dock();
  }

  dock() {
    const caption = this.caption;
    if (!caption) return;
    const panel = document.querySelector<HTMLDialogElement>('dialog.story-panel[open]');
    if (panel) {
      panel.dataset.voice = caption.classList.contains('shadow') ? 'shadow' : 'queen';
      panel.querySelector('h2')!.after(caption);
    }
    else {
      const vigil=document.querySelector('dialog.vigil[open] header');
      if(vigil) vigil.append(caption);
      else document.body.append(caption);
    }
  }

  // A chapter card can be dismissed halfway through a line.
  release(panel:HTMLElement) {
    if (this.caption && panel.contains(this.caption)) document.body.append(this.caption);
  }

  level(value:number) {
    for (const el of [this.active,this.caption]) el?.style.setProperty('--voice',String(value));
  }

  clear() {
    this.caption?.remove();
    this.active?.classList.remove('speaking');
    this.active?.style.removeProperty('--voice');
    delete this.caption;
    delete this.active;
  }
}
