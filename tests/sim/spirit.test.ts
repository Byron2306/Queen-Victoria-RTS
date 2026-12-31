import {expect,it,vi} from 'vitest';
import {care,companyDamage,service,type Service} from '../../src/sim/brotherhood';
import {morale,settleSpirit} from '../../src/sim/spirit';
import {placeUnit} from '../../src/sim/world';
import {resolveCommittedOrders} from '../../src/sim/resolve-orders';
import {beginChapter} from '../../src/client/session/campaign';
import {chronicle,withCompany} from '../../src/client/session/company';
import {archive,rememberFallen} from '../../src/client/hud/vigil';
import type {WorldState} from '../../src/sim/types';

const kit='victoria-pawn-a',rook='victoria-rook-a',queen='victoria-queen';
const run=beginChapter();
const field=placeUnit(run.world,{id:'raider',kind:'pawn',faction:'obsidian',position:{x:6,y:14}});
function muster(records:Record<string,Service>):WorldState {
  return {...field,brotherhood:{down:{},records},combat:{...field.combat,[kit]:{...field.combat[kit]!,health:4}},
    military:{...field.military,[kit]:{rank:'veteran',kills:6}}};
}
const strike=(w:WorldState)=>resolveCommittedOrders(w,[{kind:'attack',faction:'obsidian',targetUnitId:kit,
  unitId:'raider',issuedRound:1,orderId:'strike',commandCost:1}]).world;
const stand={kind:'stand',unitId:kit,patient:kit} as const;
it('trades inspired damage for a one-hit last stand, then allows a normal fall',()=>{
  const w=muster({[kit]:{morale:85}});
  expect(companyDamage(w,kit,'raider',10)).toBe(12);
  expect(care(muster({[kit]:{morale:84}}),stand)).toBeNull();
  const sworn=resolveCommittedOrders(w,[{...stand,orderId:'oath',issuedRound:1,commandCost:1,faction:'victoria'}]).world;
  expect(morale(sworn,kit)).toBe(65);
  const held=strike(sworn);
  expect(held.combat[kit]?.health).toBe(1);
  expect(service(held,kit).held).toBe(true);
  expect(held.brotherhood?.down[kit]).toBeUndefined();
  expect(chronicle(run.company,w,held,'March')[kit]?.medals).toContain('Last Light');
  expect(strike(held).brotherhood?.down[kit]).toBeDefined();
  expect(service(w,kit).held).toBeUndefined();
});
it('warns before desertion, frees the square and never grants a kill or a funeral',()=>{
  const w=muster({[rook]:{morale:9}});
  const cut={...w,supply:{exposureRoundsByUnit:{[rook]:3}}};
  const warned=settleSpirit(w,cut);
  expect(warned.units[rook]).toBeDefined();
  expect(service(warned,rook).warned).toBe(true);
  const gone=settleSpirit(warned,warned);
  expect(gone.units[rook]).toBeUndefined();
  expect(gone.combat[rook]).toBeUndefined();
  expect(gone.military[rook]).toBeUndefined();
  expect(gone.occupancy['4,13']).toBeUndefined();
  expect(gone.economy).toEqual(w.economy);
  const roll=chronicle(run.company,warned,gone,'March');
  expect(roll[rook]?.deserted).toBeTruthy();
  expect(roll[rook]?.lost).toBeUndefined();
  expect(rememberFallen(run.company,roll)).toEqual([]);
  expect(beginChapter(1,gone,roll).world.units[rook]).toBeUndefined();
  expect(settleSpirit(warned,{...warned,supply:w.supply}).units[rook]).toBeDefined();
  expect(settleSpirit(warned,warned,true).units[rook]).toBeDefined();
});
it('lets a nearby surgeon rescue a breaking soldier from guilt and desertion',()=>{
  const w=muster({[rook]:{morale:0,warned:true,guilt:kit}});
  const medic=placeUnit(w,{id:'medic',kind:'bishop',faction:'victoria',position:{x:4,y:14}});
  const trained={...medic,brotherhood:{down:{},records:{...medic.brotherhood!.records,medic:{path:'surgeon' as const}}}};
  const order={kind:'rally',unitId:'medic',patient:rook} as const;
  expect(care(medic,order)).toBeNull();
  const calm=care(trained,order)!;
  expect(service(calm,rook).guilt).toBeUndefined();
  expect(morale(calm,rook)).toBe(35);
  expect(care(calm,order)).toBeNull();
  expect(care(trained,{...order,unitId:queen})).toBeNull();
  expect(settleSpirit(trained,{...calm,supply:{exposureRoundsByUnit:{[rook]:4}}}).units[rook]).toBeDefined();
});
it('separates rescue from death, passes gear to a friend, and keeps the memorial outside retry state',()=>{
  const initial=muster({[rook]:{friend:kit,bond:6},[kit]:{friend:rook,bond:6}});
  const waiting=settleSpirit(initial,strike(initial));
  expect(service(waiting,rook).guilt).toBeUndefined();
  const w=muster({[rook]:{friend:kit,bond:6},[kit]:{friend:rook,bond:6,recovered:true}});
  const loss=settleSpirit(w,strike(w));
  const friends={...run.company,[kit]:{...run.company[kit]!,friend:rook,bond:6},[rook]:{...run.company[rook]!,friend:kit,bond:6}};
  const company=chronicle(friends,w,loss,'The March');
  const next=withCompany(loss,company);
  expect(service(next,rook)).toMatchObject({gear:'clasp',guilt:kit});
  expect(companyDamage(next,'raider',rook,10)).toBe(9);
  expect(company[kit]?.bequest).toContain('Oswin');
  expect(company[rook]?.memories.join()).toContain('I promised');
  expect(service(beginChapter(1,next,company).world,rook).gear).toBe('clasp');
  let saved='';
  vi.stubGlobal('localStorage',{getItem:()=>saved,setItem:(_:string,value:string)=>{saved=value;}});
  try {
    expect(rememberFallen(friends,company)).toHaveLength(1);
    expect(rememberFallen(company,company)).toHaveLength(0);
    expect(archive()[0]?.record.id).toBe(kit);
    expect(run.openingCompany[kit]?.lost).toBeUndefined();
  } finally {vi.unstubAllGlobals();}
});
