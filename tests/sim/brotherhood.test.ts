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
  const occupancy:Record<string,string>={...last.occupancy,'12,15':'raid'};
  delete occupancy['6,14'];
  const expired=boundary({...last,occupancy,units:{...last.units,raid:{...last.units.raid!,position:{x:12,y:15}}}});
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

const captive=boundary(boundary(down));
const camp=captive.brotherhood!.down[kit]!.camp!;
const royal={unitId:queen,patient:kit};
const offer={...royal,kind:'parley'} as const;
const pay={...royal,kind:'ransom'} as const;
const nextRound=(w:WorldState)=>({...w,turn:{...w.turn,round:w.turn.round+1}});

it('imprisons without kill rewards or grief and retains the gate through reload',()=>{
  expect(camp.captor).toBe('raid');
  expect(captive.military.raid?.kills).toBe(0);
  expect(captive.units[kit]).toBeUndefined();
  expect(capacityUsage(captive,'victoria')).toBe(capacityUsage(start,'victoria'));
  expect(expire(captive).brotherhood).toEqual(captive.brotherhood);
  const company=chronicle(run.company,down,captive,'March');
  expect(company[kit]?.lost).toBeUndefined();
  expect(company[kit]?.memories.join()).toContain(camp.title);
  expect(company[oswin]?.mourns).toBeUndefined();
  vi.stubGlobal('localStorage',{getItem:()=>JSON.stringify({...run,world:captive,company})});
  try {expect(readCampaign()?.world.brotherhood).toEqual(captive.brotherhood);} finally {vi.unstubAllGlobals();}
  const next=beginChapter(1,captive,company);
  expect(next.world.military[kit]?.kills).toBe(6);
  expect(service(next.world,kit)).toMatchObject({trauma:true,wound:'ribs'});
  expect(service(next.world,kit).vendetta).toBeUndefined();
});
it('requires Victoria, one counteroffer, time and funds, then transfers the exact price once',()=>{
  expect(care(captive,{...offer,unitId:oswin})).toBeNull();
  expect(care(captive,pay)).toBeNull();
  const order={...offer,issuedRound:captive.turn.round,commandCost:1,orderId:'counter',faction:'victoria' as const};
  expect(forecast(captive,[order]).rows[0]?.detail).toContain('−4');
  const deal=resolveCommittedOrders(captive,[order]).world;
  expect(care(deal,offer)).toBeNull();
  expect(care(deal,pay)).toBeNull();
  const home=care(nextRound(deal),pay)!;
  expect(home.economy.crownPower.victoria).toBe(captive.economy.crownPower.victoria-camp.price+4);
  expect(home.economy.crownPower.obsidian).toBe(captive.economy.crownPower.obsidian+camp.price-4);
  expect(home.military[kit]).toEqual(start.military[kit]);
  expect(care(home,pay)).toBeNull();
  expect(care(home,rescue)).toBeNull();
  expect(service(home,kit)).toMatchObject({trauma:true,vendetta:'raid',wound:'ribs'});
  expect(companyDamage(home,kit,'raid',10)).toBe(13);
  expect(companyDamage(home,kit,'other',10)).toBe(8);
  const calm=care(home,{...royal,kind:'rally'})!;
  expect(service(calm,kit).morale).toBe(100);
  expect(companyDamage(calm,kit,'other',10)).toBe(12);
  expect(companyDamage(calm,kit,'raid',10)-companyDamage(calm,kit,'other',10)).toBe(5);
  expect(service(calm,kit).wound).toBe('ribs');
  const units={...home.units};
  delete units.raid;
  const settled=casualties(home,{...home,units},kit);
  expect(service(settled,kit).trauma).toBeUndefined();
  expect(service(settled,kit).vendetta).toBeUndefined();
});
it('requires two raid stages at the gate and returns the original soldier beside the raider',()=>{
  const breach={kind:'breach',patient:kit,unitId:'scout'} as const;
  const extract={...breach,kind:'breakout'} as const;
  expect(care(captive,{...breach,unitId:queen})).toBeNull();
  const mission=placeUnit(captive,{id:'scout',faction:'victoria',kind:'knight',position:camp.cell});
  expect(care(mission,extract)).toBeNull();
  const open=care(mission,breach)!;
  expect(care(open,breach)).toBeNull();
  expect(care(open,extract)).toBeNull();
  const free=care(nextRound(open),extract)!;
  expect(free.economy).toEqual(mission.economy);
  expect(free.units[kit]).toBeDefined();
  expect(free.brotherhood?.down[kit]).toBeUndefined();
  expect(service(free,'scout').rescues).toBe(1);
  const roll=chronicle(run.company,open,free,'March');
  expect(roll.scout?.medals).toContain('Breaker of Chains');
  expect(roll[kit]?.friend).toBe('scout');
});
