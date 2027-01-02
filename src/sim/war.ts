import {deriveFactionSupply,supplyStatusForUnit} from './supply';
import {rules,pressureReport} from './difficulty';
import {fortificationsFor,damageFortification,repairFortification} from './fortifications';
import {placeUnit} from './world';
import {blockedGround,terrainAt} from './terrain';
import {tileId} from './board-topology';
import {burning} from './wildfire';
import type {WorldState} from './types';

export const captains=[
  {name:'Marshal Rhea',id:'obsidian-knight-a',power:'Red cavalry',threat:'A mounted patrol joins the enemy.',line:'The last post rode out at dawn. I sent back the horse.'},
  {name:'Torvald Ironhand',id:'obsidian-rook-a',power:'Forge bell',threat:'Every surviving enemy fort repairs 1 point. Torvald recovers 12 HP.',line:'My sons made the chain. I shall be the lock.'},
  {name:'The Shadow King',id:'obsidian-king',power:'The hollow host',threat:'A bishop rises at the gate. After the first breach a knight joins it.',line:'I gave your brother a key. Ask him why he never left.'},
  {name:'Admiral Zaira',id:'obsidian-queen',power:'Black tide',threat:'Seize up to 3 Crown from your treasury.',line:'I know what your prince hid below the waterline.'},
  {name:'The Stag Lord',id:'obsidian-bishop-warden',power:'Thorn volley',threat:'Exposed troops lose 8 HP. Stand in forest to shelter. Cannot kill.',line:'My archers know the sound of every boot on this road.'},
] as const;
export interface War {
  gates:string[];required:number;next:number;used?:number;ward?:boolean;furious?:boolean;
  evacuated?:number; evacuationRound?:number; streak?:number; lastHeld?:number;
  volleys:number;fallen?:boolean;report?:string;
}
export const captain=(w:WorldState)=>captains[w.council!.chapter]!;
export function arm(w:WorldState,invasion:boolean):WorldState {
  const c=w.council;
  if(!c||c.war) return w;
  const gates=Object.values(fortificationsFor(w)).filter(f=>f.faction==='obsidian').map(f=>f.id);
  const war={gates,required:c.chapter===2?2:invasion?1:0,next:rules(w).first,volleys:0};
  const field=c.chapter===4?placeUnit(w,{id:captain(w).id,faction:'obsidian',kind:'bishop',position:{x:25,y:18}}):w;
  return {...field,council:{...c,war}};
}
export function breaches(w:WorldState) {
  const forts=fortificationsFor(w);
  return w.council?.war?.gates.filter(id=>!forts[id]).length??0;
}
export function openGates(w:WorldState) {return breaches(w)>=(w.council?.war?.required??0);}
// Extra hands can staff the trebuchets without abandoning the field.
export function volleyDamage(w:WorldState){
  const troops=Object.values(w.units).filter(u=>u.faction==='victoria' && u.kind!=='king' && u.kind!=='queen' && w.combat[u.id]?.health);
  const crew=rules(w).siegeCrew;
  if(troops.length<crew)return 2;
  const supply=deriveFactionSupply(w,'victoria');
  return troops.filter(u=>supplyStatusForUnit(w,u.id,supply)==='supplied').length>=crew?3:2;
}
export function warReport(w:WorldState) {
  const s=w.council?.war;
  if(!s) return [];
  const b=captain(w),hp=w.combat[b.id]?.health??0;
  return [rules(w).name+' · '+b.name+(hp?' · '+hp+' HP · '+(s.furious?'Enraged · +5 damage':'Guarded · −3 incoming damage'):' · Defeated'),
    pressureReport(w),
    volleyDamage(w)===3?'Full crew · Trebuchets deal 3 damage.':'Supply '+rules(w).siegeCrew+' non-royal troops to raise bombardment damage from 2 to 3.',
    ...(w.council?.chapter===2?['Citadel · '+breaches(w)+'/4 breaches for a siege victory with three clear beacons including a Crown.']:[]),
    ...(w.council?.chapter===4 && w.difficulty!=='story'?['Abbey evacuation · '+(s.evacuated??0)+'/5 dusks · Open three minor beacons, then keep two clear. Progress is retained.']:[]),
    s.required?'Siege · '+breaches(w)+' breached · '+s.required+' required alongside your beacon objective. Killing the King bypasses the walls.':'Optional siege · Breach a fort to strip the commander’s armour.',
    ...(hp?[b.power+' · Round '+s.next+(s.ward?' · Countered':' · '+b.threat),
      'At half health or the first breach, armour breaks and the commander strikes harder.']:[]),
    ...(s.report?[s.report]:[])];
}
export function warModifier(w:WorldState,a:string,b:string) {
  const s=w.council?.war;
  if(!s) return 0;
  const id=captain(w).id;
  return s.furious?(a===id?5:0):(b===id?-3:0);
}
export type Order='counter'|'bombard';
export function siegeOrder(w:WorldState,order:Order,gate?:string):WorldState|null {
  const c=w.council,s=c?.war,r=w.turn.round;
  if(!c||!s||s.used===r||w.match.status!=='active'||w.turn.phase!=='victoria_command') return null;
  const price=order==='counter'?2:3;
  const cash=w.economy.crownPower;
  if(cash.victoria<price) return null;
  let field=w;
  const next={...s,used:r};
  if(order==='counter') {
    if(s.ward||!w.units[captain(w).id]) return null;
    next.ward=true;next.report='Scouts intercepted the next '+captain(w).power+' order.';
  } else {
    const fort=gate&&fortificationsFor(w)[gate];
    if(!gate||!fort||!s.gates.includes(gate)||fort.faction!=='obsidian') return null;
    const damage=volleyDamage(w);
    field=damageFortification(w,gate,damage);
    const broken=!fortificationsFor(field)[gate];
    next.report=fort.kind+' · '+(broken?'Breached at row '+(fort.cell.y+1):damage+' damage at row '+(fort.cell.y+1));
    if(broken) next.furious=true;
  }
  return {...field,economy:{crownPower:{...cash,victoria:cash.victoria-price}},council:{...c,war:next,
    history:[{chapter:c.chapter,round:r,title:'Siege camp',ruling:order==='counter'?'Intercept':'Trebuchets',outcome:next.report},...c.history]}};
}
function reinforce(w:WorldState,kind:'knight'|'bishop',round:number) {
  const pos=[13,17,14,18,15,16,12,19].map(y=>({x:23,y}));
  const cell=pos.find(p=>!w.occupancy[tileId(p)]&&!blockedGround(w,p)&&!burning(w,p)&&
    !Object.values(w.brotherhood?.down??{}).some(d=>tileId(d.camp?.cell??d.unit.position)===tileId(p))&&
    !Object.values(w.units).some(u=>u.faction==='victoria'&&Math.max(Math.abs(u.position.x-p.x),Math.abs(u.position.y-p.y))<=1));
  if(!cell||Object.keys(w.units).filter(id=>id.startsWith('obsidian-host-')).length>=4) return w;
  return placeUnit(w,{id:'obsidian-host-'+round+'-'+kind,kind,faction:'obsidian',position:cell});
}
export function warDusk(w:WorldState,round:number):WorldState {
  let field=commanderDusk(w,round);
  const court=field.council,war=court?.war;
  if(court?.chapter===4 && war && field.difficulty!=='story' && round>(war.evacuationRound??0)){
    const held=Object.values(field.territory.nodes).filter(n=>n.kind==='minor'&&n.owner==='victoria'&&!n.contested).length;
    const need=war.evacuated?2:3;
    const evacuated=Math.min(5,(war.evacuated??0)+1);
    if(held>=need) field={...field,council:{...court,war:{...war,evacuated,evacuationRound:round}}};
  }
  const c=field.council,s=c?.war;
  const {threshold}=rules(field);
  if(!c||!s||!threshold||field.match.status!=='active'||round<=(s.lastHeld??0)) return field;
  const held=Object.values(field.territory.nodes).filter(n=>n.owner==='obsidian'&&!n.contested).length;
  if(held<threshold&&!s.streak) return field;
  const streak=held<threshold?0:s.lastHeld===round-1?(s.streak??0)+1:1;
  const match=streak<3?field.match:{...field.match,status:'obsidian_won' as const,victor:'obsidian' as const,endedTick:field.tick};
  return {...field,match,council:{...c,war:{...s,streak,lastHeld:round}}};
}

