import {it,expect} from 'vitest';
import {beginChapter} from '../../src/client/session/campaign';
import {createWorld} from '../../src/sim/world';
import {planShadowTurn} from '../../src/sim/ai';
import {debrief,type Proposal} from '../../src/sim/strategy';
import {refreshAllIntelligence} from '../../src/sim/intelligence';
import {resolveCommittedOrders} from '../../src/sim/resolve-orders';
import {strategicTiles} from '../../src/sim/territory';
import {deriveFactionSupply} from '../../src/sim/supply';
import {fortificationsFor} from '../../src/sim/fortifications';
import {FixedTickRuntime} from '../../src/client/runtime/fixed-tick-runtime';
import {BattlefieldSceneController} from '../../src/client/phaser/battlefield-scene';
import type {UnitState,WorldState} from '../../src/sim/types';

const unit=(id:string,kind:UnitState['kind'],x:number,y:number):UnitState=>({
  id,kind,position:{x,y},faction:id.startsWith('v')?'victoria':'obsidian',
});
function field(...army:UnitState[]):WorldState {
  const base=createWorld([unit('vking','king',1,19),unit('king','king',30,18),...army],{topologyId:'triptych-v2'});
  const territory={...base.territory,tiles:strategicTiles(base)};
  return {...base,territory,council:beginChapter().world.council!,turn:{...base.turn,phase:'shadow_command'}};
}
function inspect(w:WorldState) {
  const proposals:Proposal[]=[];
  const orders=planShadowTurn(w,p=>proposals.push(p));
  expect(orders.length).toBeLessThanOrEqual(w.turn.royalCommandsRemaining.obsidian);
  const ids=orders.flatMap(o=>'unitId' in o?[o.unitId]:[]);
  expect(new Set(ids).size).toBe(ids.length);
  return {orders,p:proposals[0]};
}
function execute(w:WorldState) {
  const {p,orders}=inspect(w);
  const result=resolveCommittedOrders({...w,turn:{...w.turn,phase:'shadow_resolve'}},orders.slice(0,p!.steps.length));
  expect(result.outcomes.map(o=>o.status)).toEqual(p!.steps.map(()=>'RESOLVED'));
  return debrief(result.world,p!,p!.steps.length);
}
it('focuses the smallest lethal volley and respects the remaining budget',()=>{
  const w=field(unit('a','rook',18,15),unit('b','queen',16,17),unit('c','bishop',18,17),unit('v','pawn',16,15));
  Object.assign(w.combat.v!,{health:30});
  const {p,orders}=inspect(w);
  expect(p?.mission.kind).toBe('assault');
  expect(p?.steps).toHaveLength(2);
  expect(orders.filter(o=>'targetUnitId'in o&&o.targetUnitId==='v')).toHaveLength(2);
  expect(execute(w).units.v).toBeUndefined();
  Object.assign(w.turn.royalCommandsRemaining,{obsidian:1});
  expect(inspect(w).p).toBeUndefined();
});
it('saves a wounded rook instead of trading it for a nonlethal attack',()=>{
  const w=field(unit('a','rook',18,15),unit('v','bishop',16,15));
  Object.assign(w.combat.a!,{health:8});
  expect(inspect(w).p?.mission.kind).toBe('retreat');
  const p=execute(w).units.a!.position;
  expect(Math.max(Math.abs(p.x-16),Math.abs(p.y-15))).toBeGreaterThan(4);
});
it('arms a forest trap, holds once, and springs only on an observed approach',()=>{
  const w:WorldState={...field(unit('a','rook',21,16),unit('b','pawn',15,16),unit('v','pawn',14,16)),terrain:{'19,16':'forest'}};
  expect(inspect(w).p?.mission.kind).toBe('ambush');
  const set=execute(w);
  const next={...w,units:set.units,occupancy:set.occupancy,ai:set.ai,turn:{...w.turn,round:2}};
  expect(inspect(next).p?.steps[0]?.kind).toBe('guard');
  const held=execute(next);
  expect(held.ai.obsidian.operations?.pending?.round).toBe(1);
  const delayed={...next,ai:held.ai,turn:{...next.turn,round:3}};
  expect(inspect(delayed).p?.mission.kind).not.toBe('ambush');
  const foe=unit('v','pawn',18,16);
  const occupancy={...delayed.occupancy,'18,16':'v'};
  Reflect.deleteProperty(occupancy,'14,16');
  const entered={...delayed,units:{...delayed.units,v:foe},occupancy};
  expect(inspect(entered).p?.mission.kind).toBe('spring');
  expect(execute(entered).combat.v!.health).toBeLessThan(60);
});
function road(two:boolean,parallel=false) {
  const w=field(unit('a','pawn',5,15),unit('v','rook',4,16),...(two?[unit('v2','pawn',4,17)]:[]));
  const tiles=strategicTiles(w);
  for(const t of Object.values(tiles)) {
    if((t.y===15&&t.x<=4)||(t.x===4&&t.y>=16&&t.y<=17)||(parallel&&t.y===16&&t.x<=4)) t.factionControl='victoria';
  }
  const territory={...w.territory,tiles,fortifications:{scout:{id:'scout',cell:{x:5,y:18},kind:'redoubt',faction:'obsidian',durability:3}}};
  // Memory of the road survives loss of direct sight.
  const scout=unit('watch','queen',2,15);
  const known=refreshAllIntelligence({...w,territory,units:{...w.units,watch:scout},combat:{...w.combat,watch:w.combat.a!}});
  return {...w,territory,intelligence:known.intelligence};
}
it('blocks a single supply corridor but disregards a bypass',()=>{
  const w=road(false);
  expect(inspect(w).p?.mission.kind).toBe('raid');
  expect(deriveFactionSupply(execute(w),'victoria').suppliedTileIds).not.toContain('4,16');
  expect(inspect(road(false,true)).p?.mission.kind).not.toBe('raid');
});
it('risks a pawn under lethal fire only for a multi-unit cut',()=>{
  const single=road(false),double=road(true);
  for(const w of [single,double]) Object.assign(w.combat.a!,{health:12});
  expect(inspect(single).p?.mission.kind).not.toBe('sacrifice');
  expect(inspect(double).p?.mission.kind).toBe('sacrifice');
  expect(execute(double).units.a!.position).toEqual({x:4,y:15});
});
it('commits siege orders against a visible supply depot',()=>{
  const w=field(unit('a','rook',18,15));
  const depot={id:'d',faction:'victoria',kind:'depot',cell:{x:16,y:15},durability:2};
  const territory={...w.territory,fortifications:{d:depot}};
  const seen={...w,territory};
  expect(inspect(seen).p?.steps[0]?.kind).toBe('siege');
  expect(fortificationsFor(execute(seen)).d?.durability).toBe(1);
  depot.cell.x=12;
  expect(inspect(seen).p).toBeUndefined();
});
it('persists a diversion and commits the second wing after reload',()=>{
  let w=beginChapter(3).world;
  // Replay the original coast save whose distant quays provoke a diversion.
  Object.assign(w.territory.nodes.crown!.center,{x:15,y:1});
  Object.assign(w.territory.nodes["crown-south"]!.center,{x:16,y:30});
  const turn=(world:WorldState)=>{
    const c=new BattlefieldSceneController(new FixedTickRuntime(world));
    c.endTurn();
    return c.world;
  };
  w=turn(turn(w));
  expect(w.ai.obsidian.operations?.pending?.kind).toBe('diversion');
  const again=turn(JSON.parse(JSON.stringify(w)));
  expect(again.ai.obsidian.operations?.history[0]).toMatchObject({kind:'thrust',resolved:1});
  expect(again.ai.obsidian.operations?.pending).toBeNull();
  expect(beginChapter(1,again).world.ai.obsidian.operations).toBeUndefined();
});
it('sabotages a visible bridge once and spends the actual order',()=>{
  const w=field(unit('crew','pawn',18,15));
  const tiles=strategicTiles(w);
  tiles['17,15']!.factionControl='victoria';
  const bridge:WorldState={...w,rivers:{'17,15':{kind:'bridge',hp:1}}};
  const {orders,p}=inspect(bridge);
  expect(p?.steps[0]?.kind).toBe('demolish');
  expect(orders.filter(o=>o.kind==='demolish')).toHaveLength(1);
  expect(execute(bridge).rivers?.['17,15']).toMatchObject({hp:0});
});
it('reconnects an isolated soldier by annexing the missing link',()=>{
  const w=field(unit('scout','rook',27,15));
  const tiles=strategicTiles(w);
  for(let x=29;x<=31;x++) tiles[`${x},15`]!.factionControl='obsidian';
  const cut={...w,supply:{exposureRoundsByUnit:{scout:1}}};
  const {orders}=inspect(cut);
  expect(orders).toContainEqual(expect.objectContaining({kind:'annex_tile',cell:{x:28,y:15}}));
  expect(orders.some(o=>o.kind==='move'&&o.unitId==='scout')).toBe(false);
});
it('cannot trigger a manoeuvre with a hidden army or spend orders while defending the king',()=>{
  const w=field(unit('a','rook',18,15),unit('b','queen',18,14),unit('v','pawn',5,15));
  expect(inspect(w).p).toBeUndefined();
  const visible=field(unit('a','rook',18,15),unit('b','queen',18,14),unit('v','pawn',17,15));
  Object.assign(visible.match.sovereigns.obsidian,{threatened:true,threateningUnitIds:['v']});
  expect(inspect(visible).p).toBeUndefined();
});

