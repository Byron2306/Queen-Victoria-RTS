import {expect,it} from 'vitest';
import {beginChapter,wonChapter,type Campaign} from '../../src/client/session/campaign';
import {arm,breaches,captain,siegeOrder,warDusk,warReport} from '../../src/sim/war';
import {companyDamage} from '../../src/sim/brotherhood';
import {damageFortification,fortificationsFor} from '../../src/sim/fortifications';
import {claimants,crown} from '../../src/client/session/coronation';
import type {WorldState} from '../../src/sim/types';

const start=(chapter:number)=>arm(beginChapter(chapter).world,true);
const next=(w:WorldState)=>({...w,turn:{...w.turn,round:w.turn.round+1}});
function held(w:WorldState){
  const after=structuredClone(w);
  for(const node of Object.values(after.territory.nodes)) Object.assign(node,{owner:'victoria',contested:false});
  return after;
}
it.each([0,1,2,3,4])('telegraphs and counters one move for captain %i',id=>{
  const w=start(id);
  expect(w.units[captain(w).id]).toBeDefined();
  expect(warReport(w).join(' ')).toContain('Round 3');
  const s=siegeOrder(w,'counter')!;
  expect(siegeOrder(next(s),'counter')).toBeNull();
  expect(warDusk(s,2)).toBe(s);
  const t=warDusk(s,3);
  expect(t.council?.war?.report).toContain('Intercepted');
  expect(t.council?.war?.next).toBe(7);
  expect(warDusk(t,3)).toBe(t);
  expect(t.economy.crownPower.victoria).toBe(8);
  expect(w.economy.crownPower.victoria).toBe(10);
});
it('executes all five commander powers',()=>{
  expect(warDusk(start(0),3).units['obsidian-host-3-knight']).toBeDefined();
  const forge=start(1),id=forge.council!.war!.gates[0]!;
  const hit=siegeOrder(forge,'bombard',id)!;
  expect(fortificationsFor(warDusk(hit,3))[id]!.durability).toBe(2);
  const throne=start(2);
  const wave=warDusk(damageFortification(throne,throne.council!.war!.gates[0]!,3),3);
  expect(wave.units['obsidian-host-3-bishop']).toBeDefined();
  expect(wave.units['obsidian-host-3-knight']).toBeDefined();
  expect(warDusk(start(3),3).economy.crownPower).toEqual({victoria:7,obsidian:13});
  const green=start(4),arrow=warDusk(green,3);
  expect(arrow.combat['victoria-king']!.health).toBe(292);
  expect(arrow.combat['victoria-queen']!.health).toBe(green.combat['victoria-queen']!.health-8);
});
it('requires two breaches or regicide for the final siege and prevents duplicate fire',()=>{
  let w=held(start(2));
  const [a,b]=w.council!.war!.gates;
  expect(wonChapter(2,w)).toBe(false);
  expect(wonChapter(2,{...w,match:{...w.match,status:'victoria_won',victor:'victoria'}})).toBe(true);
  expect(siegeOrder(w,'bombard','victoria-battery-12')).toBeNull();
  w=siegeOrder(w,'bombard',a)!;
  expect(siegeOrder(w,'bombard',a)).toBeNull();
  w=siegeOrder(next(w),'bombard',a)!;
  expect(breaches(w)).toBe(1);
  expect(wonChapter(2,w)).toBe(false);
  expect(siegeOrder(next(w),'bombard',a)).toBeNull();
  w=damageFortification(w,b!,3);
  expect(wonChapter(2,w)).toBe(true);
  expect(wonChapter(2,{...w,match:{...w.match,status:'draw',victor:null}})).toBe(false);
});
it('escalates at half health and stops after defeat',()=>{
  const w=start(0),id=captain(w).id,pawn='victoria-pawn-a';
  expect(companyDamage(w,pawn,id,10)).toBe(7);
  const hurt=warDusk({...w,combat:{...w.combat,[id]:{...w.combat[id]!,health:45}}},1);
  expect(companyDamage(hurt,id,pawn,10)).toBe(15);
  expect(companyDamage(hurt,pawn,id,10)).toBe(10);
  const combat={...hurt.combat};delete combat[id];
  const dead=warDusk({...hurt,combat},3);
  expect(dead.economy.crownPower.victoria).toBe(14);
  expect(warDusk(dead,7)).toBe(dead);
});
it('keeps peaceful and pre-siege objectives intact',()=>{
  expect(wonChapter(1,held(arm(beginChapter(1).world,false)))).toBe(true);
  expect(wonChapter(1,held(start(1)))).toBe(false);
  expect(wonChapter(2,held(beginChapter(2).world))).toBe(true);
});
function victory():Campaign {
  const run=beginChapter(2);
  return {...run,world:held(run.world)};
}
it('locks the chosen sovereign across reloads and rejects premature claims',()=>{
  expect(crown(beginChapter(2),'queen')).toBeNull();
  const w= victory();
  expect(crown(w,'union')).toBeNull();
  expect(crown(w,'brother')).toBeNull();
  const result=crown(w,'queen')!;
  expect(crown(JSON.parse(JSON.stringify(result)),'queen')).toBeNull();
  expect(w.crown).toBeUndefined();
});
it('unlocks alternate rulers from marriage, succession and proof',()=>{
  const run=victory(),c=run.world.council!,d=c.dynasty!;
  d.heir='Consort';d.spouse='Sun Coast';
  expect(crown(run,'union')?.crown?.ruler).toContain('Amara');
  d.heir='Estates';
  expect(crown(run,'estates')).toBeTruthy();
  d.heir='Isolde';
  expect(crown(run,'isolde')).toBeTruthy();
  c.history=[0,1,3].map(chapter=>({chapter,round:0,ruling:'Light a vigil',title:'site',outcome:''}));
  expect(claimants(run).proof).toBe(3);
  expect(crown(run,'brother')).toBeTruthy();
});

