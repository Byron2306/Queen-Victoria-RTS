import {favour} from './intrigue';
import {distance, nearbyBond, regular, service} from './brotherhood';
import {refreshAllIntelligence} from './intelligence';
import {tileId} from './board-topology';
import type {WorldState} from './types';

export const morale=(world:WorldState,id:string)=>service(world,id).morale??65;
export const temper=(m:number)=>m===0?'Breaking':m<30?'Shaken':m>=85?'Inspired':'Steady';
export const gear={
  square:'Mason’s square · −2 damage taken',
  spurs:'Cavalry spurs · +2 direct damage',
  bell:'Chapel bell · +4 morale each round',
  clasp:'Shield clasp · −1 damage taken',
};
export type Gear=keyof typeof gear;
export const heirloom=(kind:string):Gear=>kind==='rook'?'square':kind==='knight'?'spurs':kind==='bishop'?'bell':'clasp';

// Resolve once for a whole round. A fallen soldier still awaiting rescue or
// held prisoner counts as present. Departures never award enemy kill credit.
export function settleSpirit(before:WorldState,w:WorldState,victory=false):WorldState {
  const state=w.brotherhood;
  if(!state) return w;
  const losses=new Set([...Object.values(before.units),...Object.values(before.brotherhood?.down??{}).map(d=>d.unit)]
    .filter(u=>regular(u)&&!w.units[u.id]&&!state.down[u.id]).map(u=>u.id));
  const records={...state.records};
  const units={...w.units},combat={...w.combat},military={...w.military},occupancy={...w.occupancy};
  const exposureRoundsByUnit={...w.supply.exposureRoundsByUnit};
  const queen=w.units['victoria-queen'];
  let departure=false;
  for(const u of Object.values(w.units)) {
    if(!regular(u)) continue;
    const id=u.id,s=service(w,id),prior=service(before,id);
    const near=nearbyBond(w,id)>=3;
    const royal=queen && distance(queen.position,u.position)<=2;
    const grief=s.friend && (s.bond??0)>=3 && losses.has(s.friend)?s.friend:undefined;
    const guilt=grief??s.guilt;
    const cut=(exposureRoundsByUnit[id]??0)>=2;
    const rallied=s.ralliedRound===before.turn.round;
    const saved=!prior.recovered && s.recovered;
    const rescued=(s.rescues??0)>(prior.rescues??0);
    const kill=(military[id]?.kills??0)>(before.military[id]?.kills??before.brotherhood?.down[id]?.military.kills??0);
    const stood=s.held && !prior.held;
    const d=w.council?.dynasty;
    const support=(d?.spouse==='Green March'?3:0)+(d?.treaty==='Green March'?6:0)+(d?.heir==='Brother'?2:0)+(w.council?.network?.pact==='Mere'?3:0)+(favour(w.council)==='Mere'?5:0)-(w.council?.plot==='Mere'?5:0);
    const delta=support+(victory?15:0)+(royal?4:0)+(near?5:0)+(s.gear==='bell'?4:0)
      +(kill?10:0)+(rescued?14:0)+(saved?10:0)+(stood?8:0)
      -(s.wound&&!prior.wound?15:0)-(cut?12:0)-(s.trauma?4:0)-(guilt?5:0)
      -losses.size*10-(grief?25:0);
    const value=Math.min(100,Math.max(victory?35:rallied||near||royal||!cut?1:0,morale(w,id)+delta));
    const next={...s,morale:value};
    if(grief) next.guilt=grief;
    if(value===0 && prior.warned && !victory && w.match.status==='active') {
      departure=true;
      next.deserted=true;
      delete occupancy[tileId(u.position)];
      delete units[id];
      delete combat[id];
      delete military[id];
      delete exposureRoundsByUnit[id];
    }
    if(value===0) next.warned=true;
    else delete next.warned;
    records[id]=next;
  }
  for(const [id,c] of Object.entries(combat)) {
    if(c.targetId && records[c.targetId]?.deserted) combat[id]={...c,targetId:null};
  }
  const result={...w,units,occupancy,military,combat,supply:{...w.supply,exposureRoundsByUnit},brotherhood:{...state,records}};
  return departure?refreshAllIntelligence(result):result;
}
