import { expect, it } from 'vitest';
import { beginChapter } from '../../src/client/session/campaign';
import { counterMarch, musterAdvice } from '../../src/client/hud/adviser';
import { validCheckpoint } from '../../src/client/session/checkpoints';
import { companyDamage } from '../../src/sim/brotherhood';
import { arm, volleyDamage } from '../../src/sim/war';
import { projectedIncome } from '../../src/sim/economy';
import { getFortificationAt } from '../../src/sim/fortifications';
import { siegeDamage } from '../../src/sim/siege';
import { placeUnit } from '../../src/sim/world';
import { blockedGround } from '../../src/sim/terrain';

it('keeps the original harbour save valid and puts new objectives on dry land',()=>{
  const run=beginChapter(3);
  const nodes=run.world.territory.nodes;
  expect(nodes['crown-south']!.center).toEqual({x:14,y:28});
  for(const node of [nodes.crown!,nodes['crown-south']!])
    expect(blockedGround(run.world,node.center)).toBe(false);
  Object.assign(nodes.crown!.center,{x:15,y:1});
  Object.assign(nodes['crown-south']!.center,{x:16,y:30});
  expect(validCheckpoint(run)).toBe(true);
});

it('keeps a road open and leaves the relocated battery clear at full muster',()=>{
  let w=beginChapter().world;
  for(let i=0;i<9;i++)w=placeUnit(w,{id:'extra'+i,faction:'victoria',kind:'pawn',position:{x:1,y:11+i}});
  const field=beginChapter(2,w).world;
  for(const u of Object.values(field.units))
    expect(getFortificationAt(field,u.position)).toBeNull();
  expect(field.terrain!['7,12']).toBe('road');
  expect(getFortificationAt(field,{x:7,y:12})).toBeNull();
  expect(getFortificationAt(field,{x:3,y:12})?.kind).toBe('battery');
});

it('reserves a smaller trebuchet crew for Story and gives close rooks a siege role',()=>{
  const w=arm(beginChapter(2).world,false);
  expect(volleyDamage({...w,difficulty:'story'})).toBe(3);
  expect(volleyDamage({...w,difficulty:'standard'})).toBe(2);
  expect(volleyDamage({...w,difficulty:'veteran'})).toBe(2);
  const rook={...w.units['victoria-rook-a']!,position:{x:11,y:16}};
  const gate={id:'test',faction:'obsidian',kind:'redoubt',durability:3,cell:{x:13,y:16}} as const;
  expect(siegeDamage(w,rook,gate)).toBe(2);
  expect(siegeDamage(w,rook,{...gate,cell:{x:14,y:16}})).toBe(1);
});

it('rewards beacon defence, cavalry charges and bishops intercepting riders',()=>{
  const w=arm(beginChapter().world,false);
  const base=placeUnit(w,{id:'guard',kind:'pawn',position:{x:13,y:15},faction:'victoria'});
  const field=placeUnit(base,{id:'rider',kind:'knight',position:{x:14,y:15},faction:'obsidian'});
  expect(companyDamage(field,'guard','rider',20)).toBe(24);
  expect(companyDamage(field,'rider','guard',20)).toBe(15);
  expect(companyDamage(field,'victoria-knight-a','rider',20)).toBe(29);
  const bishop=placeUnit(field,{id:'bishop',kind:'bishop',position:{x:9,y:15},faction:'victoria'});
  expect(companyDamage(bishop,'bishop','rider',20)).toBe(24);
  expect(musterAdvice(w)[0]).toBe('bishop');
});

it('calls out multiple required contests and ignores already disputed beacons',()=>{
  const w=arm({...beginChapter().world,difficulty:'veteran'},false);
  Object.assign(w.council!.war!,{streak:2});
  for(const n of Object.values(w.territory.nodes).slice(0,4))Object.assign(n,{owner:'obsidian'});
  const first=counterMarch(w)!;
  expect(first.needed).toBe(2);
  Object.assign(first.node,{contested:true});
  expect(counterMarch(w)?.needed).toBe(1);
  expect(counterMarch({...w,difficulty:'story'})).toBeUndefined();
});

it('only charges the second storage band above forty and exempts Story',()=>{
  const w=arm(beginChapter().world,false);
  const income=(victoria:number)=>projectedIncome({...w,economy:{crownPower:{victoria,obsidian:10}}},'victoria');
  expect(income(30)-income(40)).toBe(2);
  expect(income(40)-income(41)).toBe(2);
  expect(income(41)).toBe(income(43));
  expect(income(44)).toBe(income(43)-1);
});
