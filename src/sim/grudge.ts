import {canUnitAttackTarget} from './combat';
import {createFactionPlanningWorld} from './intelligence-view';
import {validateMoveKnowledge} from './knowledge-legality';
import {validateMoveGeometry} from './geometry';
import {topologyForWorld} from './territory';
import {burning} from './wildfire';
import {terrainAt} from './terrain';
import type {WorldState,UnitState} from './types';
import type {TacticalOrder} from './orders';
import {isTileObserved} from './intelligence';
import {captain} from './war';

export const blades=[
  {name:'Sable Vey',line:'I have sewn your name into the lining of my glove.',kind:'knight',echo:'You got away once. I kept the glove.'},
  {name:'The Iron Wolf',line:'No grave for you until I have brought back your colours.',kind:'rook',echo:'I know that banner. This time I shall take it home.'},
  {name:'Brother Thorne',line:'The bells have already begun. You have three strokes left.',kind:'bishop',echo:'Do you remember the bells? I had them recast.'},
] as const;
export type Verdict='escaped'|'avenged'|'struck'|'lost';
export interface Feud {
  heat:number; first:number; last:number; fields:number; kills:number; rescues:number;
  commanders:number[]; escapes:number; bladesBroken:number; strikes:number;
  rival:number; lastWrit?:number;
}
export interface Writ {
  target:string; hunter:string; issued:number; until:number; ward?:boolean;
}
export interface Ledger {
  names:Record<string,Feud>;
  writ:Writ|null;
  recent:{target:string;round:number;result:Verdict}|null;
  lastRound:number;
}
export interface Deed {id:string;kind:'kill'|'commander'|'rescue'|'challenge'|'strike'}
export const carryGrudges=(old:Ledger):Ledger=>({names:old.names,writ:null,recent:null,lastRound:0});
const soldier=(u:UnitState)=>u.faction==='victoria' && u.kind!=='king' && u.kind!=='queen';
const gap=(a:UnitState,b:UnitState)=>Math.max(Math.abs(a.position.x-b.position.x),Math.abs(a.position.y-b.position.y));

// Resolution supplies the actual attacker, even when a support chain assisted.
// Never identify an unseen killer by consulting the player's kill statistics.
export function deed(before:WorldState,after:WorldState,o:TacticalOrder):Deed|null {
  if(!before.council || !('unitId' in o)) return null;
  const u=before.units[o.unitId];
  if(!u) return null;
  const mark=before.ai.obsidian.grudge?.writ;
  if(o.kind==='attack' && mark?.hunter===u.id && mark.target===o.targetUnitId)
    return {id:mark.target,kind:'strike'};
  if(!soldier(u) || !isTileObserved(before,'obsidian',u.position)) return null;
  if(o.kind==='rescue'||o.kind==='breakout') return {id:u.id,kind:'rescue'};
  if(o.kind!=='attack'&&o.kind!=='assault') return null;
  const id=o.targetUnitId;
  if(!after.units[id]) return {id:u.id,kind:captain(before).id===id?'commander':'kill'};
  if(id===before.match.sovereigns.obsidian.kingId) return {id:u.id,kind:'challenge'};
  return null;
}

export function protector(w:WorldState,id:string) {
  const u=w.units[id],s=w.brotherhood?.records[id];
  if(!u) return;
  return Object.values(w.units).find(v=>v.id!==id && v.faction==='victoria' &&
    gap(u,v)<=(s?.friend===v.id && (s.bond??0)>=3?2:1));
}

export function duelBonus(w:WorldState,a:string,b:string) {
  const mark=w.ai.obsidian.grudge?.writ;
  if(!mark || w.turn.round>mark.until) return 0;
  if(mark.target===a && mark.hunter===b) return 6;
  if(mark.hunter!==a || mark.target!==b || mark.ward || protector(w,b)) return 0;
  return 12;
}

export function buyWard(w:WorldState):WorldState|null {
  const g=w.ai.obsidian.grudge,mark=g?.writ,cash=w.economy.crownPower;
  if(!g||!mark||!w.units[mark.target]||!w.units[mark.hunter]||mark.ward||w.turn.round>mark.until||cash.victoria<3||
    w.match.status!=='active'||w.turn.phase!=='victoria_command'||w.pendingOrders.length) return null;
  return {...w,economy:{...w.economy,crownPower:{...cash,victoria:cash.victoria-3}},
    ai:{...w.ai,obsidian:{...w.ai.obsidian,grudge:{...g,writ:{...mark,ward:true}}}}};
}

