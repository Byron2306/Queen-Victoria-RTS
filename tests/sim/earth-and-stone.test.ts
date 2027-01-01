import { expect,it } from 'vitest';
import { beginChapter } from '../../src/client/session/campaign';
import { legalDestinationsForUnit } from '../../src/client/input/legal-destinations';
import { createWorld, placeUnit } from '../../src/sim/world';
import { canUnitAttackTarget,resolveCombatTick } from '../../src/sim/combat';
import { terrainAt,peak,clearShot } from '../../src/sim/terrain';
import { canFactionClaimTile,topologyForWorld } from '../../src/sim/territory';
import { visibleCellsForUnit } from '../../src/sim/vision';
import { validateMoveGeometry } from '../../src/sim/geometry';
import { canBuildFortification,fortificationsFor } from '../../src/sim/fortifications';
import { rootDamage } from '../../src/sim/resolve-orders';
import { siegeDamage } from '../../src/sim/siege';
import { effectiveAttackRange } from '../../src/sim/abilities';
import { acquireGuardTarget } from '../../src/sim/guard';

const rook={id:'r',kind:'rook',faction:'victoria',position:{x:9,y:15}} as const;
const enemy={id:'e',kind:'pawn',faction:'obsidian',position:{x:12,y:15}} as const;
const base=createWorld([rook,enemy],{topologyId:'triptych-v2'});
for(const chapter of [0,1,2,3,4]) it('mirrors chapter '+chapter+' and connects all eight beacons around the opening forts',()=>{
  const {world}=beginChapter(chapter);
  const topology=topologyForWorld(world);
  const forts=Object.values(fortificationsFor(world));
  const seen=new Set<string>();
  const pending=[world.units['victoria-queen']!.position];
  while(pending.length) {
    const cell=pending.pop()!;
    const id=cell.x+','+cell.y;
    if(seen.has(id)||peak(world,cell)||forts.some(f=>f.cell.x===cell.x&&f.cell.y===cell.y)) continue;
    seen.add(id);
    pending.push(...topology.orthogonalNeighbors(cell.x,cell.y));
  }
  expect(Object.keys(world.territory.nodes)).toHaveLength(8);
  for(const {center} of Object.values(world.territory.nodes)) expect(seen.has(center.x+','+center.y)).toBe(true);
  for(const {position} of Object.values(world.units)) expect(seen.has(position.x+','+position.y)).toBe(true);
  for(const cell of topology.allPlayableCells()) {
    expect(terrainAt(world,cell)).toBe(terrainAt(world,{x:31-cell.x,y:31-cell.y}));
  }
  for(const key of Object.keys(world.terrain!)) {
    const [x,y]=key.split(',').map(Number);
    expect(topology.isPlayableCell(x!,y!)).toBe(true);
  }
  expect(new Set(Object.values(world.terrain!)).size).toBe(4);
});

it('blocks sliding paths, ranged fire, guard acquisition, sight, siege and building at a peak',()=>{
  const world={...base,terrain:{'10,15':'mountain'} as const};
  const peakCell={x:10,y:15};
  expect(canUnitAttackTarget(base,'r','e')).toBe(true);
  expect(canUnitAttackTarget(world,'r','e')).toBe(false);
  expect(acquireGuardTarget(world,'r')).toBeNull();
  expect(clearShot(world,enemy.position,rook.position)).toBe(false);
  expect(visibleCellsForUnit(world,rook)).not.toContainEqual(enemy.position);
  expect(validateMoveGeometry(world,rook,{x:11,y:15}).legal).toBe(false);
  expect(validateMoveGeometry(world,rook,peakCell).legal).toBe(false);
  expect(siegeDamage(world,rook,{id:'fort',kind:'bastion',faction:'obsidian',cell:enemy.position,durability:3})).toBe(0);
  expect(canBuildFortification(world,'victoria',peakCell)).toEqual({allowed:false,reason:'off_board'});
  expect(canFactionClaimTile(world,'victoria',peakCell,'annex_command').allowed).toBe(false);
  expect(()=>placeUnit(world,{...enemy,id:'new',position:peakCell})).toThrow();
});

it('extends ranged sight and attack from high ground',()=>{
  const hill={...base,terrain:{'9,15':'hill'} as const};
  expect(effectiveAttackRange(hill,'r')).toBe(6);
  expect(visibleCellsForUnit(hill,rook)).toContainEqual({x:13,y:15});
  expect(visibleCellsForUnit(base,rook)).not.toContainEqual({x:13,y:15});
});

it('applies cover to both combat paths and leaves adjacent hits alone',()=>{
  const wood={...base,terrain:{'12,15':'forest'} as const};
  const damage=Math.floor(rootDamage(base,'r','e').damage*.75);
  expect(rootDamage(wood,'r','e').damage).toBe(damage);
  const tick=resolveCombatTick({...wood,combat:{...wood.combat,r:{...wood.combat.r!,targetId:'e'}}});
  expect(tick.state.combat.e!.health).toBe(base.combat.e!.health-damage);
  const adjacent=createWorld([{...rook,position:{x:11,y:15}},enemy],{topologyId:'triptych-v2'});
  expect(rootDamage({...adjacent,terrain:wood.terrain},'r','e')).toEqual(rootDamage(adjacent,'r','e'));
});

it('allows a two-square road march from both home lines without jumping an occupied cell',()=>{
  const {world}=beginChapter(0);
  for(const id of ['victoria-pawn-a','obsidian-pawn-a']) {
    const pawn=world.units[id]!;
    const dx=pawn.faction==='victoria'?1:-1;
    const {x,y}=pawn.position;
    const to={x:x+2*dx,y};
    expect(legalDestinationsForUnit(world,id)).toContainEqual(to);
    const blocked=placeUnit(world,{...enemy,id:'block',position:{x:x+dx,y}});
    expect(validateMoveGeometry(blocked,pawn,to).legal).toBe(false);
    expect(validateMoveGeometry({...world,terrain:{}},pawn,to).legal).toBe(false);
  }
});
