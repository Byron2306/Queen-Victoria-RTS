import {applyTriptychOpeningTerritory} from '../../src/sim/triptych-territory';
import {expect,it} from 'vitest';
import {beginChapter} from '../../src/client/session/campaign';
import {planShadowTurn} from '../../src/sim/ai';
import {fortificationsFor} from '../../src/sim/fortifications';
import {validateMoveGeometry} from '../../src/sim/geometry';
import {resolveCommittedOrders} from '../../src/sim/resolve-orders';
import {contested,waterAt,waterways,workBridge,type Work} from '../../src/sim/rivers';
import {deriveFactionSupply} from '../../src/sim/supply';
import {blockedGround,clearShot} from '../../src/sim/terrain';
import {claimFactionTile,topologyForWorld} from '../../src/sim/territory';
import type {WorldState} from '../../src/sim/types';
import {createWorld,placeUnit} from '../../src/sim/world';

const cell={x:10,y:15};
const rook={id:'crew',faction:'victoria',kind:'rook',position:{x:9,y:15}} as const;
const far={x:11,y:15};
const enemy={id:'foe',faction:'obsidian',kind:'king',position:far} as const;
const base={...createWorld([rook],{topologyId:'triptych-v2'}),rivers:waterways(0)};
const round=(w:WorldState,n:number)=>({...w,turn:{...w.turn,round:n}});
function work(world:WorldState,kind:Work) {
  return resolveCommittedOrders(world,[{kind,orderId:'o',unitId:'crew',cell,faction:'victoria',
    commandCost:1,issuedRound:world.turn.round}]).world;
}
function supplied(w:WorldState) {
  return deriveFactionSupply(w,'victoria').suppliedTileIds.includes('11,15');
}
it('cuts and restores movement and supply in separate rounds, allowing fire across water',()=>{
  let w=applyTriptychOpeningTerritory(base);
  for(let x=0;x<=11;x++) w=claimFactionTile(w,'victoria',{x,y:15},'settlement').state;
  expect(supplied(w)).toBe(true);
  const damaged=work(w,'demolish');
  expect(waterAt(damaged,cell)).toMatchObject({hp:1});
  expect(waterAt(work(damaged,'demolish'),cell)).toMatchObject({hp:1});
  const down=work(round(damaged,2),'demolish');
  expect(validateMoveGeometry(down,rook,far).legal).toBe(false);
  expect(clearShot(down,rook.position,far)).toBe(true);
  expect(supplied(down)).toBe(false);
  const restored=work(round(down,3),'rebuild');
  expect(supplied(restored)).toBe(true);
  expect(validateMoveGeometry(restored,rook,far).legal).toBe(true);
  expect(waterAt(work(round(restored,4),'rebuild'),cell)).toMatchObject({hp:2});
  const clash=placeUnit(w,enemy);
  expect(contested(clash,cell)).toBe(true);
  expect(supplied(clash)).toBe(false);
  expect(workBridge(clash,'victoria','crew',cell,'demolish')).toBeNull();
  expect(workBridge(placeUnit(w,{...enemy,position:cell}),'victoria','crew',cell,'demolish')).toBeNull();
});
it('floods on rounds five and six and lets an occupant escape',()=>{
  const ford={x:10,y:12};
  const w=placeUnit(base,{...rook,id:'onFord',position:ford});
  for(const n of [4,5,6,7,11]) expect(blockedGround(round(w,n),ford)).toBe([5,6,11].includes(n));
  expect(validateMoveGeometry(round(w,5),w.units.onFord!,{x:11,y:12}).legal).toBe(true);
  expect(validateMoveGeometry(w,{...rook,kind:'pawn'},{x:9,y:14}).legal).toBe(true);
});
it('allows the Shadow King to reopen a bridge',()=>{
  const world=createWorld([enemy],{topologyId:'triptych-v2'});
  const orders=planShadowTurn({...world,turn:{...world.turn,phase:'shadow_command'},
    rivers:{'10,15':{kind:'bridge',hp:0}}});
  expect(orders).toContainEqual(expect.objectContaining({kind:'rebuild',cell}));
});
for(const chapter of [0,1,2,3,4]) it('keeps every beacon accessible during total bridge loss and flood in chapter '+chapter,()=>{
  const {world}=beginChapter(chapter);
  const w=round(world,5);
  const topology=topologyForWorld(w);
  const seen=new Set<string>();
  const pending=[w.units['victoria-queen']!.position];
  const forts=Object.values(fortificationsFor(w));
  while(pending.length) {
    const c=pending.pop()!;
    const k=c.x+','+c.y;
    if(seen.has(k)||blockedGround(w,c)||waterAt(w,c)?.kind==='bridge'||
      forts.some(f=>f.cell.x===c.x&&f.cell.y===c.y)) continue;
    seen.add(k);
    pending.push(...topology.orthogonalNeighbors(c.x,c.y));
  }
  for(const {center} of Object.values(w.territory.nodes)) expect(seen.has(center.x+','+center.y)).toBe(true);
  expect(seen.has('25,16')).toBe(true);
});

it('sabotages an observed Victoria crossing instead of repairing it',()=>{
  let world=applyTriptychOpeningTerritory(createWorld([enemy],{topologyId:'triptych-v2'}));
  for(let x=8;x<=10;x++) world=claimFactionTile(world,'victoria',{x,y:15},'settlement').state;
  const orders=planShadowTurn({...world,turn:{...world.turn,phase:'shadow_command'},
    rivers:{'10,15':{kind:'bridge',hp:2}}});
  expect(orders).toContainEqual(expect.objectContaining({kind:'demolish',cell}));
});
