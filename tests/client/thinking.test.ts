import {expect,it,vi} from 'vitest';
import {beginChapter,readCampaign} from '../../src/client/session/campaign';
import {BattlefieldSceneController} from '../../src/client/phaser/battlefield-scene';
import {FixedTickRuntime} from '../../src/client/runtime/fixed-tick-runtime';
import {executeShadowStrategicEconomy,planShadowTurn} from '../../src/sim/ai';
import {refreshAllIntelligence} from '../../src/sim/intelligence';
import {formation,studyTurn,witness,response,type Tactic} from '../../src/sim/thinking';
import {arm,siegeOrder} from '../../src/sim/war';
import {placeUnit} from '../../src/sim/world';
import type {WorldState,UnitState} from '../../src/sim/types';

const next=(w:WorldState)=>({...w,turn:{...w.turn,round:w.turn.round+1}});
const command=(w:WorldState):WorldState=>({...w,turn:{...w.turn,phase:'shadow_command'}});
function flank(x:number) {
  let w=beginChapter().world;
  for(const y of [11,12]) w=placeUnit(w,{id:'scout'+y,faction:'victoria',kind:'pawn',position:{x,y}});
  return w;
}
function learned() {
  const first=studyTurn(flank(23),new Set());
  expect(first.ai.obsidian.study?.active).toBeNull();
  expect(studyTurn(first,new Set())).toBe(first);
  const second=studyTurn(next(first),new Set());
  expect(second.ai.obsidian.study?.active).toBe('north');
  return beginChapter(1,second);
}
it('distinguishes formation shapes using the observed subset',()=>{
  const u=(x:number,y:number,kind:UnitState['kind']='pawn'):UnitState=>({position:{x,y},kind,id:x+'-'+y,faction:'victoria'});
  expect(formation([u(16,14),u(16,15),u(17,15)])).toEqual(new Set(['mass']));
  expect(formation([u(16,14),u(16,15,'queen'),u(17,15)])).toEqual(new Set(['escort']));
  expect(formation([u(10,16),u(14,16),u(16,16)])).toEqual(new Set(['line']));
  expect(formation([u(16,12),u(18,13),u(13,18),u(14,19)])).toEqual(new Set(['north','south','wings']));
});
it('never learns from unseen formations or hidden shots',()=>{
  const w=studyTurn(flank(8),new Set());
  expect(w.ai.obsidian.study?.book).toEqual({});
  const seen=new Set<Tactic>();
  const shot={kind:'attack',orderId:'shot',issuedRound:1,commandCost:1,faction:'victoria',unitId:'victoria-rook-a',targetUnitId:'obsidian-queen'} as const;
  witness(seen,w,w,shot);
  expect(seen.size).toBe(0);
  const visible=refreshAllIntelligence(placeUnit(w,{id:'gun',position:{x:23,y:12},kind:'rook',faction:'victoria'}));
  witness(seen,visible,visible,{...shot,unitId:'gun'});
  expect(seen.has('battery')).toBe(true);
});
it('persists across saves, changes actual first orders, retires on silence and resets for a new campaign',()=>{
  const run=learned();
  vi.stubGlobal('localStorage',{getItem:()=>JSON.stringify(run)});
  let w:WorldState;
  try {w=readCampaign()!.world} finally {vi.unstubAllGlobals()}
  expect(w.ai.obsidian.study?.opening).toBe('north');
  expect(w.ai.obsidian.study?.seen).toEqual([]);
  const orders=planShadowTurn(command(w));
  expect(orders).toEqual(planShadowTurn(command(w)));
  expect(orders.length).toBeLessThanOrEqual(4);
  const rook=(world:WorldState)=>planShadowTurn(command(world)).flatMap(o=>o.kind==='move'&&o.unitId==='obsidian-rook-a'?[o.destination.y]:[])[0]??world.units['obsidian-rook-a']!.position.y;
  expect(rook(w)).toBeLessThan(rook(beginChapter(1).world));
  for(let i=0;i<3;i++) w=next(studyTurn(w,new Set()));
  expect(w.ai.obsidian.study?.active).toBeNull();
  expect(run.start.ai.obsidian.study?.active).toBe('north');
  expect(beginChapter().world.ai.obsidian.study).toBeUndefined();
});
it('switches when opposite evidence arrives and suspends counters to protect the king',()=>{
  let w=learned().world;
  for(let i=0;i<2;i++) w=next(studyTurn(w,new Set(['south'])));
  expect(w.ai.obsidian.study?.active).toBe('south');
  Object.assign(w.match.sovereigns.obsidian,{threatened:true});
  expect(response(w)).toBeUndefined();
});
it('adapts recruitment within the regular budget and unlocks',()=>{
  const w=command(learned().world);
  Object.assign(w.economy.crownPower,{obsidian:38});
  const recruit=()=>executeShadowStrategicEconomy(w).state.production.queues.obsidian[0]?.unitKind;
  expect(recruit()).not.toBe('rook');
  for(const node of Object.values(w.territory.nodes)) Object.assign(node,{owner:'obsidian'});
  expect(recruit()).toBe('rook');
  Object.assign(w.economy.crownPower,{obsidian:0});
  expect(recruit()).toBeUndefined();
});
it('learns from trebuchets and carries the study through actual controller resolution',()=>{
  const w=arm(beginChapter().world,true);
  const hit=siegeOrder(w,'bombard',w.council!.war!.gates[0])!;
  const c=new BattlefieldSceneController(new FixedTickRuntime(hit));
  c.endTurn();
  expect(c.world.ai.obsidian.study?.book.siege?.hits).toBe(1);
  expect(c.world.turn.round).toBe(2);
});
it('redirects excess fire from a target already covered by a lethal order',()=>{
  const w=command(flank(23));
  const target='exposed';
  const field=placeUnit(w,{id:target,faction:'victoria',kind:'knight',position:{x:24,y:15}});
  Object.assign(field.combat[target]!,{health:1});
  const attacks=planShadowTurn(field).filter(o=>o.kind==='attack'&&o.targetUnitId===target);
  expect(attacks).toHaveLength(1);
});
