import type { Cue } from './order-playback';
import { service } from '../../sim/brotherhood';
import { captains } from '../../sim/war';
import { member } from '../session/company';
import type { UnitState } from '../../sim/types';

export const clamp=(v:number)=>Math.max(0,Math.min(1,v));
export const ease=(v:number)=>clamp(v)**2*(3-2*clamp(v));

// Only use IDs admitted by the playback visibility filter. In particular,
// a hidden archer must never be identified by a camera cut or slowed clock.
export function encounter(c:Cue) {
  if(!c.actor || !c.target || c.damage===undefined)return;
  const a=c.before.units[c.actor], b=c.before.units[c.target];
  if(!a||!b)return;
  const boss=c.before.council?.war ? captains[c.before.council.chapter] : undefined;
  const named=(u:UnitState)=>u.id===boss?.id || u.kind==='king'||u.id==='victoria-queen';
  const name=(u:UnitState)=>u.id===boss?.id?boss.name:member(u)?.name??
    (u.id==='victoria-queen'?'Victoria':u.kind==='king'?'The Shadow King':'Shadow '+u.kind);
  const stand=!!service(c.after,b.id).held && !service(c.before,b.id).held;
  const fallen=!c.after.units[b.id];
  const charge=a.kind==='knight';
  const duel=named(a)||named(b);
  if(!stand&&!fallen&&!charge&&!duel)return;
  const down=c.after.brotherhood?.down[b.id];
  const ending=stand?'LAST STAND':down?.camp?'CAPTURED':down?'FALLEN IN BATTLE':fallen?'FINISHING BLOW':'';
  const opening=duel?'COMMANDER DUEL':charge?'CAVALRY CHARGE':'CLASH OF ARMS';
  return {a,b,left:name(a),right:name(b),stand,fallen,charge,duel,opening,ending};
}

export type Encounter=NonNullable<ReturnType<typeof encounter>>;

// A single playback clock drives poses, impacts, particles and the sound queue.
export function tempo(shot:Encounter,age:number){
  if(age < -90 || age >= 145)return 1;
  return (shot.stand || shot.fallen) ? .43 : shot.duel ? .62 : .78;
}

export function tracking(shot:Encounter,age:number){
  const rush=ease((age+800)/800);
  const release=ease((age-120)/500);
  const punch=ease((age+100)/150)*(1-release);
  const zoom=1+.12*rush*(1-release)+punch*(shot.fallen || shot.stand ? .16 : .07);
  const focus=shot.charge?-.15*(1-rush):-.045*(1-rush);
  const pan=focus+.09*punch+(shot.stand ? .19*release : shot.fallen ? -.115*release : 0);
  const jolt=age<0?0:Math.sin(age*.075)*.018*(1-clamp(age/155));
  return {zoom,pan,jolt};
}
