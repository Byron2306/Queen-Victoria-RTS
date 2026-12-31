import {topologyForWorld} from './territory';
import type {Council,House} from './council';
import type {WorldState} from './types';
import {placeUnit} from './world';
import {isFortificationBlockingCell} from './fortifications';
import {blockedGround} from './terrain';
import {burning} from './wildfire';
import {waterAt} from './rivers';
import {tileId} from './board-topology';

export const realms=['Fjords','Sun Coast','Green March'] as const;
export type Realm=typeof realms[number];
export const envoys:Record<Realm,{name:string;patron:House;offer:string;vow:string;price:number;line:string}>={
  Fjords:{name:'Prince Leofric',patron:'Ashford',offer:'Iron Compact · +2 direct damage',vow:'Hearthguard · −1 incoming damage',price:3,
    line:'My father sent iron. I brought the smiths. Let them see what your soldiers carry.'},
  'Sun Coast':{name:'Princess Amara',patron:'Vale',offer:'Harbour Charter · +2 Crown per round',vow:'Royal fleet · +1 Crown per round',price:4,
    line:'I have watched three kings starve behind fine walls. Give my ships a harbour.'},
  'Green March':{name:'Prince Lucien',patron:'Mere',offer:'Sanctuary · +6 morale per round',vow:'Green standard · +3 morale per round',price:2,
    line:'Our healers cross the frontier at dawn. Swear they may tend both armies.'},
};
export type Claim='Brother'|'Consort'|'Isolde'|'Estates';
export interface Dynasty {
  wars?:Realm[];
  relations:Record<Realm,number>; treaty?:Realm; spouse?:Realm; heir?:Claim;
  used?:number; due:number; support:number; rival:number; settled?:string;
  rebels?:string[]; embassy?:Realm; estatesPaid?:boolean;
}
export function declarations(d:Dynasty) {
  return realms.filter(r=>d.wars?.includes(r)||(r!==d.spouse&&r!==d.treaty&&d.relations[r]<20));
}
export type Edict={edict:'treaty'|'marry'|'gift'|'renounce';realm:Realm}|
  {edict:'nominate';claim:Claim}|{edict:'settle'|'buy'|'suppress'|'amnesty'};
