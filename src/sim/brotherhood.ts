import {warModifier} from './war';
import {favour} from './intrigue';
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
  morale?:number; guilt?:string; warned?:boolean; deserted?:boolean;
  gear?:import('./spirit').Gear;
  ralliedRound?:number; stand?:boolean; held?:boolean;
  recovered?:boolean;
  captivity?:number;
  trauma?:boolean;
  vendetta?:string;
  release?:'ransom'|'breakout';
  ralliedBy?:string;
}
export interface Camp {
  cell:Coord; captor:string; title:string; price:number;
  terms?:number; breach?:number;
}
export interface Casualty {camp?:Camp; unit:UnitState; military:UnitMilitaryRecord; until:number; attacker?:string; bonus?:boolean}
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
export function gaoler(id:string) {
  const names=['The Ash Wolf','Lord Blackthorn','The Raven of Vey','The Grey Marshal','The Bell Keeper','The Iron Vicar'];
  return names[Array.from(id).reduce((n,c)=>n*31+c.charCodeAt(0)>>>0,0)%names.length]!;
}
export function companyDamage(w:WorldState,a:string,b:string,damage:number) {
  if(!w.brotherhood) return damage;
  const x=service(w,a),y=service(w,b);
  const resolve=(x.morale??65)>=85?2:(x.morale??65)<30?-2:0;
  const royal=w.council?.dynasty;
  const court=w.units[a]?.faction==='victoria'?((royal?.treaty==='Fjords'?2:0)+(favour(w.council)==='Ashford'?2:0)-(w.council?.plot==='Ashford'?2:0)):0;
  const attack=court+resolve+(x.gear==='spurs'?2:0)+(x.vendetta===b?5:0)-(x.trauma && nearbyBond(w,a)<3?2:0)+(x.path==='vanguard'?3:0)+(nearbyBond(w,a)>=6?2:0)-
    (x.wound==='shoulder'?2:x.wound==='burns'?1:0);
  const armour=(royal?.spouse==='Fjords' && w.units[b]?.faction==='victoria'?1:0)+(w.units[b]?.faction==='victoria' && w.council?.network?.pact==='Ashford'?1:0)+(y.gear==='square'?2:y.gear==='clasp'?1:0)+(y.path==='sentinel'?3:0)+(nearbyBond(w,b)>=3?2:0)-
    (y.wound==='ribs'?2:y.wound==='burns'?1:0);
  let formation=0;
  if(w.council?.war) {
    const actor=w.units[a]!,target=w.units[b]!;
    const supported=(id:string)=>Object.values(w.units).some(u=>u.id!==id && u.faction==='victoria' &&
      ['pawn','bishop','knight'].includes(u.kind) && w.combat[u.id]?.health &&
      Math.max(Math.abs(u.position.x-w.units[id]!.position.x),Math.abs(u.position.y-w.units[id]!.position.y))<=2);
    const atBeacon=(unit:typeof actor)=>Object.values(w.territory.nodes).some(n=>distance(n.center,unit.position)<=1);
    if(actor.faction==='victoria'){
      if(actor.kind==='pawn' && atBeacon(actor))formation+=4;
      if(actor.kind==='knight' && atBeacon(target))formation+=4;
      if(actor.kind==='bishop' && target.kind==='knight')formation+=4;
      if(actor.kind==='knight') formation+=5;
      if(actor.kind==='bishop' && ['rook','king','queen'].includes(target.kind)) formation+=7;
      if(['queen','rook'].includes(actor.kind) && !supported(a) && !w.heroes.victoria.activeAbility)
        formation-=Math.floor(damage/5);
    } else if(target.kind==='pawn' || supported(b)) {
      formation-=3;
      if(target.kind==='pawn' && atBeacon(target))formation-=2;
    }
  }
  return Math.max(1,damage+formation+attack-armour+warModifier(w,a,b));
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
  for(const [id,r] of Object.entries(records)) {
    if(r.vendetta && before.units[r.vendetta] && !after.units[r.vendetta]) {
      const copy={...r};
      delete copy.vendetta;
      if(attacker===id) delete copy.trauma;
      records[id]=copy;
    }
  }
  for(const u of Object.values(before.units)) {
    if(!regular(u)) continue;
    const id=u.id, hp=after.combat[id]?.health??0, old=records[id]??{};
    if(hp>UNIT_COMBAT_PROFILES[u.kind].maxHealth*.4 || hp>=(before.combat[id]?.health??0)) continue;
    const wound=burning(before,u.position)?'burns':u.kind==='rook'||u.kind==='bishop'?'shoulder':'ribs';
    if(!old.wound) records[id]={...records[id],wound,scars:(old.scars??0)+1};
    if(!after.units[id] && !old.recovered) {
      down[id]={unit:u,military:before.military[id]!,until:before.turn.round+2,...(attacker?{attacker,bonus}:{})};
    }
  }
  return {...after,brotherhood:{records,down}};
}
// Keep camps on dry ground in the contested centre. They are objectives,
// not additional occupants, so a guard can stand on the gate.
function prison(w:WorldState,d:Casualty,down:Brotherhood['down']):Camp|undefined {
  const watch=Object.values(w.units).filter(u=>u.faction==='obsidian' && distance(u.position,d.unit.position)<=1)
    .sort((a,b)=>Number(b.id===d.attacker)-Number(a.id===d.attacker)||a.id.localeCompare(b.id))[0];
  if(!watch) return;
  const cells:Coord[]=[];
  for(let x=14;x<=19;x++) for(let y=12;y<=19;y++) {
    const c={x,y};
    if(!topologyForWorld(w).isPlayableCell(x,y)||blockedGround(w,c)||burning(w,c)||
      isFortificationBlockingCell(w,c)||w.occupancy[tileId(c)]||Object.values(down).some(v=>v.camp && distance(v.camp.cell,c)<2)) continue;
    cells.push(c);
  }
  const cell=cells.sort((a,b)=>distance(a,d.unit.position)-distance(b,d.unit.position)||b.x-a.x)[0];
  if(!cell) return;
  return {cell,captor:watch.id,title:cell.y<16?'Blackthorn Gaol':'Raven Hollow',
    price:8+Math.min(8,d.military.kills)+(service(w,d.unit.id).path?3:0)};
}
export function expire(w:WorldState) {
  if(!w.brotherhood) return w;
  const down=Object.fromEntries(Object.entries(w.brotherhood.down).filter(([,v])=>v.camp || v.until>w.turn.round));
  const records={...w.brotherhood.records};
  const military={...w.military};
  let gold=w.economy.crownPower.obsidian;
  for(const d of Object.values(w.brotherhood.down)) {
    if(d.camp || d.until>w.turn.round) continue;
    const camp=prison(w,d,down);
    if(camp) {
      const id=d.unit.id;
      down[id]={...d,camp};
      records[id]={...records[id],captivity:(records[id]?.captivity??0)+1,trauma:true,vendetta:camp.captor};
      continue;
    }
    if(!d.attacker) continue;
    const record=military[d.attacker];
    if(record) military[d.attacker]={...record,kills:record.kills+1};
    gold+=Math.floor(KILL_REWARD[d.unit.kind]*(d.bonus?1.25:1));
  }
  return {...w,brotherhood:{records,down},military,
    economy:{...w.economy,crownPower:{...w.economy.crownPower,obsidian:gold}}};
}

