import { UNIT_COMBAT_PROFILES } from '../../sim/combat';
import { tileCenter, tilePolygon, type BoardProjection, type ScreenPoint } from '../board/projection';
import { topologyForWorld } from '../../sim/territory';
import type { UnitState } from '../../sim/types';
import type { Cue, OrderPlayback } from './order-playback';

const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const ease=(v:number)=>clamp(v)**2*(3-2*clamp(v));
export const ranged=(kind:UnitState['kind'])=>kind==='queen'||kind==='bishop'||kind==='rook';
export const release=(cue:Cue)=>cue.impact-400;

export function gait(kind:UnitState['kind'],span:number) {
  const mounted=kind==='knight';
  const count=mounted?3:4;
  return {mounted,count,period:span/count};
}

export const miniatureSheets=['victoria','obsidian'].flatMap(side=>
  ['pawn','knight','bishop','queen','rook','king'].map(kind=>side+'-'+kind));
export const clips={watch:0,travel:8,strike:16,wound:24,fall:32,salute:40,limp:48} as const;

export function unitPose(unit:UnitState,playback:OrderPlayback,projection:BoardProjection,clock=0,selected=false,hp?:number,wound=false) {
  const shadow=unit.faction==='obsidian';
  const kind=unit.kind;
  const heavy=kind==='king'||kind==='rook';
  const sheet=unit.faction+'-'+kind;
  const {cue,elapsed}=playback;
  const health=hp??cue?.before.combat[unit.id]?.health??Infinity;
  const injured=wound||!!cue?.before.brotherhood?.records[unit.id]?.wound||health<=UNIT_COMBAT_PROFILES[kind].maxHealth*.35;
  const offset=unit.id.charCodeAt(unit.id.length-1)*31+kind.charCodeAt(0)*83;
  let column=0, alpha=1, facing=shadow?-1:1, angle=0, lift=0, flash=0;
  // Keep the shadow on the ground during a leap.
  let ground:ScreenPoint|null=null;
  const pose=()=>({sheet,frame:column,alpha,facing,angle,lift,flash,
    position:ground?{x:ground.x,y:ground.y-lift}:null});
  if (cue?.celebration===unit.faction) {
    column=clips.salute+Math.min(7,Math.floor(Math.max(0,elapsed-offset%180)/135));
    return pose();
  }
  if (!cue || (cue.actor!==unit.id && cue.target!==unit.id)) {
    // A lowered lance is an order stance. Keep it steady while selected.
    const cycle=clock?Math.floor((clock+offset)/380)%8:0;
    column=injured?clips.wound+6:clips.watch+(selected?4:kind==='knight'?0:cycle);
    if (clock) angle=facing*(heavy ? .45 : injured ? 1.6 : .9)*Math.sin((clock+offset)/520);
    return pose();
  }
  const topology=topologyForWorld(cue.before).id;
  const origin=cue.before.units[unit.id]!.position;
  const from=tileCenter(origin,projection,topology);
  const to=tileCenter(cue.after.units[unit.id]?.position??origin,projection,topology);
  const other=cue.actor===unit.id?cue.target:cue.actor;
  const aim=other?cue.before.units[other]?.position:cue.highlight?.[0];
  const target=aim?tileCenter(aim,projection,topology):to;
  const dx=target.x-from.x,dy=target.y-from.y;
  const length=Math.max(1,Math.hypot(dx,dy));
  const tile=tilePolygon(origin,projection,topology);
  const size=Math.hypot(tile[2]!.x-tile[1]!.x,tile[2]!.y-tile[1]!.y);
  if (Math.abs(dx)>Math.max(1,size*.09)) facing=Math.sign(dx);
  const age=elapsed-cue.impact;
  if (cue.target===unit.id) {
    if (age<0) {
      const brace=ease((age+320)/320);
      angle=-facing*brace*(heavy?2:5);
      column=injured?clips.wound+6:clips.watch+Math.floor(4*brace);
      return pose();
    }
    const dead=!cue.after.units[unit.id];
    flash=1-clamp(age/145);
    const recoil=ease(age/96)*(dead?1:1-ease((age-96)/270));
    const push=recoil*size*(heavy ? .085 : .155);
    ground={x:from.x-push*dx/length,y:from.y-push*dy/length};
    const wounded=(cue.after.combat[unit.id]?.health??0)<=UNIT_COMBAT_PROFILES[kind].maxHealth*.35;
    column=dead?clips.fall+Math.min(7,Math.floor(age/71))
      :age<440?clips.wound+Math.floor(age/55):wounded?clips.wound+6:clips.watch;
    angle=-facing*(dead?8*ease(age/360):(heavy?4:10)*recoil);
    if (dead) alpha=clamp((cue.duration-elapsed)/180);
    return pose();
  }
  if (cue.target && !cue.after.units[cue.target] && age>=335 && to.x===from.x && to.y===from.y) {
    column=clips.salute+Math.min(7,Math.floor((age-335)/50));
    return pose();
  }
  const start=cue.damage?cue.impact+180:0;
  if ((to.x!==from.x||to.y!==from.y) && elapsed>=start) {
    const span=cue.duration-start-50;
    const t=clamp((elapsed-start)/span);
    const {mounted,count}=gait(kind,span);
    const stride=t*count;
    const phase=stride%1;
    const travel=t-Math.sin(t*2*Math.PI)*.035;
    ground={x:from.x+(to.x-from.x)*travel,y:from.y+(to.y-from.y)*travel};
    lift=size*(mounted ? .118 : heavy ? .032 : .057)*Math.sin(phase*Math.PI)**2;
    angle=facing*((mounted?4:heavy?1.8:2.6)*Math.sin(phase*2*Math.PI)+2*Math.sin(t*Math.PI));
    const frame=Math.floor(stride*(mounted?8:4))%8;
    column=t===1?(injured?clips.wound+6:clips.watch):(injured?clips.limp:clips.travel)+frame;
    if (injured) {
      lift*=phase<.5?.35:.65;
      angle+=facing*3*Math.sin(stride*Math.PI);
    }
    return pose();
  }
  if (cue.damage!==undefined || cue.action==='siege' || cue.action==='ability') {
    if(kind==='knight' && age < -200 && cue.target){
      const stride=3*elapsed/cue.impact;
      const reach=Math.min(length*.54,size*.67)*ease(elapsed/cue.impact)*.74;
      ground={x:from.x+dx/length*reach,y:from.y+dy/length*reach};
      column=(injured?clips.limp:clips.travel)+Math.floor(stride*8)%8;
      lift=size*(injured?.045:.11)*Math.sin(stride*Math.PI)**2;
      angle=facing*4*Math.sin(stride*2*Math.PI);
      return pose();
    }
    const cast=ranged(kind)||cue.action==='siege'||cue.action==='ability';
    const contact=cast?Math.max(160,release(cue)):cue.impact;
    const wind=ease(elapsed/(contact*.62));
    const drive=ease((elapsed-contact*.62)/(contact*.38));
    const recover=ease((elapsed-contact-85)/(cast?440:300));
    const thrust=(drive-.18*wind)*(1-recover);
    const windup=kind==='knight' && cue.target ? (age+200)/200 : elapsed/contact;
    column=elapsed<contact ? clips.strike+Math.floor(windup*5)
      : elapsed<contact+330 ? clips.strike+5+Math.floor((elapsed-contact)/110)
      : injured ? clips.wound+6 : clips.watch;
    angle=facing*(drive*12-wind*6)*(1-recover);
    if (cast) {
      const kick=Math.sin(Math.PI*clamp((elapsed-contact)/240));
      ground={x:from.x-facing*size*kick*(kind==='rook' ? .14 : .055),y:from.y};
      if (!heavy) lift=size*.085*wind*(1-recover);
    } else {
      const reach=Math.min(length*(kind==='knight' ? .54 : .4),size*.67);
      const offset=reach*(kind==='knight' && cue.target ? (.64+.36*ease((age+200)/200))*(1-recover):thrust);
      ground={x:from.x+dx/length*offset,y:from.y+dy/length*offset};
      lift=size*(kind==='knight' ? .19 : .065)*Math.sin(drive*Math.PI);
    }
  }
  return pose();
}