export function succession(chapter:number,prior?:Dynasty,round=1):Dynasty {
  const state:Dynasty={relations:prior?.relations??{Fjords:50,'Sun Coast':50,'Green March':50},
    support:prior?.support??55,rival:35+chapter*8,due:round+5};
  if(prior?.wars) state.wars=prior.wars;
  if(prior?.spouse) state.spouse=prior.spouse;
  if(prior?.heir) state.heir=prior.heir;
  return state;
}
const clamp=(v:number)=>Math.max(0,Math.min(100,v));
export function claims(c:Council) {
  const d=c.dynasty!;
  const houses=Object.values(c.loyalty);
  const friends=houses.filter(v=>v>=70).length;
  const enemies=houses.filter(v=>v<=25).length;
  const endorsement=d.heir==='Consort'&&d.spouse?Math.floor(d.relations[d.spouse]/5):
    d.heir==='Brother'?15:d.heir==='Estates'?10:d.heir==='Isolde'?30:0;
  return {royal:clamp(d.support+friends*5+endorsement+(d.treaty&&envoys[d.treaty].patron===c.favour?5:0)),rival:clamp(d.rival+enemies*10+(c.plot?8:0)+(c.network?.silenced?8:0))};
}
export function claimant(d:Dynasty,h:Claim) {
  return h==='Brother'?'Victoria’s brother':h==='Consort'&&d.spouse?envoys[d.spouse].name:
    h==='Isolde'?'Duchess Isolde':'Council of Estates';
}
export function proposals(w:WorldState) {
  const c=w.council,d=c?.dynasty;
  const choices:{action:Edict;label:string;price:number;effect:string}[]=[];
  if(!c||!d) return choices;
  const add=(action:Edict,label:string,price:number,effect:string)=>choices.push({action,label,price,effect});
  for(const realm of realms) {
    if(d.wars?.includes(realm)) continue;
    const e=envoys[realm];
    if(!d.treaty && d.relations[realm]>=35) add({edict:'treaty',realm},'Sign treaty',e.price,e.offer+' this battle. +15 relations, +5 support.');
    if(d.treaty===realm) add({edict:'renounce',realm},'Break treaty',0,'Lose treaty, 30 relations and 15 support. Isolde gains 15.');
    if(d.relations[realm]<100) add({edict:'gift',realm},'Exchange gifts',2,'+20 relations and +5 support.');
    if(!d.spouse && d.treaty===realm && d.relations[realm]>=65) add({edict:'marry',realm},'Exchange vows',3,
      e.vow+' for the campaign. +15 relations, +10 support. Other courts lose 15 relations. Isolde gains 20.');
  }
  if(d.rebels?.length) {
    add({edict:'amnesty'},'Offer amnesty',5,'Rebels stand down. Isolde becomes heir and receives 2 Crown each round for the Shadow while heir.');
  } else if(!d.settled) {
    for(const claim of ['Brother','Consort','Estates','Isolde'] as const) {
      if((claim==='Consort'&&!d.spouse)||claim===d.heir) continue;
      const bonus=claim==='Consort'?Math.floor(d.relations[d.spouse!]/5):claim==='Brother'?15:claim==='Estates'?10:30;
      add({edict:'nominate',claim},claimant(d,claim),0,'+'+bonus+' support while named. '+({
        Brother:'Your army gains +2 morale per round.',Consort:'Spouse’s realm gains 10 relations.',
        Estates:d.estatesPaid?'The estates already paid their levy.':'Gain 3 Crown. Isolde gains 10.',Isolde:'Peace guaranteed. Shadow gains 2 Crown per round.'
      })[claim]);
    }
    add({edict:'buy'},'Win the barons',3,'Gain 20 support.');
    add({edict:'suppress'},'Seize rebel estates',0,'Gain 4 Crown. Lose 10 support. Isolde gains 20.');
    if(d.heir) add({edict:'settle'},'Call the vote',0,'Resolve immediately. A tied or lost vote starts a rebellion.');
  }
  return choices;
}
function record(w:WorldState,d:Dynasty,round:number,ruling:string,outcome:string):WorldState {
  const c=w.council!;
  return {...w,council:{...c,dynasty:d,history:[{chapter:c.chapter,round,title:'A Crown Divided',ruling,outcome},...c.history]}};
}
function standDown(w:WorldState,ids:string[]) {
  const units={...w.units},combat={...w.combat},occupancy={...w.occupancy},military={...w.military};
  const exposureRoundsByUnit={...w.supply.exposureRoundsByUnit};
  for(const id of ids) {
    const u=units[id];
    if(!u) continue;
    delete occupancy[tileId(u.position)];
    delete units[id];delete combat[id];delete military[id];delete exposureRoundsByUnit[id];
  }
  for(const [id,s] of Object.entries(combat)) if(s.targetId && ids.includes(s.targetId)) combat[id]={...s,targetId:null};
  return {...w,units,combat,military,occupancy,supply:{...w.supply,exposureRoundsByUnit}};
}
export function decree(w:WorldState,action:Edict):WorldState|null {
  const c=w.council,d=c?.dynasty,round=w.turn.round;
  if(!c||!d||d.used===round||w.match.status!=='active'||w.turn.phase!=='victoria_command') return null;
  const offer=proposals(w).find(({action:a})=>a.edict===action.edict&&
    (!('realm' in a)||('realm' in action&&action.realm===a.realm))&&
    (!('claim' in a)||('claim' in action&&action.claim===a.claim)));
  if(!offer||offer.price>w.economy.crownPower.victoria) return null;
  const next={...d,used:round,relations:{...d.relations}};
  let power=w.economy.crownPower.victoria-offer.price;
  let field=w;
  if('realm' in action) {
    const r=action.realm;
    next.embassy=r;
    if(action.edict==='marry') {
      next.spouse=r;next.support+=10;next.rival+=20;
      for(const h of realms) next.relations[h]=clamp(next.relations[h]+(r===h?15:-15));
    } else if(action.edict==='renounce') {
      delete next.treaty;next.support-=15;next.rival+=15;next.relations[r]=clamp(next.relations[r]-30);
    } else {
      if(action.edict==='treaty') next.treaty=r;
      next.relations[r]=clamp(next.relations[r]+(action.edict==='gift'?20:15));
      next.support+=5;
    }
  } else if(action.edict==='nominate') {
    next.heir=action.claim;
    if(action.claim==='Estates'&&!d.estatesPaid){next.estatesPaid=true;power+=3;next.rival+=10;}
    if(action.claim==='Consort'&&next.spouse) next.relations[next.spouse]=clamp(next.relations[next.spouse]+10);
  } else if(action.edict==='buy') next.support+=20;
  else if(action.edict==='suppress'){power+=4;next.support-=10;next.rival+=20;}
  else if(action.edict==='amnesty') {
    field=standDown(w,d.rebels!);
    next.heir='Isolde';next.settled='Amnesty · Isolde recognised';delete next.rebels;
  }
  next.support=clamp(next.support);next.rival=clamp(next.rival);
  const declared=declarations(next);
  const news=declared.filter(r=>!d.wars?.includes(r));
  if(news.length) next.wars=declared;
  const result=record({...field,economy:{crownPower:{...w.economy.crownPower,victoria:power}}},next,round,
    offer.label+('realm' in action?' · '+action.realm:''),offer.effect+(news.length?' War declared by '+news.join(', ')+'.':''));
  return action.edict==='settle'?resolveSuccession(result,round,false,true):result;
}
export function resolveSuccession(w:WorldState,round:number,victory=false,vote=false):WorldState {
  const c=w.council,d=c?.dynasty;
  if(!c||!d||d.settled||w.match.status!=='active') return w;
  if(d.rebels) {
    const remaining=d.rebels.filter(id=>w.units[id]);
    if(remaining.length&&!victory) return remaining.length===d.rebels.length?w:{...w,council:{...c,dynasty:{...d,rebels:remaining}}};
    const next={...d,settled:'Rebellion defeated',support:clamp(d.support+15)};
    delete next.rebels;
    return record(w,next,round,next.settled,'The royal standard flies again. +15 support.');
  }
  if(victory||(!vote&&round<d.due)) return w;
  const {royal,rival}=claims(c);
  if(d.heir && (d.heir==='Isolde'||royal>rival)) {
    const settled=claimant(d,d.heir)+' confirmed';
    return record(w,{...d,settled},round,settled,'The succession is secured.');
  }
  const rebels:string[]=[];
  let field=w;
  for(const x of [9,8,7,6,11,12]) for(const y of [13,18,14,17,12,19,15,16]) {
    const cell={x,y};
    if(rebels.length>=2||!topologyForWorld(w).isPlayableCell(x,y)||field.occupancy[tileId(cell)]||waterAt(w,cell)||blockedGround(w,cell)||burning(w,cell)||
      isFortificationBlockingCell(w,cell)||Object.values(w.brotherhood?.down??{}).some(d=>tileId(d.camp?.cell??d.unit.position)===tileId(cell))||
      Object.values(w.units).some(u=>u.faction==='victoria'&&Math.max(Math.abs(x-u.position.x),Math.abs(y-u.position.y))<=1)) continue;
    const id='isolde-rebel-'+c.chapter+'-'+rebels.length;
    field=placeUnit(field,{id,kind:rebels.length?'pawn':'knight',faction:'obsidian',position:cell});
    rebels.push(id);
  }
  const settled='The rebels funded the Shadow army';
  if(!rebels.length) return record({...w,economy:{crownPower:{...w.economy.crownPower,obsidian:w.economy.crownPower.obsidian+6}}},
    {...d,settled},round,settled,'No safe landing. Shadow gains 6 Crown.');
  return record(field,{...d,rebels},round,'Isolde rises',rebels.length+' rebel units joined the Shadow. Defeat them or offer amnesty.');
}
