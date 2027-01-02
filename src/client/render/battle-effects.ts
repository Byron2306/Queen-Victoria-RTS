import { encounter } from "./theatre";
import { collapse } from './art-of-war';
import { getFortificationAt } from '../../sim/fortifications';
import { gait } from './unit-pose';
import { member } from '../session/company';
import type Phaser from 'phaser';
import { topologyForWorld } from '../../sim/territory';
import { tileCenter, type BoardProjection, type ScreenPoint } from '../board/projection';
import type { Cue } from './order-playback';
import type { Line } from './royal-dialogue';
import { fieldAudio, type Effect } from './field-audio';

export function soundTrack(cue:Cue) {
  const beats:{at:number; sound:Effect; volume:number; rate:number}[] = [];
  const beat = (at:number,sound:Effect,volume=.55,rate=1)=>beats.push({at,sound,volume,rate});
  const unit = cue.actor ? cue.before.units[cue.actor] : undefined;
  const {action,impact} = cue;
  let line:Line|undefined;
  if (cue.celebration) {
    beat(0,'cloth',.55,1.04);
    beat(395,'clang',.5,1.22);
    beat(830,'clang',.4,1.5);
  } else if (action==='move') {
    const {count,period,mounted}=gait(unit?.kind??'pawn',cue.impact);
    for(let i=0;i<count;i++) {
      const t=i*period;
      if (mounted) {
        beat(t,'hoof',.78,.79);
        beat(t+85,'hoof',.61,.97);
      } else beat(t,'boot',.38,(unit?.kind==='rook' ? .72 : 1.16)+(i%2 ? .09 : 0));
    }
    line = 'onward';
  } else if (action==='attack' || action==='assault' || action==='siege') {
    if (unit?.kind==='knight') {
      beat(impact-760,'hoof',.43,.8);
      beat(impact-675,'hoof',.36,.93);
      beat(impact-510,'hoof',.56,.86);
      beat(impact-425,'hoof',.48,.98);
      beat(impact-260,'hoof',.65,.87);
      beat(impact-175,'hoof',.55,1);
    }
    if (unit?.kind==='rook') beat(impact-400,'hammer',.8,.68);
    if (unit) beat(impact-(unit.kind==='bishop'||unit.kind==='queen'?420:205),'swing',.55,unit.kind==='king'?.75:1);
    beat(impact,'clang',.64,unit?.kind==='bishop'?1.32:.95);
    if (action==='siege' || (cue.target && !cue.after.units[cue.target])) beat(impact,'hammer',.8,.74);
    line = 'crown';
  } else if(action==='breach') {
    beat(impact-130,'swing');
    beat(impact,'hammer',.85,.7);
    beat(impact+210,'clang',.64,.77);
  } else if(action==='stand'||action==='parley'||action==='breakout'||action==='ransom'||action==='rally'||action==='rescue'||action==='treat'||action==='specialise') {
    beat(0,'cloth',.5);
    beat(impact,'clang',.4,1.25);
    beat(impact+220,'clang',.28,1.53);
  } else if(action==='ignite' || action==='douse') {
    beat(impact-150,'swing',.54,.74);
    beat(impact,'cloth',.72,action==='ignite'?1.4:.68);
  } else if(action==='fell' || action==='restore') {
    beat(0,'swing',.55,.96);
    beat(impact,'hammer',.64,1.1);
  } else if (action==='demolish') {
    beat(0,'swing',.55,.76);
    beat(impact,'hammer',.85,.62);
    beat(impact+125,'cloth',.52,.73);
  } else if (action==='rebuild' || action==='build_fortification' || action==='repair_fortification') {
    beat(0,'hammer',.45,1.22);
    beat(impact,'hammer',.74,.91);
    line = 'hold';
  } else if (action==='deploy_banner' || action==='remove_banner' || cue.banners?.length) {
    beat(impact,'cloth',.66,1.14);
    line = 'colours';
  } else if (action==='annex_tile' || cue.summary && cue.highlight?.length) {
    beat(impact,'hammer',.55);
    beat(impact,'cloth',.52,1.4);
    line = 'land';
  } else if (action==='ability') {
    beat(0,'swing',.43,1.15);
    beat(impact,'clang',.38,1.47);
    line = 'crown';
  } else if (action==='guard') line = 'hold';
  const shot=encounter(cue);
  if(shot?.duel)beat(impact-555,'clang',.33,1.21);
  if(shot?.stand){
    beat(impact,'hammer',.66,.69);
    beat(impact+305,'clang',.45,1.35);
    beat(impact+410,'cloth',.42,.97);
  }
  beats.sort((a,b)=>a.at-b.at);
  return {beats,line:cue.faction==='victoria'||cue.summary ? line : undefined};
}

