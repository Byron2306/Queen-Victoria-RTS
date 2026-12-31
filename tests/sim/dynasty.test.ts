import {expect,it,vi} from 'vitest';
import {beginChapter,readCampaign} from '../../src/client/session/campaign';
import {createPhase6SkirmishWorld} from '../../src/client/session/skirmish';
import {seal} from '../../src/sim/council';
import {claims,resolveSuccession,type Realm} from '../../src/sim/dynasty';
import {companyDamage} from '../../src/sim/brotherhood';
import {settleSpirit,morale} from '../../src/sim/spirit';
import {projectedIncome} from '../../src/sim/economy';
import type {WorldState} from '../../src/sim/types';

const start=beginChapter(),w=start.world;
const next=(x:WorldState)=>({...x,turn:{...x.turn,round:x.turn.round+1}});
const treaty=(realm:Realm)=>seal(w,{edict:'treaty',realm})!;
const marry=(realm:Realm)=>seal(next(treaty(realm)),{edict:'marry',realm})!;
const kit='victoria-pawn-a',foe='obsidian-pawn-a';
it('requires funds, a treaty, a fresh act and campaign play',()=>{
  const vows={edict:'marry',realm:'Fjords'} as const;
  expect(seal(w,vows)).toBeNull();
  expect(seal(treaty('Fjords'),vows)).toBeNull();
  expect(seal({...w,economy:{crownPower:{victoria:0,obsidian:0}}},{edict:'gift',realm:'Fjords'})).toBeNull();
  expect(seal(createPhase6SkirmishWorld(),{edict:'buy'})).toBeNull();
  expect(seal(next(marry('Fjords')),vows)).toBeNull();
  expect(w.council?.dynasty?.relations.Fjords).toBe(50);
});
it('ties each court to a different battlefield system',()=>{
  const f=marry('Fjords'),g=marry('Green March');
  expect(companyDamage(f,kit,foe,20)-companyDamage(w,kit,foe,20)).toBe(2);
  expect(companyDamage(f,foe,kit,20)-companyDamage(w,foe,kit,20)).toBe(-1);
  expect(projectedIncome(marry('Sun Coast'),'victoria')-projectedIncome(w,'victoria')).toBe(3);
  expect(morale(settleSpirit(w,g),kit)-morale(settleSpirit(w,w),kit)).toBe(9);
});
it('carries a consort and nomination forward but expires treaties and votes',()=>{
  const x=seal(next(marry('Sun Coast')),{edict:'nominate',claim:'Consort'})!;
  const y=seal(next(x),{edict:'settle'})!;
  expect(y.council?.dynasty?.settled).toContain('Amara');
  const z=beginChapter(1,y).world;
  expect(z.council?.dynasty).toMatchObject({spouse:'Sun Coast',heir:'Consort',due:6});
  expect(z.council?.dynasty?.treaty).toBeUndefined();
  expect(z.council?.dynasty?.settled).toBeUndefined();
  expect(projectedIncome(z,'victoria')-projectedIncome(beginChapter(1).world,'victoria')).toBe(1);
});
it('breaking an oath damages relations and changes the vote',()=>{
  const x=treaty('Fjords'),y=seal(next(x),{edict:'renounce',realm:'Fjords'})!;
  expect(y.council?.dynasty?.relations.Fjords).toBe(35);
  expect(claims(y.council!).royal).toBe(claims(x.council!).royal-15);
  expect(claims(y.council!).rival).toBe(claims(x.council!).rival+15);
});
it.each([0,1,2])('stages a revolt and removes only the rebels on amnesty in chapter %i',chapter=>{
  const x=beginChapter(chapter).world;
  expect(resolveSuccession(x,5)).toBe(x);
  const r=resolveSuccession(x,6);
  expect(r.council?.dynasty?.rebels).toHaveLength(2);
  expect(resolveSuccession(r,7)).toBe(r);
  const peace=seal(r,{edict:'amnesty'})!;
  expect(peace.units).toEqual(x.units);
  expect(peace.occupancy).toEqual(x.occupancy);
  expect(peace.military).toEqual(x.military);
  expect(projectedIncome(peace,'obsidian')-projectedIncome(x,'obsidian')).toBe(2);
  expect(resolveSuccession({...x,council:r.council!},7).council?.dynasty?.settled).toBe('Rebellion defeated');
});
it('a tie brings rebellion unless Isolde herself is named',()=>{
  const x={...w,council:{...w.council!,dynasty:{...w.council!.dynasty!,rival:70}}};
  expect(resolveSuccession(seal(x,{edict:'nominate',claim:'Brother'})!,6).council?.dynasty?.rebels).toHaveLength(2);
  expect(resolveSuccession(seal(x,{edict:'nominate',claim:'Isolde'})!,6).council?.dynasty?.settled).toContain('Isolde');
});
it('gives older saves a full voting window',()=>{
  const {dynasty,...council}=w.council!;
  const save={...start,world:{...w,council,turn:{...w.turn,round:11}}};
  vi.stubGlobal('localStorage',{getItem:()=>JSON.stringify(save)});
  try {expect(readCampaign()?.world.council?.dynasty?.due).toBe(16);}
  finally {vi.unstubAllGlobals();}
});
