import { expect, it } from 'vitest';
import { BattlefieldSceneController } from '../../src/client/phaser/battlefield-scene';
import { createPhase6SkirmishWorld } from '../../src/client/session/skirmish';
import { powerCard, recruitCard } from '../../src/client/hud/field-guide';
import { OrderPlayback } from '../../src/client/render/order-playback';
import { resolveCommittedOrders } from '../../src/sim/resolve-orders';
import { resolveReinforcementPhase } from '../../src/sim/turns';
import { createWorld, placeUnit } from '../../src/sim/world';
import { getTileFactionControl } from '../../src/sim/territory';
import { getTileMemory } from '../../src/sim/intelligence';
import { fortificationsFor } from '../../src/sim/fortifications';
import { ClientCommandBridge } from '../../src/client/runtime/command-bridge';

it('keeps the rook visible on a connected march and reports the attacks near the eastern beacon',()=>{
  const c = new BattlefieldSceneController();
  const id = 'victoria-rook-a';
  const route = [[4,14],[8,14],[9,14],[10,14],[11,14],[12,14],[12,15],[13,15],[14,15],[15,15],[16,15],[17,15]] as const;
  for(const [x,y] of route){
    c.runtime.commands.move(c.world,id,{x,y});
    c.endTurn();
    if (c.world.units[id]) {
      expect(c.world.units[id]?.position).toEqual({x,y});
      expect(getTileFactionControl(c.world,{x,y})).toBe('victoria');
      expect(c.world.supply.exposureRoundsByUnit[id]).toBe(0);
    } else {
      expect(c.playback.report.join(' ')).toContain('rook defeated');
      expect(c.playback.report.join(' ')).toContain('0 HP left');
    }
    while(c.playback.cue) c.update(100);
  }
  expect(c.world.territory.nodes['minor-w']?.owner).toBe('victoria');
  expect(c.world.economy.crownPower.victoria).toBeGreaterThan(0);
});

it('plays lethal supply damage instead of silently dropping an isolated rook',()=>{
  const w = createWorld([{id:'rook',kind:'rook',faction:'victoria',position:{x:18,y:16}}],{topologyId:'triptych-v2'});
  const before = {...w,turn:{...w.turn,phase:'reinforcement' as const},supply:{exposureRoundsByUnit:{rook:2}},
    combat:{rook:{...w.combat.rook!,health:9}}};
  const after = resolveReinforcementPhase(before);
  const playback = new OrderPlayback();
  playback.boundary(before,after);
  expect(after.units.rook).toBeUndefined();
  expect(playback.cue).toMatchObject({target:'rook',damage:9});
  expect(playback.report[0]).toContain('out of supply');
  expect(playback.world?.units.rook).toBeDefined();
});

it('publishes banner changes to the board without changing ownership',()=>{
  const c = new BattlefieldSceneController();
  const cell = {x:6,y:14};
  const old = getTileMemory(c.world,'victoria',cell);
  c.runtime.commands.deployBanner(c.world,'victoria',cell);
  c.endTurn();
  while(c.playback.cue) c.update(100);
  expect(getTileMemory(c.world,'victoria',cell).lastKnownPolarity).toBe(old.lastKnownPolarity);
  c.endTurn();
  const current = getTileMemory(c.world,'victoria',cell);
  expect(current.lastKnownPolarity).not.toBe(old.lastKnownPolarity);
  expect(current.lastKnownControl).toBe('victoria');
});

it('awards nearby tactical kills and exposes real power and recruitment conditions',()=>{
  const w = placeUnit(createPhase6SkirmishWorld(),{id:'invader',faction:'obsidian',kind:'queen',position:{x:5,y:16}});
  const before = {...w,combat:{...w.combat,invader:{...w.combat.invader!,health:1}}};
  const bridge = new ClientCommandBridge();
  bridge.attack(before,'victoria-queen','invader');
  const {world} = resolveCommittedOrders(before,bridge.drainTactical());
  expect(world.heroes.victoria.level).toBe(2);
  expect(world.economy.crownPower.victoria).toBeGreaterThanOrEqual(25);
  expect(powerCard(world,'hold_the_crown',[]).reason).toBe('');
  expect(recruitCard(world,'pawn',[]).reason).toContain('army space');
  expect(recruitCard(world,'rook',[]).reason).toContain('4 nodes');
});

it('requires observation and range for a siege and opens the lane after three strikes',()=>{
  const w = createPhase6SkirmishWorld();
  const bridge = new ClientCommandBridge();
  const fort = 'obsidian-redoubt';
  bridge.siege(w,'victoria-rook-a',fort);
  expect(resolveCommittedOrders(w,bridge.drainTactical()).outcomes[0]?.status).toBe('REFUSED');
  const near = placeUnit(w,{id:'raider',kind:'rook',faction:'victoria',position:{x:23,y:15}});
  for(let n=0;n<3;n++) bridge.siege(near,'raider',fort);
  expect(fortificationsFor(resolveCommittedOrders(near,bridge.drainTactical()).world)[fort]).toBeUndefined();
});
