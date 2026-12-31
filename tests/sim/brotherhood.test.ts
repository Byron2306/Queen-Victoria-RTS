import {it,expect,vi} from 'vitest';
import {beginChapter,readCampaign} from '../../src/client/session/campaign';
import {chronicle,withCompany} from '../../src/client/session/company';
import {care,companyDamage,eligible,service,casualties,expire,type Path} from '../../src/sim/brotherhood';
import {resolveCommittedOrders} from '../../src/sim/resolve-orders';
import {capacityUsage,pieceCountWithQueue} from '../../src/sim/economy';
import {resolveReinforcementPhase} from '../../src/sim/turns';
import {placeUnit} from '../../src/sim/world';
import {forecast,plannedCompany} from '../../src/client/hud/war-council';
import type {WorldState} from '../../src/sim/types';

const kit='victoria-pawn-a',oswin='victoria-rook-a',queen='victoria-queen';
const run=beginChapter();
const w=placeUnit(run.world,{id:'raid',kind:'pawn',faction:'obsidian',position:{x:6,y:14}});
const start:WorldState={...w,combat:{...w.combat,[kit]:{...w.combat[kit]!,health:1}},
  military:{...w.military,[oswin]:{kills:5,rank:'veteran'},[kit]:{kills:6,rank:'veteran'}}};
const strike=(world:WorldState)=>resolveCommittedOrders(world,[{kind:'attack',unitId:'raid',targetUnitId:kit,
  issuedRound:1,orderId:'hit',commandCost:1,faction:'obsidian'}]);
const boundary=(world:WorldState)=>resolveReinforcementPhase({...world,turn:{...world.turn,phase:'reinforcement'}});
const down=boundary(strike(start).world);
const rescue={kind:'rescue',unitId:queen,patient:kit} as const;
const saved=care(down,rescue)!;
const train=(world:WorldState,path:Path)=>care(world,{kind:'specialise',unitId:oswin,path});

