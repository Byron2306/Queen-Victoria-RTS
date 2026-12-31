import type {Coord,UnitState,UnitMilitaryRecord,WorldState} from './types';
import {combatStateFor,UNIT_COMBAT_PROFILES} from './combat';
import {topologyForWorld} from './territory';
import {isFortificationBlockingCell} from './fortifications';
import {blockedGround} from './terrain';
import {burning} from './wildfire';
import {KILL_REWARD} from './economy';
import {tileId} from './board-topology';

export const paths={
  sentinel:'Sentinel · Absorbs 3 damage per direct hit.',
  vanguard:'Vanguard · Deals 3 extra damage per direct hit.',
  surgeon:'Surgeon · Rescue and treat within 2, restore 20 extra HP and waive treatment cost.',
};
export type Path=keyof typeof paths;
export const injuries={
  shoulder:'Torn shoulder · −2 direct damage',
  ribs:'Cracked ribs · +2 damage taken',
  burns:'Burns · −1 damage dealt, +1 taken',
};
type Injury=keyof typeof injuries;
export interface Service {
  wound?:Injury; path?:Path; friend?:string; bond?:number;
  rescues?:number; savedBy?:string; treatedBy?:string; scars?:number;
  recovered?:boolean;
}
export interface Casualty {unit:UnitState; military:UnitMilitaryRecord; until:number; attacker?:string; bonus?:boolean}
export interface Brotherhood {
  records:Record<string,Service>;
  down:Record<string,Casualty>;
}
export const musterField=():Brotherhood=>({records:{},down:{}});
export const service=(w:WorldState,id:string):Service=>w.brotherhood?.records[id]??{};
export const regular=(u?:UnitState)=>u?.faction==='victoria' && u.kind!=='queen' && u.kind!=='king';
export const distance=(a:Coord,b:Coord)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y));
export const eligible=(w:WorldState,id:string)=>regular(w.units[id]) && !service(w,id).path &&
  ((w.military[id]?.kills??0)>=5 || (service(w,id).rescues??0)>=2);

export function nearbyBond(w:WorldState,id:string) {
  const s=service(w,id),u=w.units[id],friend=s.friend && w.units[s.friend];
  return u && friend && distance(u.position,friend.position)<=2 ? s.bond??0 : 0;
}
export function companyDamage(w:WorldState,a:string,b:string,damage:number) {
  if(!w.brotherhood) return damage;
  const x=service(w,a),y=service(w,b);
  const attack=(x.path==='vanguard'?3:0)+(nearbyBond(w,a)>=6?2:0)-
    (x.wound==='shoulder'?2:x.wound==='burns'?1:0);
  const armour=(y.path==='sentinel'?3:0)+(nearbyBond(w,b)>=3?2:0)-
    (y.wound==='ribs'?2:y.wound==='burns'?1:0);
  return Math.max(1,damage+attack-armour);
}

// Track damage at its source, including attrition. A rescue reserves the
// original soldier's slot, never an attackable unit or a second occupancy.
export function canFall(w:WorldState,id:string) {
  return !!w.brotherhood && regular(w.units[id]) && !service(w,id).recovered;
}
export function casualties(before:WorldState,after:WorldState,attacker?:string,bonus=false):WorldState {
  const state=after.brotherhood;
  if(!state) return after;
  const records={...state.records},down={...state.down};
  for(const u of Object.values(before.units)) {
    if(!regular(u)) continue;
    const id=u.id, hp=after.combat[id]?.health??0, old=records[id]??{};
    if(hp>UNIT_COMBAT_PROFILES[u.kind].maxHealth*.4 || hp>=(before.combat[id]?.health??0)) continue;
    const wound=burning(before,u.position)?'burns':u.kind==='rook'||u.kind==='bishop'?'shoulder':'ribs';
    if(!old.wound) records[id]={...old,wound,scars:(old.scars??0)+1};
    if(!after.units[id] && !old.recovered) {
      down[id]={unit:u,military:before.military[id]!,until:before.turn.round+2,...(attacker?{attacker,bonus}:{})};
    }
  }
  return {...after,brotherhood:{records,down}};
}
export function expire(w:WorldState) {
  if(!w.brotherhood) return w;
  const down=Object.fromEntries(Object.entries(w.brotherhood.down).filter(([,v])=>v.until>w.turn.round));
  const military={...w.military};
  let gold=w.economy.crownPower.obsidian;
  for(const d of Object.values(w.brotherhood.down)) {
    if(!d.attacker || d.until>w.turn.round) continue;
    const record=military[d.attacker];
    if(record) military[d.attacker]={...record,kills:record.kills+1};
    gold+=Math.floor(KILL_REWARD[d.unit.kind]*(d.bonus?1.25:1));
  }
  return {...w,brotherhood:{...w.brotherhood,down},military,
    economy:{...w.economy,crownPower:{...w.economy.crownPower,obsidian:gold}}};
}