// Both assignment and pursuit use the same projected board and legal steps.
export function huntMove(planning:WorldState,hunter:UnitState,target:UnitState) {
  const from=hunter.position;
  const distance=(p:UnitState['position'])=>Math.max(Math.abs(p.x-target.position.x),Math.abs(p.y-target.position.y));
  const rival=planning.ai.obsidian.grudge?.names[target.id]?.rival;
  const preference=(p:UnitState['position'])=>{
    // Vey slips into cover, the Wolf closes quickly and Thorne seeks high ground.
    const ground=terrainAt(planning,p);
    const terrainBonus=(rival===0&&ground==='forest')||(rival===2&&ground==='hill')?1.5:0;
    return distance(p)-terrainBonus;
  };
  return topologyForWorld(planning).allPlayableCells().filter(to=>
    distance(to)<distance(from) && !planning.occupancy[to.x+','+to.y] &&
    validateMoveKnowledge(planning,'obsidian',from,to,hunter.kind).legal &&
    validateMoveGeometry(planning,hunter,to).legal && !burning(planning,to))
    .sort((a,b)=>preference(a)-preference(b)||a.y-b.y||a.x-b.x)[0];
}

// Run once at dusk. A fresh warrant cannot affect the orders that caused it.
export function settleGrudges(w:WorldState,round:number,deeds:readonly Deed[]):WorldState {
  const c=w.council,old=w.ai.obsidian.grudge;
  if(!c || old?.lastRound===round) return w;
  const names={...old?.names},chapter=c.chapter;
  const touch=(id:string)=>{
    const prev=names[id];
    const entry:Feud=prev?{...prev,fields:prev.fields+Number(prev.last!==chapter),last:chapter}:
      {heat:0,first:chapter,last:chapter,fields:1,kills:0,rescues:0,commanders:[],escapes:0,bladesBroken:0,strikes:0,
        rival:Array.from(id).reduce((n,ch)=>n+ch.charCodeAt(0),0)%blades.length};
    names[id]=entry;
    return entry;
  };
  for(const d of deeds) {
    if(d.kind==='strike') continue;
    const f=touch(d.id);
    if(d.kind==='commander') f.commanders=[...new Set([...f.commanders,chapter])];
    if(d.kind==='kill'||d.kind==='commander') f.kills++;
    if(d.kind==='rescue') f.rescues++;
    f.heat=Math.min(12,f.heat+(d.kind==='commander'?6:d.kind==='kill'?2:3));
  }
  const visible=Object.values(w.units).filter(u=>soldier(u)&&isTileObserved(w,'obsidian',u.position));
  for(const u of visible) {
    const veteran=(w.military[u.id]?.kills??0)>=5;
    if(!names[u.id]&&!veteran) continue;
    const f=touch(u.id);
    if(veteran) f.heat=Math.max(f.heat,3);
  }
  let writ=old?.writ??null,recent=old?.recent??null,field=w;
  if(writ) {
    const {target,hunter}=writ;
    const result:Verdict|null=deeds.some(d=>d.kind==='strike'&&d.id===target)?'struck':
      !w.units[target]?'lost':!w.units[hunter]?'avenged':
      w.turn.round>writ.until?'escaped':null;
    if(result) {
      const f=touch(target);
      if(result==='avenged') {f.bladesBroken++;f.rival=(f.rival+1)%blades.length;}
      if(result==='escaped') f.escapes++;
      if(result==='struck') f.strikes++;
      if(result==='avenged'||result==='escaped') {
        const cash=w.economy.crownPower;
        field={...w,economy:{...w.economy,crownPower:{...cash,victoria:cash.victoria+(result==='avenged'?4:2)}}};
        f.heat=Math.min(12,f.heat+2);
      }
      recent={target,round,result};
      writ=null;
    }
  } else if(w.match.status==='active' && (!recent||round>recent.round+1)) {
    const candidates=visible.filter(u=>names[u.id] && names[u.id]!.heat>=3 && names[u.id]!.lastWrit!==chapter)
      .sort((a,b)=>names[b.id]!.commanders.length-names[a.id]!.commanders.length ||
        names[b.id]!.heat-names[a.id]!.heat || a.id.localeCompare(b.id));
    const planning=candidates.length?createFactionPlanningWorld(w,'obsidian'):null;
    if(planning) for(const target of candidates) {
      const f=names[target.id]!,blade=blades[f.rival]!;
      const cost=(u:UnitState)=>gap(u,target)-(u.kind===blade.kind?3:0);
      const hunter=Object.values(planning.units).filter(u=>u.faction==='obsidian'&&u.kind!=='king'&&u.kind!=='queen'&&
        u.id!==captain(w).id&&!u.id.startsWith('isolde-rebel-'))
        .sort((a,b)=>cost(a)-cost(b)||a.id.localeCompare(b.id))
        .find(u=>canUnitAttackTarget(planning,u.id,target.id)||huntMove(planning,u,target));
      if(hunter) {
        touch(target.id).lastWrit=chapter;
        writ={target:target.id,hunter:hunter.id,issued:round,until:round+3};
        break;
      }
    }
  }
  if(!old&&!Object.keys(names).length) return w;
  const grudge:Ledger={names,writ,recent,lastRound:round};
  return {...field,ai:{...field.ai,obsidian:{...field.ai.obsidian,grudge}}};
}
