import {expect,it,vi} from 'vitest';
import {beginChapter,readCampaign} from '../../src/client/session/campaign';
import {chronicle,muster} from '../../src/client/session/company';
import {BattlefieldSceneController} from '../../src/client/phaser/battlefield-scene';
import {FixedTickRuntime} from '../../src/client/runtime/fixed-tick-runtime';
import {arm} from '../../src/sim/war';
import {refreshAllIntelligence} from '../../src/sim/intelligence';
import {buyWard,deed,duelBonus,settleGrudges} from '../../src/sim/grudge';
import {planShadowTurn} from '../../src/sim/ai';
import {rootDamage} from '../../src/sim/resolve-orders';
import type {WorldState} from '../../src/sim/types';

const id='victoria-rook-a',boss='obsidian-knight-a',hunter='obsidian-rook-a';
function move(w:WorldState,who:string,x:number,y:number) {
  const unit=w.units[who]!;
  const occupancy={...w.occupancy};
  delete occupancy[unit.position.x+','+unit.position.y];
  expect(occupancy[x+','+y]).toBeUndefined();
  return refreshAllIntelligence({...w,units:{...w.units,[who]:{...unit,position:{x,y}}},occupancy:{...occupancy,[x+','+y]:who}});
}
function play(w:WorldState,attack?:string) {
  const c=new BattlefieldSceneController(new FixedTickRuntime(w));
  if(attack) c.runtime.commands.attack(c.world,id,attack);
  c.endTurn();
  return c.world;
}
function setup() {
  const w=move(arm(beginChapter().world,true),id,26,12);
  Object.assign(w.combat[boss]!,{health:1});
  return w;
}
const shadow=(w:WorldState)=>planShadowTurn({...w,turn:{...w.turn,phase:'shadow_command'}});
it('records the actual slayer and selects a mobile hunter instead of a stranded pawn',()=>{
  const w=setup(),after=play(w,boss);
  expect(after.units[boss]).toBeUndefined();
  expect(after.ai.obsidian.grudge?.writ).toEqual({target:id,hunter,issued:1,until:4});
  expect(after.ai.obsidian.grudge?.names[id]?.commanders).toEqual([0]);
  expect(chronicle(muster(w),w,after,'March')[id]?.memories.join(' ')).toMatch(/Marshal Rhea.*Iron Wolf/);
  expect(w.ai.obsidian.grudge).toBeUndefined();
  expect(after.match.sovereigns.obsidian.threatened).toBe(true);
  expect(shadow(after)[0]).toMatchObject({kind:'attack',targetUnitId:id});
  const safe=structuredClone(after);
  Object.assign(safe.match.sovereigns.obsidian,{threatened:false,threateningUnitIds:[]});
  expect(shadow(safe)[0]).toMatchObject({kind:'move',unitId:hunter});
  expect(shadow(after).length).toBeLessThanOrEqual(4);
  const closing=play(after);
  expect(shadow(closing)).toContainEqual(expect.objectContaining({kind:'attack',unitId:hunter,targetUnitId:id}));
  const struck=play(closing);
  expect(struck.ai.obsidian.grudge?.recent?.result).toBe('struck');
  expect(struck.ai.obsidian.grudge?.writ).toBeNull();
});
it('carries names and blood debts across the border but waits for recognition',()=>{
  const first=play(setup(),boss);
  const run=beginChapter(1,first);
  vi.stubGlobal('localStorage',{getItem:()=>JSON.stringify(run)});
  let w:WorldState;
  try {w=readCampaign()!.world;} finally {vi.unstubAllGlobals();}
  expect(w.ai.obsidian.grudge?.writ).toBeNull();
  expect(settleGrudges(w,1,[]).ai.obsidian.grudge?.names[id]?.fields).toBe(1);
  const visible=move(w,id,26,12);
  const next=settleGrudges(visible,1,[]);
  expect(next.ai.obsidian.grudge?.names[id]).toMatchObject({first:0,last:1,fields:2,commanders:[0]});
  expect(next.ai.obsidian.grudge?.writ?.target).toBe(id);
  expect(run.start.ai.obsidian.grudge?.names[id]?.fields).toBe(1);
  expect(beginChapter().world.ai.obsidian.grudge).toBeUndefined();
});
it('protects hidden veterans and never attributes an unseen kill',()=>{
  const w=beginChapter().world;
  Object.assign(w.military[id]!,{kills:5,rank:'veteran'});
  expect(settleGrudges(w,1,[]).ai.obsidian.grudge).toBeUndefined();
  expect(deed(w,play(setup(),boss),{orderId:'x',issuedRound:1,commandCost:1,kind:'attack',unitId:id,targetUnitId:boss,faction:'victoria'})).toBeNull();
  const recognised=settleGrudges(move(w,id,26,12),1,[]);
  expect(recognised.ai.obsidian.grudge?.writ?.target).toBe(id);
  const hidden=move(recognised,id,4,13);
  expect(shadow(hidden)).toEqual(shadow({...hidden,ai:w.ai}));
});
it('applies guard and friendship protection, including the actual combat preview',()=>{
  const w=play(setup(),boss);
  expect(duelBonus(w,hunter,id)).toBe(12);
  expect(duelBonus(w,id,hunter)).toBe(6);
  const ward=buyWard(w)!;
  expect(ward.economy.crownPower.victoria).toBe(w.economy.crownPower.victoria-3);
  expect(buyWard(ward)).toBeNull();
  expect(rootDamage(w,hunter,id).damage-rootDamage(ward,hunter,id).damage).toBe(12);
  const ally='victoria-knight-a';
  expect(duelBonus(move(w,ally,26,13),hunter,id)).toBe(0);
  const friends=move(w,ally,26,14);
  Object.assign(friends.brotherhood!.records[id]!,{friend:ally,bond:3});
  expect(duelBonus(friends,hunter,id)).toBe(0);
});
it('pays once for evasion and never repeats a warrant on the same field',()=>{
  const w=play(setup(),boss);
  const late={...w,turn:{...w.turn,round:5}};
  const safe=settleGrudges(late,4,[]);
  expect(safe.ai.obsidian.grudge?.recent?.result).toBe('escaped');
  expect(safe.economy.crownPower.victoria).toBe(w.economy.crownPower.victoria+2);
  expect(settleGrudges(safe,4,[])).toBe(safe);
  expect(settleGrudges(safe,6,[]).ai.obsidian.grudge?.writ).toBeNull();
});
it('retires a defeated rival and awards the bounty',()=>{
  const w=play(setup(),boss);
  const units={...w.units};
  delete units[hunter];
  const safe=settleGrudges({...w,units},2,[]);
  expect(safe.ai.obsidian.grudge?.names[id]?.rival).not.toBe(w.ai.obsidian.grudge?.names[id]?.rival);
  expect(safe.economy.crownPower.victoria).toBe(w.economy.crownPower.victoria+4);
});
