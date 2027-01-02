import type Phaser from 'phaser';
import { nearbyBond, service } from '../../sim/brotherhood';
import { canUnitAttackTarget } from '../../sim/combat';
import { isTileObserved } from '../../sim/intelligence';
import { rootDamage } from '../../sim/resolve-orders';
import type { WorldState, Coord } from '../../sim/types';
import type { Cue } from './order-playback';

type Ink=Phaser.GameObjects.Graphics;
export function strikePreview(field:WorldState, actor:string, target:string) {
  const foe=field.units[target];
  if(!foe || foe.faction!=='obsidian' || field.units[actor]?.faction!=='victoria' ||
    !canUnitAttackTarget(field,actor,target))return;
  const hp=field.combat[target]!.health;
  const hit=rootDamage(field,actor,target);
  const left=Math.max(service(field,target).stand?1:0,hp-hit.damage);
  return {damage:hp-left,left,tags:hit.positionalTags};
}

export function danger(w:WorldState,id:string) {
  if(w.units[id]?.faction!=='victoria')return [];
  return Object.values(w.units).filter(u=>u.faction==='obsidian' &&
    isTileObserved(w,'victoria',u.position) && canUnitAttackTarget(w,u.id,id));
}

export function colours(w:WorldState,id:string){
  const rank=w.military[id]?.rank??'recruit';
  const s=service(w,id),spirit=s.morale??65;
  const stars=['veteran','elite','guard'].indexOf(rank)+1;
  const mood=spirit>=85?'Inspired':spirit<30?'Shaken':'Steady';
  return {rank,stars,spirit,mood,friend:nearbyBond(w,id)>=3?s.friend:undefined};
}

// Small shield suspended from the health rail. The number of rays is
// independent of colour, as are the rising and falling morale chevrons.
export function insignia(g:Ink,w:WorldState,id:string,p:Coord,size:number,selected:boolean){
  const {stars,spirit}=colours(w,id);
  const x=p.x+Math.min(18,size*.34),y=p.y-9;
  if(stars && size>=25){
    g.fillStyle(0x30131d,1).fillRect(x-6,y-8,12,12).fillTriangle(x-6,y+4,x+6,y+4,x,y+9);
    g.fillStyle(0xb52234,1).fillRect(x-5,y-7,10,9);
    g.fillStyle(0xffce64,1).fillTriangle(x-5,y+2,x+5,y+2,x,y+8);
    for(let i=0;i<stars;i++){
      const sx=x+(i-(stars-1)/2)*3.5;
      g.fillStyle(0xffefab,1).fillRect(sx-1,y-5,2,5);
    }
  }
  if(!selected && spirit>=30 && spirit<85)return;
  const width=Math.min(34,size*.72),left=p.x-width/2;
  g.fillStyle(0x180e21,1).fillRect(left-1,p.y+6,width+2,5);
  const hue=spirit>=85?0xffdb69:spirit<30?0xff8764:0x72e1ee;
  for(let i=0;i<5;i++)g.fillStyle(hue,spirit>20*i?1:.22).fillRect(left+i*width/5,p.y+7,width/5-1,3);
  if(spirit>=85||spirit<30){
    const cy=p.y+8, tip=cy+(spirit>=85?-4:4);
    g.lineStyle(2,hue,1).lineBetween(left-9,cy,left-6,tip).lineBetween(left-6,tip,left-3,cy);
  }
}

export function runningLights(g:Ink,points:Coord[],ms:number,color:number){
  if(points.length<2)return;
  for(let i=(ms%1500)/500;i<points.length-1;i+=3){
    const j=Math.floor(i),a=points[j]!,b=points[j+1]!;
    const x=a.x+(b.x-a.x)*(i-j),y=a.y+(b.y-a.y)*(i-j);
    g.fillStyle(color,.33).fillCircle(x,y,6);
    g.fillStyle(0xfff8d3,1).fillCircle(x,y,2.6);
  }
}

export function collapse(g:Ink,p:Coord,t:number){
  if(t<0||t>=1)return;
  const fade=1-t;
  g.lineStyle(3,0xffcc86,fade).strokeEllipse(p.x,p.y,18+86*t,10+40*t);
  for(let i=0;i<16;i++){
    const dx=Math.cos(i*2.4)*(20+i*2)*t;
    const x=p.x+dx,y=p.y-15-(82+i*6)*t+195*t*t;
    if(y<p.y+8){
      g.fillStyle(0x371c16,fade).fillRect(x-3,y-3,7,7);
      g.fillStyle(i%2?0xf2bb73:0xbd8160,fade).fillRect(x-3,y-3,6,4);
    }
    g.fillStyle(i%2?0xf8d2a8:0x796059,fade*.55).fillCircle(p.x+dx,p.y-4-(10+i%5*6)*t,4+10*t);
  }
}

export function impactLabel(cue:Cue){
  const id=cue.target;
  if(!id)return '';
  const after=service(cue.after,id),before=service(cue.before,id);
  if(after.held && !before.held)return 'LAST STAND · 1 HP';
  const fallen=cue.after.brotherhood?.down[id];
  if(fallen)return fallen.camp?'CAPTURED':'DOWN · Rescue by '+fallen.until;
  if(!cue.after.units[id])return 'DEFEATED';
  const shield=cue.faction==='obsidian' && cue.before.units[id]?.faction==='victoria' && nearbyBond(cue.before,id)>=3;
  return '−'+cue.damage+' HP'+(after.wound&&!before.wound?' · WOUNDED':shield?' · PROTECTED':'');
}
