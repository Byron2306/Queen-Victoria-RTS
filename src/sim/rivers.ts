import { tileId as key } from './board-topology';
import type { Coord, Faction, WorldState } from './types';

type Water = {kind:'river'|'ford'|'shallows'} | {kind:'bridge'; hp:number; worked?:number};
export type Rivers = Readonly<Record<string,Water>>;
export type Work = 'demolish'|'rebuild';
export const waterAt = (world:WorldState,c:Coord)=>world.rivers?.[key(c)];
export const highWater = (world:WorldState)=>(world.turn.round-1)%6>=4;
export function forecast(world:WorldState) {
  const phase=(world.turn.round-1)%6;
  return highWater(world)?'Flood · recedes round '+(world.turn.round+6-phase)
    :'Low water · flood round '+(world.turn.round+4-phase);
}

export function waterways(chapter:number):Rivers {
  const map:Record<string,Water>={};
  const x=chapter===1||chapter===4?11:10;
  const bridges=[[14,15],[13,17],[15,18],[16,18],[12,15]][chapter]!;
  for(let y=11;y<=20;y++) {
    const tile:Water=bridges.includes(y)?{kind:'bridge',hp:2}
      :{kind:y===(chapter===1?12:19)?'ford':y===(chapter===1?19:12)?'shallows':'river'};
    map[x+','+y]=map[(31-x)+','+(31-y)]=tile;
  }
  // Two harbour arms. The inner quay is walkable only at low tide.
  if(chapter===3) for(const [x,y] of [[8,11],[9,11],[8,12],[9,12],[9,13],[11,13],[12,13],[13,13],[13,14],[14,14],[14,15],[11,17],[12,17]] as const){
    map[x+','+y]=map[(31-x)+','+(31-y)]={kind:y===12||y===14||y===17?'shallows':'river'};
  }
  return map;
}

export function submerged(world:WorldState,c:Coord) {
  const w=waterAt(world,c);
  return w?.kind==='river' || (w?.kind==='bridge' && !w.hp) || (w?.kind==='shallows' && highWater(world));
}

export function contested(world:WorldState,c:Coord,observer?:Faction) {
  const w=waterAt(world,c);
  if (!w || w.kind==='river') return false;
  let side:Faction|undefined;
  for(const u of Object.values(world.units)) {
    if(Math.max(Math.abs(u.position.x-c.x),Math.abs(u.position.y-c.y))>1 || !world.combat[u.id]?.health) continue;
    if(observer && u.faction!==observer &&
      world.intelligence.byFaction[observer][key(u.position)]?.visibility!=='observed') continue;
    if(side && side!==u.faction) return true;
    side=u.faction;
  }
  return false;
}

export function workBridge(world:WorldState,faction:Faction,id:string,c:Coord,work:Work):WorldState|null {
  const span=waterAt(world,c), u=world.units[id];
  if(span?.kind!=='bridge' || span.worked===world.turn.round || !u || u.faction!==faction ||
    !world.combat[id]?.health || Math.max(Math.abs(u.position.x-c.x),Math.abs(u.position.y-c.y))!==1 ||
    world.occupancy[key(c)] || contested(world,c)) return null;
  const hp=span.hp+(work==='rebuild'?1:-1);
  if(hp<0 || hp>2) return null;
  return {...world,rivers:{...world.rivers,[key(c)]:{kind:'bridge',hp,worked:world.turn.round}}};
}

export function waterLabel(world:WorldState,c:Coord) {
  const w=waterAt(world,c);
  if (!w) return '';
  if(w.kind==='bridge') return ['Ruined bridge · closed','Damaged bridge · open','Timber bridge · intact'][w.hp]!;
  if(w.kind==='river') return 'Deep river · impassable';
  return w.kind==='ford'?'Stone ford · always open':'Low ford · '+forecast(world);
}