export type Care={kind:'rescue'|'treat';unitId:string;patient:string}|
  {kind:'specialise';unitId:string;path:Path};
export function careRange(w:WorldState,id:string,patient:string) {
  const r=service(w,id);
  return r.path==='surgeon'||(r.friend===patient && (r.bond??0)>=3)?2:1;
}
export function care(w:WorldState,o:Care):WorldState|null {
  const state=w.brotherhood, actor=w.units[o.unitId];
  if(!state || !actor || actor.faction!=='victoria' || !w.combat[actor.id]?.health) return null;
  const records={...state.records},down={...state.down};
  const old=service(w,actor.id);
  if(o.kind==='specialise') {
    if(!eligible(w,actor.id)||!Object.hasOwn(paths,o.path)) return null;
    records[actor.id]={...old,path:o.path};
    return {...w,brotherhood:{records,down}};
  }
  const id=o.patient, p=service(w,id),victim=down[id];
  const unit=o.kind==='rescue'?victim?.unit:w.units[id];
  if(!unit || !regular(unit) || distance(actor.position,unit.position)>careRange(w,actor.id,id)) return null;
  const medic=old.path==='surgeon';
  const max=UNIT_COMBAT_PROFILES[unit.kind].maxHealth;
  if(o.kind==='treat') {
    const cost=medic?0:3;
    if(!p.wound || w.economy.crownPower.victoria<cost || !w.combat[id]) return null;
    const healed={...p,treatedBy:actor.id};
    delete healed.wound;
    records[id]=healed;
    const hp=Math.min(max,w.combat[id]!.health+(medic?45:25));
    return {...w,brotherhood:{records,down},combat:{...w.combat,[id]:{...w.combat[id]!,health:hp}},
      economy:{...w.economy,crownPower:{...w.economy.crownPower,victoria:w.economy.crownPower.victoria-cost}}};
  }
  if(!victim || victim.until<w.turn.round || w.units[id] || p.recovered) return null;
  // Pull the patient to the rescuer's side even when an enemy holds the site.
  const cells:Coord[]=[];
  const map=topologyForWorld(w);
  for(let dx=-1;dx<=1;dx++) for(let dy=-1;dy<=1;dy++) {
    const c={x:actor.position.x+dx,y:actor.position.y+dy};
    if(map.isPlayableCell(c.x,c.y) && !w.occupancy[tileId(c)] && !blockedGround(w,c) &&
       !burning(w,c) && !isFortificationBlockingCell(w,c)) cells.push(c);
  }
  const position=cells.sort((a,b)=>a.x-b.x||distance(a,unit.position)-distance(b,unit.position))[0];
  if(!position) return null;
  delete down[id];
  const rescued={...unit,position};
  const sworn=old.friend===id && (old.bond??0)>=6;
  const health=Math.min(max,Math.ceil(max*.4)+(medic?20:0)+(sworn?10:0));
  records[id]={...p,recovered:true,savedBy:actor.id};
  records[actor.id]={...old,rescues:(old.rescues??0)+1};
  return {...w,brotherhood:{records,down},units:{...w.units,[id]:rescued},
    occupancy:{...w.occupancy,[tileId(position)]:id},military:{...w.military,[id]:victim.military},
    combat:{...w.combat,[id]:{...combatStateFor(rescued),health}}};
}