import {companyRoll,dedicate,lastLetter,remembrance} from '../../src/client/session/homecoming';
import {decodeCampaign} from '../../src/client/session/campaign';
it('engraves one dedication, preserves it in the save and reopens older coronations',()=>{
  const run=crown(victory(),'queen')!;
  const rook=run.company['victoria-rook-a']!;
  rook.battles=['The Western March'];
  expect(decodeCampaign(JSON.stringify(run))?.crown?.tribute).toBeUndefined();
  expect(dedicate(run,'nobody')).toBeNull();
  const saved=decodeCampaign(JSON.stringify(dedicate(run,rook.id)))!;
  expect(saved.crown?.tribute).toBe(rook.id);
  expect(lastLetter(saved).close).toContain('Oswin Pike');
  expect(dedicate(saved,'company')).toBeNull();
  expect(run.crown?.tribute).toBeUndefined();
});
it('keeps the dead, missing and living distinct and remembers a companion by name',()=>{
  const run=crown(victory(),'queen')!;
  const rook=run.company['victoria-rook-a']!,kit=run.company['victoria-pawn-a']!,nell=run.company['victoria-pawn-b']!;
  kit.lost='The Western March';nell.deserted='The Iron Crossing';
  kit.friend=rook.id;rook.friend=kit.id;rook.bond=kit.bond=6;
  expect(companyRoll(run).fallen).toEqual([kit]);
  expect(companyRoll(run).departed).toEqual([nell]);
  expect(remembrance(run,rook).story).toContain('Kit Finch');
  expect(remembrance(run,kit).story).toContain('Oswin Pike');
  expect(dedicate(run,nell.id)).toBeNull();
  expect(lastLetter(dedicate(run,kit.id)!).close).toContain('Kit Finch');
});
it('writes a different last letter for all five reigns',()=>{
  const run=victory(),d=run.world.council!.dynasty!;
  d.spouse='Sun Coast';
  const endings=['queen','union','estates','brother','isolde'].map((id,i)=>{
    d.heir=(['Brother','Consort','Estates','Brother','Isolde'] as const)[i]!;
    return lastLetter(dedicate(crown(run,id)!,'company')!).close;
  });
  expect(new Set(endings).size).toBe(5);
});
