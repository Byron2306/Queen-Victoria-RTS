import { expect, it } from 'vitest';
import { BattlefieldSceneController } from '../../src/client/phaser/battlefield-scene';
import { supplyRoute } from '../../src/client/render/supply-route';
import { createPhase6SkirmishWorld } from '../../src/client/session/skirmish';
import { planShadowTurn, shadowDoctrine } from '../../src/sim/ai';
import { capacityUsage, commandCapacity, projectedIncome, applyCrownIncome } from '../../src/sim/economy';
import { queueRecruitment } from '../../src/sim/production';
import { createFactionPlanningWorld } from '../../src/sim/intelligence-view';
import { resolveCommittedOrders } from '../../src/sim/resolve-orders';
import { treasury } from '../../src/client/hud/field-guide';

it('funds one immediate pawn on both sides and counts ready reserves',()=>{
  const c = new BattlefieldSceneController();
  for (const faction of ['victoria','obsidian'] as const) {
    expect(commandCapacity(c.world,faction)).toBe(8);
    expect(capacityUsage(c.world,faction)).toBe(7);
    expect(c.world.economy.crownPower[faction]).toBe(10);
  }
  const result = queueRecruitment(c.world,{type:'recruit',faction:'victoria',unitKind:'pawn',sequence:0,issuedTick:0});
  expect(result.receipt.accepted).toBe(true);
  c.runtime.world = result.state;
  c.endTurn();
  expect(c.world.production.ready.victoria).toHaveLength(1);
  expect(capacityUsage(c.world,'victoria')).toBe(8);
  expect(c.playback.ledger).toEqual(['pawn −10']);
  expect(c.world.economy.crownPower.victoria).toBe(0);
});

it('replays at three speeds without reissuing orders, spending again or mutating the next turn',()=>{
  const c = new BattlefieldSceneController();
  c.runtime.commands.heroAbility(c.world,'victoria','victoria-queen','royal_decree');
  expect(treasury(c.world,[],c.runtime.commands.peekTactical()).lines.join(' ')).toContain('9 available');
  c.endTurn();
  const state = c.world;
  expect(state.economy.crownPower.victoria).toBe(9);
  while(c.playback.cue) c.update(100);
  c.runtime.commands.move(state,'victoria-rook-a',{x:4,y:14});
  const orders = [...c.runtime.commands.peekTactical()];
  expect(orders).toHaveLength(1);
  for (const speed of [2,.5,1]) {
    c.playback.cycleSpeed();
    c.playback.replay();
    expect(c.displayWorld.economy.crownPower.victoria).toBe(10);
    c.update(100);
    expect(c.playback.elapsed).toBe(100*speed);
    c.endTurn();
    while(c.playback.cue) c.update(100);
    expect(c.world).toBe(state);
    expect(c.runtime.commands.peekTactical()).toEqual(orders);
    expect(c.playback.ledger).toEqual(['Power −1']);
  }
});

it('forecasts actual beacon payouts and traces a continuous friendly route',()=>{
  const w = createPhase6SkirmishWorld();
  const nodes = Object.fromEntries(Object.entries(w.territory.nodes).map(([id,n])=>[id,{...n,owner:'victoria' as const}]));
  const held = {...w,territory:{...w.territory,nodes}};
  expect(projectedIncome(held,'victoria')).toBeGreaterThan(0);
  expect(applyCrownIncome(held).state.economy.crownPower.victoria).toBe(10+projectedIncome(held,'victoria'));
  const route = supplyRoute(w,'victoria-rook-a');
  expect(route[0]?.x).toBe(0);
  expect(route.at(-1)).toEqual(w.units['victoria-rook-a']!.position);
  expect(supplyRoute(w,'obsidian-rook-a')).toEqual([]);
  for (const [i,p] of route.entries()) if (i) {
    const last = route[i-1]!;
    expect(Math.abs(p.x-last.x)+Math.abs(p.y-last.y)).toBe(1);
  }
});

it('plans rival openings through legal tactical orders and adapts to the projected economy',()=>{
  const base = createPhase6SkirmishWorld();
  for (const profile of ['architect','conqueror','economist','strategist','executioner'] as const) {
    const w = {...base,turn:{...base.turn,phase:'shadow_command' as const},
      ai:{...base.ai,obsidian:{...base.ai.obsidian,profile}}};
    const orders = planShadowTurn(w);
    expect(orders.length).toBeLessThanOrEqual(4);
    if (profile!=='executioner') {
      expect(orders[0]?.kind).toBe(profile==='architect'?'build_fortification':'annex_tile');
      expect(resolveCommittedOrders(w,orders).outcomes[0]?.status).toBe('RESOLVED');
    }
    if (profile==='strategist') {
      const view = createFactionPlanningWorld(w,'obsidian');
      expect(shadowDoctrine(view)).toBe('conqueror');
      expect(shadowDoctrine({...view,economy:{crownPower:{victoria:10,obsidian:0}}})).toBe('economist');
    }
  }
});