import {evaluateNodeControlForRound,clearBrokenBlockades} from '../../src/sim/nodes';
import {projectedIncome} from '../../src/sim/economy';
import {treasury} from '../../src/client/hud/field-guide';
import {placeUnit} from '../../src/sim/world';

it('requires a working road to capture and restores the capture after a bypass',()=>{
  const w=field(unit('victor','rook',13,15),unit('raider','knight',9,15));
  const tiles=strategicTiles(w);
  for(let x=0;x<=12;x++)tiles[`${x},15`]!.factionControl='victoria';
  const owner=(world:WorldState)=>evaluateNodeControlForRound(world).state.territory.nodes['minor-w']!.owner;
  expect(owner(w)).toBeNull();
  expect(owner({...w,difficulty:'story'})).toBe('victoria');
  for(let x=8;x<=10;x++)tiles[`${x},16`]!.factionControl='victoria';
  expect(owner(w)).toBe('victoria');
});

it('denies an unguarded beacon without granting ownership or income to an unsupplied raider',()=>{
  const w=field(unit('victor','rook',13,15));
  const tiles=strategicTiles(w);
  for(let x=0;x<=12;x++)tiles[`${x},15`]!.factionControl='victoria';
  const captured=evaluateNodeControlForRound(w).state;
  const empty=field(unit('raider','knight',13,16));
  const raid=evaluateNodeControlForRound({...empty,territory:captured.territory});
  expect(raid.events.filter(e=>e.type==='node.contested')).toHaveLength(1);
  expect(raid.state.territory.nodes['minor-w']).toMatchObject({owner:'victoria',contested:true});
  expect(projectedIncome(raid.state,'victoria')).toBe(projectedIncome(captured,'victoria')-1);
  expect(treasury(raid.state,[],[]).lines.join(' ')).toContain('1 blockaded');
  const cleared=clearBrokenBlockades({...captured,territory:raid.state.territory});
  expect(cleared.territory.nodes['minor-w']?.contested).toBe(false);
  expect(projectedIncome(cleared,'victoria')).toBe(projectedIncome(captured,'victoria'));
});

it('intercepts an observed beacon rush using a real move and respects Story grace',()=>{
  const base=field(unit('rook','rook',16,15),unit('victor','pawn',13,15));
  const w={...base,turn:{...base.turn,round:4}};
  expect(inspect(w).p?.mission.kind).toBe('blockade');
  const contested=evaluateNodeControlForRound(execute(w));
  expect(contested.state.territory.nodes['minor-w']?.contested).toBe(true);
  expect(inspect({...w,difficulty:'story'}).p?.mission.kind).not.toBe('blockade');
});

it('hunts a lone forward scout but respects an observed escort',()=>{
  const base=field(unit('hunter','knight',16,17),unit('vscout','pawn',14,18));
  const w={...base,turn:{...base.turn,round:4}};
  expect(inspect(w).p?.mission.kind).toBe('pursuit');
  const escort=placeUnit(w,unit('vguard','rook',15,19));
  expect(inspect(escort).p?.mission.kind).not.toBe('pursuit');
});
