import {blades} from '../../sim/grudge';
import {captains} from '../../sim/war';
import {heirloom,type Gear} from '../../sim/spirit';
import { gaoler, service, injuries, type Service, type Brotherhood } from '../../sim/brotherhood';
import type { WorldState,UnitState } from '../../sim/types';
import { militaryRecordFor } from '../../sim/rank';

const founders:Record<string,number> = {
  'victoria-rook-a':0, 'victoria-knight-a':1, 'victoria-pawn-a':2,
  'victoria-pawn-b':3, 'victoria-king':4,
};
const cast = [
  ['Oswin Pike','A mason who judges castles by how easily he could knock them down.'],
  ['Sir Rowan','Trusts his mare Bramble more than any officer. Saves her the last apple.'],
  ['Kit Finch','Practises looking brave in the back of a polished shield.'],
  ['Nell Reed','Sews up wounds and torn standards with the same steady hands.'],
  ['King Alaric','Marks each grave on his campaign map in his own hand.'],
  ['Sister Maud','Keeps a list of names inside the chapel bell.'],
  ['Gideon Ash','Carries a charcoal map of every road his men have taken.'],
  ['Tomas Vale','Was a baker yesterday. Still counts rations in loaves.'],
  ['Mara Wren','Taught half the company to mend their own boots.'],
] as const;

const houses=['Fen','Hart','Mere','Dale','Holt','Snow','Ward','Marsh'];
export function identity(id:string) {
  const ordinal=Math.max(0,Number(id.match(/-recruit-(\d+)$/)?.[1]??1)-1);
  const face=founders[id] ?? [5,6,7,8,0,1,2,3,4][ordinal%9]!;
  const [original,trait]=cast[face]!;
  const cycle=Math.floor(ordinal/9);
  const name=founders[id]!==undefined || ordinal<4 ? original :
    ['Edwin','Hugh','Robin','Agnes','Duncan','Edith','Elias','Jon','Rose'][face]+' '+houses[cycle%houses.length]+(cycle>=houses.length?' '+cycle:'');
  return {id,name,trait,face,voice:face,rate:founders[id]!==undefined || ordinal<4 ? 1 : .94+((ordinal*7)%13)/100};
}
export type Soldier=ReturnType<typeof identity>;
export function member(u:UnitState|undefined) {
  return u?.faction==='victoria' && u.id!=='victoria-queen' ? identity(u.id) : undefined;
}

export interface RecordEntry {
  id:string; kind:string; rank:string; kills:number;
  friend?:string; bond?:number; medals?:string[];
  gear?:Gear; deserted?:string; bequest?:string;
  keepsake?:string; battles:string[]; memories:string[]; lost?:string; mourns?:string;
}
export type Company=Record<string,RecordEntry>;

export function muster(world:WorldState, prior:Company={}):Company {
  const roll={...prior};
  for (const u of Object.values(world.units)) {
    if (!member(u) || roll[u.id]) continue;
    roll[u.id]={id:u.id,kind:u.kind,...militaryRecordFor(world,u.id),battles:[],memories:[]};
  }
  return roll;
}

// Mirror the roll's reciprocal bonds into simulation snapshots. Keep the
// presentation-only names and memories out of combat and AI state.
export function withCompany(w:WorldState,roll:Company):WorldState {
  const records:Brotherhood['records']={};
  for(const id of [...Object.keys(w.units),...Object.keys(w.brotherhood?.down??{})]) {
    const r=roll[id];
    if(!r) continue;
    const s:Service={...service(w,id)};
    if(r.gear) s.gear=r.gear;
    delete s.friend;
    delete s.bond;
    if(r.friend && r.bond) { s.friend=r.friend; s.bond=r.bond; }
    records[id]=s;
  }
  return {...w,brotherhood:{records,down:w.brotherhood?.down??{}}};
}