export type Care={kind:'rescue'|'treat'|'parley'|'ransom'|'breach'|'breakout'|'rally'|'stand';unitId:string;patient:string}|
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
  const camp=victim?.camp;
  if(o.kind==='stand') {
    if(id!==actor.id || !regular(actor) || p.held || p.stand || (p.morale??65)<85) return null;
    records[id]={...p,stand:true,morale:p.morale!-20};
    return {...w,brotherhood:{records,down}};
  }
  if(o.kind==='rally') {
    const ally=w.units[id];
    if(!ally || !regular(ally) || (!p.trauma && !p.guilt && (p.morale??65)>=65) || p.ralliedRound===w.turn.round || actor.id===id || distance(actor.position,ally.position)>1 ||
      !(actor.kind==='queen'||old.path==='surgeon'||(p.friend===actor.id && (p.bond??0)>=3))) return null;
    const healed={...p,ralliedBy:actor.id,ralliedRound:w.turn.round,morale:Math.min(100,(p.morale??65)+35)};
    delete healed.guilt;
    delete healed.warned;
    delete healed.trauma;
    records[id]=healed;
    return {...w,brotherhood:{records,down}};
  }
  let economy=w.economy;
  if(camp && victim) {
    const round=w.turn.round;
    if(o.kind==='parley'||o.kind==='ransom') {
      if(actor.kind!=='queen') return null;
      if(o.kind==='parley') {
        if(camp.terms) return null;
        down[id]={...victim,camp:{...camp,terms:round+1,price:camp.price-4}};
        return {...w,brotherhood:{records,down}};
      }
      const power=economy.crownPower;
      if((camp.terms??0)>round || power.victoria<camp.price) return null;
      economy={...economy,crownPower:{victoria:power.victoria-camp.price,obsidian:power.obsidian+camp.price}};
    } else if(o.kind==='breach'||o.kind==='breakout') {
      if(distance(actor.position,camp.cell)>1) return null;
      if(o.kind==='breach') {
        if(camp.breach) return null;
        down[id]={...victim,camp:{...camp,breach:round+1}};
        return {...w,brotherhood:{records,down}};
      }
      if(!camp.breach || camp.breach>round) return null;
    } else return null;
  } else if(o.kind!=='rescue' && o.kind!=='treat') return null;
  const unit=o.kind==='treat'?w.units[id]:victim?.unit;
  if(!unit || !regular(unit) || (!camp && distance(actor.position,unit.position)>careRange(w,actor.id,id))) return null;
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
  if(!victim || (!camp && victim.until<w.turn.round) || w.units[id] || p.recovered) return null;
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
  records[id]={...p,recovered:true,savedBy:actor.id,...(camp?{release:o.kind==='ransom'?'ransom' as const:'breakout' as const}:{})};
  if(o.kind!=='ransom') records[actor.id]={...old,rescues:(old.rescues??0)+1};
  return {...w,economy,brotherhood:{records,down},units:{...w.units,[id]:rescued},
    occupancy:{...w.occupancy,[tileId(position)]:id},military:{...w.military,[id]:victim.military},
    combat:{...w.combat,[id]:{...combatStateFor(rescued),health}}};
}