function commanderDusk(w:WorldState,round:number):WorldState {
  const c=w.council,s=c?.war;
  if(!c||!s||s.fallen||w.match.status!=='active') return w;
  const b=captain(w),hp=w.combat[b.id]?.health??0;
  const next={...s};
  let field=w;
  if(!hp) {
    next.fallen=true;next.report=b.name+' falls. +4 Crown.';
    const cash=w.economy.crownPower;
    field={...w,economy:{crownPower:{...cash,victoria:cash.victoria+4}}};
  } else {
    if(!s.furious&&(breaches(w)>0||hp<=[45,65,150,90,35][c.chapter]!)) {
      next.furious=true;next.report=b.name+' enraged · Armour broken.';
    }
    if(round>=s.next) {
      next.next=round+rules(w).delay+(next.furious?3:4);
      next.volleys++;
      next.ward=false;
      let result='Intercepted';
      if(!s.ward) {
        if(c.chapter===0||c.chapter===2) {
          field=reinforce(w,c.chapter===0?'knight':'bishop',round);
          if(c.chapter===2&&breaches(w)>0) field=reinforce(field,'knight',round);
          result=field===w?'Reinforcements blocked':'Reinforcements at the gate';
        } else if(c.chapter===1) {
          for(const id of s.gates) field=repairFortification(field,id).state;
          field={...field,combat:{...field.combat,[b.id]:{...field.combat[b.id]!,health:Math.min(130,hp+12)}}};
          result='Garrison repaired';
        } else if(c.chapter===3) {
          const p=w.economy.crownPower,n=Math.min(3,p.victoria);
          field={...w,economy:{crownPower:{victoria:p.victoria-n,obsidian:p.obsidian+n}}};
          result=n+' Crown seized';
        } else {
          const combat={...w.combat};
          let hurt=0;
          for(const u of Object.values(w.units)) {
            if(u.faction!=='victoria'||terrainAt(w,u.position)==='forest') continue;
            const old=combat[u.id]!;
            combat[u.id]={...old,health:Math.max(1,old.health-8)};hurt++;
          }
          field={...w,combat};result=hurt+' caught in the open';
        }
      }
      next.report=b.power+' · '+result;
    } else if(!next.furious||s.furious) return w;
  }
  return {...field,council:{...c,war:next}};
}
