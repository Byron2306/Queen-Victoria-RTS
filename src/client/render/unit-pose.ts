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

// The ground point stays separate from vertical lift so the shadow never jumps.
export function unitPose(unit:UnitState,playback:OrderPlayback,projection:BoardProjection,clock=0,selected=false) {
  const shadow=unit.faction==='obsidian';
  const kind=unit.kind;
  const heavy=kind==='king'||kind==='rook';
  const sheet=heavy?'heavy':shadow?'shadow':'royal';
  const row=heavy?Number(shadow)*2+Number(kind==='king'):['pawn','knight','bishop','queen'].indexOf(kind);
  const {cue,elapsed}=playback;
  let column=0, alpha=1, facing=shadow?-1:1, angle=0, lift=0, flash=0;
  let ground:ScreenPoint|null=null;
  const pose=()=>({sheet,frame:row*8+column,alpha,facing,angle,lift,flash,
    position:ground?{x:ground.x,y:ground.y-lift}:null});
  if (!cue || (cue.actor!==unit.id && cue.target!==unit.id)) {
    if (clock) {
      const offset=unit.id.charCodeAt(unit.id.length-1)*31+row*83;
      const cycle=(clock+offset*17)%(kind==='knight'?2900:4400);
      angle=Math.sin(clock*.002+offset)*(selected?1.7:.7);
      if (selected && cycle<560) column=4;
      else if (kind==='knight' && cycle<320) column=cycle<160?1:2;
    }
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
    if (age<0) return pose();
    const dead=!cue.after.units[unit.id];
    flash=1-clamp(age/145);
    const recoil=ease(age/96)*(dead?1:1-ease((age-96)/270));
    const push=recoil*size*(heavy ? .085 : .155);
    ground={x:from.x-push*dx/length,y:from.y-push*dy/length};
    angle=-facing*recoil*(dead?20:10);
    column=age<380?6:0;
    if (dead && age>220) {
      angle=facing*9*(1-ease((age-220)/145));
      column=7;
      alpha=clamp((cue.duration-elapsed)/270);
    }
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
    column=t===1?0:Math.floor(stride*(mounted?4:2))%4;
    return pose();
  }
  if (cue.damage || cue.action==='siege' || cue.action==='ability') {
    const cast=ranged(kind)||cue.action==='siege'||cue.action==='ability';
    const contact=cast?Math.max(160,release(cue)):cue.impact;
    const wind=ease(elapsed/(contact*.62));
    const drive=ease((elapsed-contact*.62)/(contact*.38));
    const recover=ease((elapsed-contact-85)/(cast?440:300));
    const thrust=(drive-.18*wind)*(1-recover);
    column=elapsed<contact*.72?4:recover<.86?5:0;
    angle=facing*(drive*12-wind*6)*(1-recover);
    if (cast) {
      const kick=Math.sin(Math.PI*clamp((elapsed-contact)/240));
      ground={x:from.x-facing*size*kick*(kind==='rook' ? .14 : .055),y:from.y};
      if (!heavy) lift=size*.085*wind*(1-recover);
    } else {
      const reach=Math.min(length*(kind==='knight' ? .54 : .4),size*.67);
      const offset=reach*thrust;
      ground={x:from.x+dx/length*offset,y:from.y+dy/length*offset};
      lift=size*(kind==='knight' ? .19 : .065)*Math.sin(drive*Math.PI);
    }
  }
  return pose();
}
