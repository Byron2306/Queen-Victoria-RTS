import { expect,it } from 'vitest';
import { beginChapter } from '../../src/client/session/campaign';
import { chronicle } from '../../src/client/session/company';
import { freshLegacy,friendshipNews,honours,remember } from '../../src/client/session/legacy';
import { sky } from '../../src/client/render/chapter-opening';
import { fortificationsFor } from '../../src/sim/fortifications';
import type { Cue } from '../../src/client/render/order-playback';

const kit='victoria-pawn-a', oswin='victoria-rook-a';
it('pairs watches reciprocally, remembers separation and prioritizes the sworn survivor on death',()=>{
  const run=beginChapter();
  const w=run.world;
  let roll=run.company;
  for(let i=1;i<=6;i++) {
    const old=roll;
    roll=chronicle(roll,w,w,'March');
    expect(roll[kit]).toMatchObject({friend:oswin,bond:i});
    expect(roll[oswin]).toMatchObject({friend:kit,bond:i});
    if(i===3) expect(friendshipNews(old,roll).join()).toContain('Friends');
  }
  expect(run.openingCompany[kit]?.friend).toBeUndefined();
  const far:typeof w={...w,units:{...w.units,[kit]:{...w.units[kit]!,position:{x:20,y:20}}}};
  const separated=chronicle(roll,w,far,'March');
  expect(separated[kit]?.bond).toBe(6);
  const units={...far.units};
  delete units[oswin];
  const before={...far,military:{...far.military,[oswin]:{kills:5,rank:'veteran' as const}}};
  const after=chronicle(separated,before,{...far,units},'March');
  expect(after[kit]?.keepsake).toContain('Oswin');
  expect(after[kit]?.mourns).toBe(oswin);
  expect(friendshipNews(separated,after).join()).toContain('Oswin');
  expect(separated[kit]?.keepsake).toBeUndefined();
});

it('grants each distinction once and carries it through the chapter',()=>{
  const run=beginChapter();
  const w={...run.world,military:{...run.world.military,[kit]:{kills:5,rank:'veteran' as const}}};
  const roll=chronicle(run.company,run.world,w,'March',new Map(),true);
  expect(roll[kit]?.medals).toEqual(['Copper Rose','Order of the Crimson Sword','Ribbon of March']);
  expect(honours(roll,chronicle(roll,w,w,'March',new Map(),true))).toEqual([]);
  expect(beginChapter(1,w,roll).company[kit]?.medals).toEqual(roll[kit]?.medals);
});

it('remembers observed losses across fields, retires the response and clears old debris',()=>{
  const w=beginChapter().world;
  const target=Object.values(w.units).find(u=>u.faction==='obsidian')!;
  const units={...w.units};
  delete units[target.id];
  const cue:Cue={before:w,after:{...w,units},target:target.id,faction:'victoria',duration:1,impact:1,label:'attack'};
  const one=remember(freshLegacy(),[cue],w,w,'March');
  expect(one.scars[0]).toMatchObject({kind:'shield',cell:target.position});
  const next=beginChapter(1,w,undefined,one);
  expect(next.legacy.scars).toEqual([]);
  let history=remember(next.legacy,[cue],w,w,'Crossing');
  expect(history.response).toEqual({profile:'architect',rounds:3});
  expect(next.openingLegacy.lessons.raids).toBe(1);
  for(let i=0;i<3;i++) history=remember(history,[],w,w,'Crossing');
  expect(history.response).toBeUndefined();
  expect(history.letters[0]).toContain('Crossing');
  expect(history.letters[0]).toContain('forgotten March');
});

it('keeps remote building work secret and marks visible demolished works',()=>{
  const w=beginChapter(1).world;
  const fort=Object.values(fortificationsFor(w)).find(f=>f.faction==='victoria')!;
  const forts={...fortificationsFor(w)};
  delete forts[fort.id];
  const after={...w,territory:{...w.territory,fortifications:forts}};
  const cue:Cue={before:w,after:w,action:'build_fortification',faction:'victoria',highlight:[fort.cell],duration:1,impact:1,label:'build'};
  const history=remember(freshLegacy(),[cue,cue],w,after,'Crossing');
  expect(history.lessons.works).toBeUndefined();
  expect(history.scars).toEqual([{kind:'ruin',cell:fort.cell,royal:true}]);
});

it('restores weather from chapter and round',()=>{
  expect([1,2,3,5,7,9].map(round=>sky(0,round))).toEqual(['leaves','leaves','mist','storm','torchlight','leaves']);
  expect(sky(1,1)).toBe('snow');
  expect(sky(2,1)).toBe('sparks');
});
