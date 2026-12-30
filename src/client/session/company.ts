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

// Record once at commit, never on a presentation frame. New entries are
// immutable relative to the chapter checkpoint so retry restores the roll.
export function chronicle(prior:Company,before:WorldState,after:WorldState,place:string,casualties=new Map<string,WorldState>()):Company {
  const roll=muster(before,prior);
  const round=before.turn.round;
  const fallen=Object.values(before.units).filter(u=>member(u) && !after.units[u.id]);
  // A decorated casualty leaves a token with the nearest survivor.
  for (const lost of fallen) {
    const final=casualties.get(lost.id)??before;
    if (militaryRecordFor(final,lost.id).kills<5) continue;
    const cell=final.units[lost.id]?.position??lost.position;
    const distance=(u:UnitState)=>Math.abs(u.position.x-cell.x)+Math.abs(u.position.y-cell.y);
    const heir=Object.values(after.units).filter(u=>member(u) && roll[u.id])
      .sort((a,b)=>distance(a)-distance(b)||a.id.localeCompare(b.id))[0];
    if (!heir) continue;
    const old=roll[heir.id]!;
    const token=identity(lost.id).name+'’s '+({rook:'mason’s square',knight:'spurs',bishop:'bell'}[lost.kind as string]??'shield clasp');
    roll[heir.id]={...old,keepsake:token,memories:[...old.memories,place+' · Entrusted with '+token+'.']};
  }
  for (const u of Object.values(before.units)) {
    if (!member(u)) continue;
    const old=roll[u.id]!;
    const living=after.units[u.id];
    const service=militaryRecordFor(living?after:casualties.get(u.id)??before,u.id);
    const entry:RecordEntry={...old,...service,kind:living?.kind??u.kind,
      battles:[...new Set([...old.battles,place])],memories:[...old.memories]};
    const note=(message:string)=>entry.memories.push(place+' · Round '+round+' · '+message);
    if (entry.kind!==old.kind) note('Promoted from '+old.kind+' to '+entry.kind+'.');
    if (service.kills>old.kills) note('Kills · '+service.kills+' · '+service.rank);
    if (!living) {
      entry.lost=place+' · Round '+round;
      note('Fell in service to the Crown.');
    } else {
      const hp=after.combat[u.id]?.health;
      if (hp && hp<=10 && (before.combat[u.id]?.health??0)>10) note('Held on with '+hp+' HP.');
      for (const lost of fallen) {
        entry.mourns=lost.id;
        note('Lost '+identity(lost.id).name+' from our company.');
      }
    }
    entry.memories=entry.memories.slice(-12);
    roll[u.id]=entry;
  }
  return roll;
}