// Record once at commit, never on a presentation frame. New entries are
// immutable relative to the chapter checkpoint so retry restores the roll.
export function chronicle(prior:Company,before:WorldState,after:WorldState,place:string,casualties=new Map<string,WorldState>(),victory=false):Company {
  const roll=muster(before,prior);
  const round=before.turn.round;
  const previous=before.brotherhood?.down??{};
  const pending=after.brotherhood?.down??{};
  const present=[...Object.values(before.units),...Object.values(previous).map(d=>d.unit)];
  for(const d of Object.values(previous)) {
    const {id,kind}=d.unit;
    roll[id]??={id,kind,...d.military,battles:[],memories:[]};
  }
  const fallen=present.filter(u=>member(u) && !after.units[u.id] && !pending[u.id] && !after.brotherhood?.records[u.id]?.deserted);
  // A decorated casualty leaves a token with a friend, then the nearest survivor.
  for (const lost of fallen) {
    const final=casualties.get(lost.id)??before;
    if (!roll[lost.id]?.gear && (previous[lost.id]?.military??militaryRecordFor(final,lost.id)).kills<5) continue;
    const cell=final.units[lost.id]?.position??lost.position;
    const distance=(u:UnitState)=>Math.abs(u.position.x-cell.x)+Math.abs(u.position.y-cell.y);
    const friend=(roll[lost.id]?.bond??0)>=3?roll[lost.id]?.friend:undefined;
    const heir=Object.values(after.units).filter(u=>member(u) && u.kind!=='king' && roll[u.id] && !roll[u.id]?.gear)
      .sort((a,b)=>Number(b.id===friend)-Number(a.id===friend)||distance(a)-distance(b)||a.id.localeCompare(b.id))[0];
    if (!heir) continue;
    const old=roll[heir.id]!;
    const token=roll[lost.id]?.keepsake??identity(lost.id).name+'’s '+({rook:'mason’s square',knight:'spurs',bishop:'bell'}[lost.kind as string]??'shield clasp');
    roll[lost.id]={...roll[lost.id]!,bequest:token+' → '+identity(heir.id).name};
    roll[heir.id]={...old,gear:roll[lost.id]?.gear??heirloom(lost.kind),keepsake:token,memories:[...old.memories,place+' · Entrusted with '+token+'.']};
  }
  for (const u of present) {
    if (!member(u)) continue;
    const old=roll[u.id]!;
    const living=after.units[u.id];
    const service=living?militaryRecordFor(after,u.id):pending[u.id]?.military??previous[u.id]?.military??
      militaryRecordFor(casualties.get(u.id)??before,u.id);
    const entry:RecordEntry={...old,...service,kind:living?.kind??u.kind,
      battles:[...new Set([...old.battles,place])],memories:[...old.memories]};
    const note=(message:string)=>entry.memories.push(place+' · Round '+round+' · '+message);
    const book=after.ai.obsidian.grudge;
    const f=book?.names[u.id],priorFeud=before.ai.obsidian.grudge?.names[u.id];
    if(f && book) {
      if(f.commanders.length>(priorFeud?.commanders.length??0))
        note('I brought down '+captains[f.commanders.at(-1)!]!.name+'. The King knows my face.');
      if(priorFeud && f.fields>priorFeud.fields) note('Another border, the same wanted poster. They recognised me.');
      if(book.writ?.target===u.id && book.writ.issued===round)
        note(blades[f.rival]!.name+' took the warrant for my life.');
      if(book.recent?.target===u.id && book.recent.round===round) note({
        avenged:'We broke the hunter’s blade. I kept the warrant.',
        escaped:'Three nights in the reeds. On the fourth morning the dogs were gone.',
        struck:'The blade found me. I remember the sound it made.',
        lost:'My colours fell under a black warrant.',
      }[book.recent.result]);
    }
    if (entry.kind!==old.kind) note('Promoted from '+old.kind+' to '+entry.kind+'.');
    if (service.kills>old.kills) note('Kills · '+service.kills+' · '+service.rank);
    const then=before.brotherhood?.records[u.id], now=after.brotherhood?.records[u.id];
    if(now?.deserted) {
      entry.deserted=place+' · Round '+round;
      note('I left my colours by the road. I could not march another mile.');
      roll[u.id]=entry;
      continue;
    }
    if(now?.warned && !then?.warned) note('I packed my kit before first light. Give me a reason to stay.');
    if(then?.warned && living && !now?.warned) note('I unpacked my kit. I am staying.');
    if(now?.guilt && !then?.guilt) note('I promised to bring '+identity(now.guilt).name+' home. Why am I the one still here?');
    if(then?.guilt && now && !now.guilt) note('We spoke of '+identity(then.guilt).name+' until sunrise. I can carry the good memories now.');
    if(now?.held && !then?.held) {
      note('My shield split. The line held.');
      if(!entry.medals?.includes('Last Light')) entry.medals=[...(entry.medals??[]),'Last Light'];
    }
    const prison=pending[u.id]?.camp;
    if(prison && !previous[u.id]?.camp) note('Taken to '+prison.title+' by '+gaoler(prison.captor)+'. I counted the steps to the gate.');
    if(!prison && previous[u.id]?.camp && living) note(now?.release==='ransom'?'The Crown paid for my freedom. I still wake at the sound of keys.':'The gate came down. I ran until I saw our colours.');
    if(then?.trauma && now && !now.trauma) note('For the first time since the gaol, I slept through the night.');
    if(then?.vendetta && now && !now.vendetta) note(gaoler(then.vendetta)+' has fallen. The debt is settled.');
    if(now?.wound && now.wound!==then?.wound) note(injuries[now.wound]);
    if(now?.path && !then?.path) note('Took the oath of the '+now.path+'.');
    if(then?.wound && now && !now.wound) note('Back on my feet. '+(now.treatedBy===u.id?'Bound my own wounds.':'Treated by '+(now.treatedBy==='victoria-queen'?'Victoria':identity(now.treatedBy!).name)+'.'));
    if(now?.savedBy && !then?.savedBy && !now.release) {
      const who=now.savedBy==='victoria-queen'?'Victoria':identity(now.savedBy).name;
      note(who+' found me in the dark. I knew the voice before I saw the lantern.');
    }
    for(const [id,s] of Object.entries(after.brotherhood?.records??{})) {
      if(s.savedBy===u.id && !before.brotherhood?.records[id]?.savedBy) {
        note(s.release==='breakout'?'Broke the locks for '+identity(id).name+'. No one stays behind.':'Carried '+identity(id).name+' home. They held on to my sleeve the whole way.');
        if(s.release==='breakout' && !entry.medals?.includes('Breaker of Chains')) entry.medals=[...(entry.medals??[]),'Breaker of Chains'];
        if(!entry.medals?.includes('Lantern of Mercy')) entry.medals=[...(entry.medals??[]),'Lantern of Mercy'];
      }
    }
    if(pending[u.id]) {
      if((entry.bond??0)<3){delete entry.bond;delete entry.friend;}
      if(!previous[u.id]) note('Went down. The company left a lantern burning.');
      if(victory) note(prison?'Our banners flew over the gaol. I walked out with the others.':'Our stretcher party found me after the fighting stopped.');
    } else if (!living) {
      entry.lost=place+' · Round '+round;
      note('Fell in service to the Crown.');
    } else {
      const medals=[...(entry.medals??[])];
      const award=(title:string)=>{
        if (medals.includes(title)) return;
        medals.push(title);
        note('Victoria awarded the '+title+'.');
      };
      if (service.kills>=2) award('Copper Rose');
      if (service.kills>=5) award('Order of the Crimson Sword');
      if (service.kills>=9) award('Star of the March');
      if (service.kills>=14) award('Royal Guard Collar');
      if (victory) award('Ribbon of '+place);
      if (medals.length) entry.medals=medals;
      const hp=after.combat[u.id]?.health;
      if (hp && hp<=10 && (before.combat[u.id]?.health??0)>10) note('Held on with '+hp+' HP.');
      for (const lost of fallen) {
        if (!entry.mourns || entry.mourns!==old.friend) entry.mourns=lost.id;
        if ((old.bond??0)>=3 && old.friend===lost.id) note('I kept a place by the fire for '+identity(lost.id).name+'.');
        note('Lost '+identity(lost.id).name+' from our company.');
      }
    }
    entry.memories=entry.memories.slice(-12);
    roll[u.id]=entry;
  }
  // A pair grows together. Established friendships persist through separation
  // and bereavement. Unfinished introductions require consecutive rounds.
  const living=Object.values(after.units).filter(u=>member(u) && roll[u.id]).sort((a,b)=>a.id.localeCompare(b.id));
  const paired=new Set<string>();
  // A rescue can turn strangers into friends. Honour established oaths.
  for(const a of living) {
    const b=service(after,a.id).savedBy;
    if(!b || service(before,a.id).savedBy || !after.units[b] || !roll[b] || paired.has(a.id) || paired.has(b)) continue;
    const r=roll[a.id]!,s=roll[b]!;
    if(((r.bond??0)>=3 && r.friend!==b) || ((s.bond??0)>=3 && s.friend!==a.id)) continue;
    const bond=r.friend===b && (r.bond??0)>=3?6:3;
    r.friend=b; s.friend=a.id; r.bond=s.bond=bond;
    paired.add(a.id); paired.add(b);
  }
  const pairs=living.flatMap((a,i)=>living.slice(i+1).map(b=>({a,b,
    distance:Math.max(Math.abs(a.position.x-b.position.x),Math.abs(a.position.y-b.position.y)),
    strength:roll[a.id]?.friend===b.id?roll[a.id]?.bond??0:0})))
    .filter(p=>p.distance<=2).sort((a,b)=>b.strength-a.strength||a.distance-b.distance);
  for (const {a,b,strength} of pairs) {
    if ([a,b].some(u=>paired.has(u.id) || (!strength && (roll[u.id]?.bond??0)>=3))) continue;
    for (const [u,v] of [[a,b],[b,a]] as const) {
      paired.add(u.id);
      const r=roll[u.id]!;
      const bond=Math.min(strength+1,6);
      r.friend=v.id;
      r.bond=bond;
      if (strength<bond && (bond===3 || bond===6)) {
        r.memories.push(place+' · Round '+round+' · '+(bond===3?'Shared a watch with ':'Swore to bring home ')+identity(v.id).name+'.');
        r.memories=r.memories.slice(-12);
      }
    }
  }
  for (const u of living) {
    const r=roll[u.id]!;
    if (!paired.has(u.id) && (r.bond??0)<3) { delete r.friend; delete r.bond; }
  }
  return roll;
}