// Track crossings on the same clock as the sprite animation, including replay.
export class CueSounds {
  private current?: ReturnType<typeof soundTrack>;
  private next = 0;
  begin(cue:Cue, replay:boolean) {
    this.current = soundTrack(cue);
    this.next = 0;
    if (replay || !this.current.line) return;
    const soldier=cue.actor && member(cue.before.units[cue.actor]);
    if (soldier) fieldAudio.troop({soldier,take:cue.action==='move'?2:1});
    else fieldAudio.say(this.current.line);
  }
  tick(elapsed:number) {
    const beats = this.current?.beats;
    while (beats && this.next<beats.length && beats[this.next]!.at<=elapsed) {
      const b = beats[this.next++]!;
      void fieldAudio.play(b.sound,b.volume,b.rate);
    }
  }
}

type Ink = Phaser.GameObjects.Graphics;
function pennant(g:Ink,x:number,y:number,t:number) {
  const top = y-42*Math.min(1,t*4);
  const alpha = Math.min(1,(1-t)*5);
  g.lineStyle(2,0xfbd58a,alpha).lineBetween(x,y,x,top);
  g.fillStyle(0xffea9f,alpha).fillCircle(x,top,2.6);
  for (let i=0;i<24;i++) {
    const wave = Math.sin(i*.28-t*12)*i*.15;
    const h = 14-Math.max(0,i-16)*1.35;
    const v = top+3+wave+(14-h)/2;
    g.fillStyle(i%12<6?0xbd1836:0x87152d,alpha).fillRect(x+i+1,v,1.2,h);
    g.fillStyle(0xffd46c,alpha).fillRect(x+i+1,v,1.2,1).fillRect(x+i+1,v+h,1.2,1);
    if (Math.abs(i-9)<4) g.fillRect(x+i+1,v+3+Math.abs(i-9),1.2,8-2*Math.abs(i-9));
  }
}

// Analytic trajectories keep the particles identical on slower devices and replays.
export function drawEffects(g:Ink,cue:Cue,ms:number,projection:BoardProjection) {
  const centre = (cell:ScreenPoint)=>tileCenter(cell,projection,topologyForWorld(cue.before).id);
  const actor = cue.actor ? cue.before.units[cue.actor] : undefined;
  if (actor && cue.action==='move') {
    const dest = cue.after.units[actor.id];
    if (!dest) return;
    const a = centre(actor.position), b = centre(dest.position);
    const steps = gait(actor.kind,cue.impact).count;
    for (let i=0;i<steps;i++) {
      const age = (ms-i*cue.impact/steps)/260;
      if (age<0 || age>1) continue;
      const t=i/steps;
      const travel=t-Math.sin(t*2*Math.PI)*.035;
      for (let n=-2;n<=2;n++) {
        g.fillStyle(0xf8d8a4,.52*(1-age)).fillCircle(a.x+(b.x-a.x)*travel+n*(2+4*age),
          a.y+(b.y-a.y)*travel-age*(12-n*n),1.4+age*2);
      }
    }
    return;
  }
  if (ms<cue.impact) return;
  const t = (ms-cue.impact)/(cue.duration-cue.impact);
  const target = cue.target ? cue.before.units[cue.target] : undefined;
  const cells = target ? [target.position] : cue.highlight ?? (actor && cue.action==='ability' ? [actor.position] : []);
  for (const cell of cells) {
    const {x,y} = centre(cell);
    if(cue.action==='siege' && getFortificationAt(cue.before,cell) && !getFortificationAt(cue.after,cell))
      collapse(g,{x,y},t);
    if(cue.action==='rescue'||cue.action==='treat'||cue.action==='rally'||cue.action==='breakout'){
      const hue=cue.action==='rally'?0xffdb63:0x7affbf;
      g.lineStyle(3,hue,1-t).strokeEllipse(x,y,15+t*60,8+30*t);
      for(let i=-1;i<=1;i++){
        const px=x+i*14,py=y-16-36*t+Math.abs(i)*8;
        g.fillStyle(hue,1-t).fillRect(px-5,py-1.5,10,3).fillRect(px-1.5,py-5,3,10);
      }
      continue;
    }
    const hit = !!target || cue.action==='siege';
    if (cue.action==='annex_tile' || cue.banners?.some(b=>b.x===cell.x && b.y===cell.y)) pennant(g,x,y,t);
    for (let i=0;i<(cells.length>4?8:21);i++) {
      const angle = i*2.4;
      const r = (12+(i*17)%32)*t;
      const px = x+Math.cos(angle)*r;
      const py = y-8+Math.sin(angle)*r*.68+(hit?55*t*t-42*t:-42*t);
      const color = i%3===0 ? 0xfff5ca : hit ? 0xff8838 : 0xffce57;
      g.fillStyle(color,1-t).fillCircle(px,py,1.9-t);
      if (hit) g.lineStyle(1.4,color,1-t).lineBetween(px,py,px-Math.cos(angle)*6,py-Math.sin(angle)*5);
    }
  }
}
