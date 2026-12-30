import { expect,it } from 'vitest';
import { forecast } from '../../src/client/hud/war-council';
import { BattlefieldSceneController } from '../../src/client/phaser/battlefield-scene';
import { placeUnit } from '../../src/sim/world';
import { refreshAllIntelligence } from '../../src/sim/intelligence';

function setup() {
  const c=new BattlefieldSceneController();
  const w=placeUnit(c.world,{id:'raid',kind:'pawn',faction:'obsidian',position:{x:5,y:13}});
  c.runtime.world=refreshAllIntelligence({...w,combat:{...w.combat,raid:{...w.combat.raid!,health:1}}});
  return c;
}

it('projects ordered attacks without mutating the world or taking rewards',()=>{
  const c=setup();
  const orders=c.runtime.commands;
  const before=structuredClone(c.world);
  expect(forecast(c.world,[]).threats.map(t=>t.unit.id)).toContain('victoria-rook-a');
  orders.attack(c.world,'victoria-rook-a','raid');
  orders.attack(c.world,'victoria-queen','raid');
  const predicted=forecast(c.world,orders.peekTactical());
  expect(predicted.rows[0]?.detail).toContain('Lethal');
  expect(predicted.rows[0]?.detail).toContain('+5 Crown');
  expect(predicted.rows[1]?.ok).toBe(false);
  expect(predicted.threats).toHaveLength(0);
  expect(c.world).toEqual(before);
  expect(orders.peekTactical()).toHaveLength(2);
  c.endTurn();
  expect(c.playback.report).toContain('Order 2 · target missing');
  expect(c.world.economy.crownPower.victoria).toBe(15);
});

it('reorders by stable ID and drops attached support when its strike is removed',()=>{
  const c=setup();
  const q=c.runtime.commands;
  q.attack(c.world,'victoria-rook-a','raid');
  const root=q.peekTactical()[0]!.orderId;
  q.reinforce(c.world,'victoria-queen','victoria-rook-a',root);
  q.move(c.world,'victoria-pawn-a',{x:7,y:15});
  const last=q.peekTactical()[2]!.orderId;
  expect(q.shiftTactical(root,-1)).toBe(false);
  expect(q.shiftTactical(last,-1)).toBe(true);
  expect(q.peekTactical()[1]?.orderId).toBe(last);
  q.cancelTactical(root);
  expect(q.peekTactical().map(o=>o.orderId)).toEqual([last]);
});

it('keeps unseen enemy placements out of risk and damage estimates',()=>{
  const c=setup();
  c.runtime.commands.attack(c.world,'victoria-rook-a','raid');
  const orders=c.runtime.commands.peekTactical();
  const hidden=placeUnit(c.world,{id:'unseen',kind:'rook',faction:'obsidian',position:{x:9,y:13}});
  expect(forecast(hidden,orders)).toEqual(forecast(c.world,orders));
});

it('warns when a single visible hit could kill a wounded soldier',()=>{
  const {world}=setup();
  const id='victoria-rook-a';
  const wounded={...world,combat:{...world.combat,[id]:{...world.combat[id]!,health:1}}};
  expect(forecast(wounded,[]).threats.find(t=>t.unit.id===id)?.lethal).toBe(true);
});