it('reserves the slot, holds kill credit and permits two command phases',()=>{
  expect(down.brotherhood?.down[kit]?.until).toBe(3);
  expect(down.military.raid?.kills).toBe(0);
  expect(down.economy.crownPower.obsidian).toBe(start.economy.crownPower.obsidian);
  expect(capacityUsage(down,'victoria')).toBe(capacityUsage(start,'victoria'));
  expect(pieceCountWithQueue(down,'victoria','pawn')).toBe(2);
  expect(strike(start).events.some(e=>e.type==='unit.killed')).toBe(false);
  const last=boundary(down);
  expect(care(last,rescue)).not.toBeNull();
  const expired=boundary(last);
  expect(care(expired,rescue)).toBeNull();
  expect(expired.military.raid?.kills).toBe(1);
  expect(expire(expired).military.raid?.kills).toBe(1);
  expect(capacityUsage(expired,'victoria')).toBe(capacityUsage(start,'victoria')-1);
});
it('recovers the same wounded veteran in a safe slot once and previews the order',()=>{
  expect(saved.units[kit]?.id).toBe(kit);
  expect(saved.military[kit]?.kills).toBe(6);
  expect(saved.combat[kit]?.health).toBe(24);
  expect(service(saved,kit)).toMatchObject({wound:'ribs',recovered:true,scars:1});
  expect(Object.values(saved.occupancy).filter(id=>id===kit)).toHaveLength(1);
  expect(care(saved,rescue)).toBeNull();
  const units={...saved.units};
  delete units[kit];
  const combat={...saved.combat};
  delete combat[kit];
  expect(casualties(saved,{...saved,units,combat}).brotherhood?.down[kit]).toBeUndefined();
  const order={...rescue,faction:'victoria' as const,commandCost:1,issuedRound:2,orderId:'save'};
  expect(forecast(down,[order]).rows[0]?.detail).toContain('24 HP');
  expect(resolveCommittedOrders(down,[order]).world.units[kit]).toEqual(saved.units[kit]);
  expect(down.units[kit]).toBeUndefined();
});
it('keeps both memories, awards the lantern and forms reciprocal friendships',()=>{
  const roll=chronicle(run.company,start,down,'March');
  const trained=train(down,'surgeon')!;
  const healed=care(trained,{...rescue,unitId:oswin})!;
  const company=chronicle(roll,down,healed,'March');
  expect(company[kit]).toMatchObject({friend:oswin,bond:3});
  expect(company[oswin]).toMatchObject({friend:kit,bond:3});
  expect(company[kit]!.memories.join()).toContain('Oswin Pike found me');
  expect(company[oswin]!.memories.join()).toContain('Carried Kit Finch');
  expect(company[oswin]!.medals).toContain('Lantern of Mercy');
  expect(roll[kit]?.friend).toBeUndefined();
  expect(healed.combat[kit]?.health).toBe(44);
  const treated=care(healed,{kind:'treat',patient:kit,unitId:oswin})!;
  expect(treated.economy.crownPower).toEqual(healed.economy.crownPower);
  expect(treated.combat[kit]?.health).toBe(60);
});
it('rewards sworn companions in reach and removes bonuses when separated',()=>{
  let roll=run.company;
  for(let i=0;i<6;i++) roll=chronicle(roll,start,start,'March');
  const close=withCompany(start,roll);
  expect(companyDamage(close,oswin,'raid',10)).toBe(12);
  expect(companyDamage(close,'raid',oswin,10)).toBe(8);
  const far={...close,units:{...close.units,[kit]:{...close.units[kit]!,position:{x:14,y:15}}}};
  expect(companyDamage(far,oswin,'raid',10)).toBe(10);
  expect(care(down,{...rescue,unitId:oswin})).toBeNull();
  expect(care(withCompany(down,roll),{...rescue,unitId:oswin})?.combat[kit]?.health).toBe(34);
});
it('persists a path and injury through chapter, JSON reload and independent retry',()=>{
  const next=beginChapter(1,train(saved,'sentinel')!,chronicle(run.company,start,saved,'March'));
  vi.stubGlobal('localStorage',{getItem:()=>JSON.stringify(next)});
  try {
    const restored=readCampaign()!.world;
    expect(service(restored,kit).wound).toBe('ribs');
    expect(service(restored,kit).recovered).toBeUndefined();
    expect(service(restored,oswin).path).toBe('sentinel');
    const treated=care(restored,{kind:'treat',unitId:kit,patient:kit})!;
    expect(treated.economy.crownPower.victoria).toBe(7);
    expect(service(treated,kit).wound).toBeUndefined();
    expect(service(next.start,kit).wound).toBe('ribs');
    expect(care(treated,{kind:'treat',unitId:kit,patient:kit})).toBeNull();
  } finally {vi.unstubAllGlobals();}
});
it('allows only one oath and locks it behind five kills or two rescues',()=>{
  expect(train(run.world,'surgeon')).toBeNull();
  expect(train(train(start,'vanguard')!,'sentinel')).toBeNull();
  expect(companyDamage(train(start,'vanguard')!,oswin,'raid',10)).toBe(13);
  expect(companyDamage(train(start,'sentinel')!,'raid',oswin,10)).toBe(7);
  expect(eligible({...run.world,brotherhood:{down:{},records:{[kit]:{rescues:2}}}},kit)).toBe(true);
});
it('evacuates outstanding casualties after victory and preserves their military record',()=>{
  const next=beginChapter(1,down,chronicle(run.company,start,down,'March',new Map(),true));
  expect(next.world.military[kit]?.kills).toBe(6);
  expect(next.world.units[kit]).toBeDefined();
  expect(service(next.world,kit).wound).toBe('ribs');
  expect(next.world.brotherhood?.down).toEqual({});
});
it('plans a rescue using the reach of a surgeon trained earlier in the queue',()=>{
  const action={...rescue,unitId:oswin};
  expect(care(down,action)).toBeNull();
  const preview=plannedCompany(down,[{kind:'specialise',path:'surgeon',unitId:oswin,
    faction:'victoria',commandCost:1,issuedRound:2,orderId:'train'}]);
  expect(care(preview,action)?.combat[kit]?.health).toBe(44);
  expect(service(down,oswin).path).toBeUndefined();
});
