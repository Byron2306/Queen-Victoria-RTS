import { expect,it } from 'vitest';
import { beginChapter,wonChapter } from '../../src/client/session/campaign';
import { BattlefieldSceneController } from '../../src/client/phaser/battlefield-scene';
import { FixedTickRuntime } from '../../src/client/runtime/fixed-tick-runtime';
import { buildFortification,damageFortification,fortificationsFor } from '../../src/sim/fortifications';
import { siegeDamage } from '../../src/sim/siege';
import { queueRecruitment } from '../../src/sim/production';
import { canDeployReadyUnit } from '../../src/sim/deployment';
import { deriveFactionSupply } from '../../src/sim/supply';
import { strategicTiles } from '../../src/sim/territory';
import { stageStrategicTarget } from '../../src/client/input/strategic-targeting';

it('wins the Western March through actual committed moves',()=>{
  const run=beginChapter();
  const c=new BattlefieldSceneController(new FixedTickRuntime(run.world));
  for(const [x,y] of [[4,14],[8,14],[9,14],[10,14],[11,14],[12,14],[12,15]] as const){
    c.runtime.commands.move(c.world,'victoria-rook-a',{x,y});
    c.endTurn();
    while(c.playback.cue)c.update(100);
  }
  expect(wonChapter(0,c.world)).toBe(true);
  expect(wonChapter(1,c.world)).toBe(false);
  expect(run.start.turn.round).toBe(1);
});

it('carries survivors, promotions, XP and reserves without resurrecting casualties',()=>{
  const w=beginChapter().world;
  const units={...w.units};
  delete units['victoria-knight-a'];
  units['victoria-pawn-a']={...units['victoria-pawn-a']!,kind:'bishop'};
  const next=beginChapter(1,{...w,units,military:{...w.military,'victoria-pawn-a':{rank:'proven',kills:5}},
    heroes:{...w.heroes,victoria:{...w.heroes.victoria,level:2,xp:48}},
    production:{...w.production,ready:{...w.production.ready,victoria:[{id:'spare',faction:'victoria',unitKind:'pawn',cost:10,capacityWeight:1,queuedTick:0,readyRound:1}]}}}).world;
  expect(next.units['victoria-knight-a']).toBeUndefined();
  expect(next.units['victoria-pawn-a']?.kind).toBe('bishop');
  expect(next.military['victoria-pawn-a']).toEqual({rank:'veteran',kills:5});
  expect(next.heroes.victoria.xp).toBe(48);
  expect(next.production.ready.victoria[0]?.id).toBe('spare');
  expect(next.ai.obsidian.profile).toBe('architect');
  const nodes=Object.fromEntries(Object.entries(next.territory.nodes).map(([id,n])=>[id,{...n,owner:'victoria' as const}]));
  const held={...next,territory:{...next.territory,nodes}};
  expect(wonChapter(1,held)).toBe(true);
  expect(wonChapter(2,held)).toBe(true);
  expect(wonChapter(2,{...held,match:{...held.match,status:'obsidian_won',victor:'obsidian'}})).toBe(false);
});

it('stages a barracks through the live command bridge and loses forward deployment when destroyed',()=>{
  const c=new BattlefieldSceneController();
  const queue=queueRecruitment(c.world,{type:'recruit',unitKind:'pawn',faction:'victoria',issuedTick:0,sequence:0});
  c.runtime.world=queue.state;
  expect(stageStrategicTarget(c.runtime.commands,c.world,'victoria','build_barracks',{x:6,y:13})).toBe(true);
  c.endTurn();
  const id=c.world.production.ready.victoria[0]!.id;
  const fort=Object.values(fortificationsFor(c.world)).find(f=>f.kind==='barracks')!;
  expect(canDeployReadyUnit(c.world,'victoria',id,{x:6,y:14}).allowed).toBe(true);
  expect(canDeployReadyUnit(damageFortification(c.world,fort.id,3),'victoria',id,{x:6,y:14}).allowed).toBe(false);
});

it('sustains a disconnected pocket with a depot and boosts only adjacent siege crews',()=>{
  const w=beginChapter().world;
  const tiles={...strategicTiles(w)};
  for (const id of ['12,14','12,15'] as const) tiles[id]={...tiles[id]!,factionControl:'victoria'};
  const island={...w,territory:{...w.territory,tiles}};
  expect(deriveFactionSupply(island,'victoria').suppliedTileIds).not.toContain('12,15');
  const depot=buildFortification(island,{faction:'victoria',id:'store',kind:'depot',cell:{x:12,y:14}}).state;
  expect(deriveFactionSupply(depot,'victoria').suppliedTileIds).toContain('12,15');
  const battery=buildFortification(w,{faction:'victoria',id:'gun',kind:'battery',cell:{x:5,y:15}}).state;
  const target={...fortificationsFor(w)['obsidian-redoubt']!,cell:{x:12,y:15}};
  const pawn=w.units['victoria-pawn-a']!;
  expect(siegeDamage(w,pawn,target)).toBe(0);
  expect(siegeDamage(battery,pawn,target)).toBe(2);
  expect(siegeDamage(battery,w.units['victoria-pawn-b']!,target)).toBe(0);
});

it('gives each chapter distinct, legal fort lines without occupying survivor cells',()=>{
  const march=beginChapter();
  const crossing=beginChapter(1,march.world);
  const throne=beginChapter(2,crossing.world);
  for (const [index,run] of [march,crossing,throne].entries()) {
    const forts=Object.values(fortificationsFor(run.world));
    const cells=forts.map(f=>f.cell.x+','+f.cell.y);
    expect(new Set(cells).size).toBe([10,10,16][index]);
    for (const f of forts) {
      expect(strategicTiles(run.world)[`${f.cell.x},${f.cell.y}`]?.factionControl).toBe(f.faction);
      expect(Object.values(run.world.units).some(u=>u.position.x===f.cell.x && u.position.y===f.cell.y)).toBe(false);
    }
    const c=new BattlefieldSceneController(new FixedTickRuntime(run.world));
    c.endTurn();
    expect(c.world.turn.round).toBe(2);
  }
  expect(Object.values(fortificationsFor(crossing.world)).filter(f=>f.kind==='barracks')).toHaveLength(2);
  expect(Object.values(fortificationsFor(throne.world)).filter(f=>f.kind==='battery')).toHaveLength(4);
});
