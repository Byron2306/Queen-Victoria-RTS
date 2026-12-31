import {expect,it,vi} from 'vitest';
import {beginChapter,readCampaign} from '../../src/client/session/campaign';
import {createPhase6SkirmishWorld} from '../../src/client/session/skirmish';
import {seal} from '../../src/sim/council';
import {operations,nightfall,web,trust,recall,favour,letter} from '../../src/sim/intrigue';
import {computeFactionVisibleCells} from '../../src/sim/vision';
import {companyDamage} from '../../src/sim/brotherhood';
import {projectedIncome} from '../../src/sim/economy';
import {placeUnit} from '../../src/sim/world';
import type {WorldState} from '../../src/sim/types';

const run=beginChapter(),w=run.world;
const next=(x:WorldState)=>({...x,turn:{...x.turn,round:x.turn.round+1}});
const spy=(x:WorldState)=>web(x.council!);
const intercepted=seal(w,{scheme:'intercept'})!;
const traced=seal(next(intercepted),{scheme:'trace'})!;
const ready=next(traced);
const turned=seal(ready,{scheme:'turn'})!;
const pact=seal(next(turned),{scheme:'pact',partner:'Ashford'})!;

it('requires evidence, funds, a live campaign and a fresh round',()=>{
  expect(seal(w,{scheme:'turn'})).toBeNull();
  expect(seal(w,{scheme:'pact',partner:'Vale'})).toBeNull();
  expect(seal(createPhase6SkirmishWorld(),{scheme:'guard'})).toBeNull();
  expect(seal(intercepted,{scheme:'trace'})).toBeNull();
  expect(seal({...ready,economy:{crownPower:{victoria:2,obsidian:5}}},{scheme:'turn'})).toBeNull();
  expect(spy(intercepted).proof).toBeUndefined();
  expect(spy(ready).proof).toBe(true);
  expect(spy(turned).agent).toBe('Vale');
  expect(turned.economy.crownPower.victoria).toBe(6);
  expect(seal(next(turned),{scheme:'guard'})).toBeNull();
  expect(spy(w).source).toBeUndefined();
});
it('chooses a different handler after Victoria favours the chancellor',()=>{
  const auction=seal(w,{petition:'grain',house:'Vale'})!;
  expect(spy(seal(auction,{scheme:'intercept'})!).source).toBe('Mere');
  expect(trust(spy(auction),'Vale')).toBe(62);
  expect(spy(auction).memory.Mere?.notes[0]).toContain('Iona');
});
it('gives the final round, honours protection and suspends the wounded adviser for one battle',()=>{
  const sworn=seal(seal(w,{petition:'grain',house:'Ashford'})!,{invoke:'Ashford'})!;
  expect(favour(sworn.council)).toBe('Ashford');
  expect(nightfall(sworn,3)).toBe(sworn);
  expect(nightfall(sworn,4,true)).toBe(sworn);
  const wounded=nightfall(sworn,4);
  expect(favour(wounded.council)).toBeUndefined();
  expect(nightfall(wounded,5)).toBe(wounded);
  expect(spy(beginChapter(1,wounded).world).silenced).toBeUndefined();
  const guard=seal({...sworn,turn:{...w.turn,round:4}},{scheme:'guard'})!;
  expect(nightfall(guard,4)).toBe(guard);
  expect(favour(guard.council)).toBe('Ashford');
});
it('blackmail takes money once and provokes lasting resentment, exposure costs loyalty',()=>{
  const paid=seal(ready,{scheme:'blackmail'})!;
  expect(paid.economy.crownPower.victoria).toBe(15);
  expect(trust(spy(paid),'Vale')).toBe(15);
  expect(paid.council?.loyalty.Vale).toBe(35);
  expect(seal(next(paid),{scheme:'blackmail'})).toBeNull();
  expect(seal(ready,{scheme:'expose'})?.council?.loyalty.Vale).toBe(30);
  expect(trust(spy(beginChapter(1,paid).world),'Vale')).toBe(15);
});
it('separates private and public oaths and applies the private bonus',()=>{
  const sworn=seal(seal(w,{petition:'grain',house:'Vale'})!,{invoke:'Vale'})!;
  const combined=seal(sworn,{scheme:'pact',partner:'Vale'})!;
  expect(projectedIncome(combined,'victoria')).toBe(3);
  expect(companyDamage(pact,'obsidian-king','victoria-pawn-a',10)).toBe(9);
  expect(seal(next(pact),{scheme:'pact',partner:'Vale'})).toBeNull();
});
it('agents grant sight, broken trust grants it to the opponent instead',()=>{
  const betrayed=recall(spy(turned),'Vale',-20,'Breach');
  expect(betrayed.agent).toBeUndefined();
  expect(betrayed.leak).toBe('Vale');
  for(const faction of ['victoria','obsidian'] as const) {
    const field=placeUnit(w,{id:'test',faction,kind:'pawn',position:{x:15,y:10}});
    const network=faction==='victoria'?spy(turned):betrayed;
    const seen=computeFactionVisibleCells({...field,council:{...w.council!,network}},faction);
    expect(seen.size).toBeGreaterThan(computeFactionVisibleCells(field,faction).size);
  }
});
it('saves a case, preserves the retry snapshot and grants older saves four turns',()=>{
  let value=JSON.stringify({...run,world:pact});
  vi.stubGlobal('localStorage',{getItem:()=>value});
  try {
    expect(readCampaign()?.world.council).toEqual(pact.council);
    expect(readCampaign()?.start.council).toEqual(w.council);
    const {network,...legacy}=w.council!;
    value=JSON.stringify({...run,world:{...w,council:legacy,turn:{...w.turn,round:9}}});
    expect(readCampaign()?.world.council?.network?.due).toBe(12);
  } finally {vi.unstubAllGlobals();}
  const chapter=beginChapter(1,pact).world;
  expect(spy(chapter).pact).toBeUndefined();
  expect(spy(chapter).memory).toEqual(spy(pact).memory);
  expect(new Set([0,1,2].map(i=>letter(beginChapter(i).world.council!)[0])).size).toBe(3);
});
it('warns before recruiting an agent whose trust is too low to keep the secret',()=>{
  const damaged=recall(spy(ready),'Vale',-35,'Betrayed');
  const risk={...ready,council:{...ready.council!,network:damaged}};
  expect(operations(risk).find(o=>o.action.scheme==='turn')?.result).toContain('leak');
  const paid=seal(risk,{scheme:'turn'})!;
  expect(spy(paid).leak).toBe('Vale');
  expect(spy(paid).agent).toBeUndefined();
  expect(spy(paid).ending).toBeTruthy();
});
