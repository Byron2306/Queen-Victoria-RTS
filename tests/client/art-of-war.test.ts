import { it, expect } from 'vitest';
import { BattlefieldSceneController } from '../../src/client/phaser/battlefield-scene';
import { plannedCompany } from '../../src/client/hud/war-council';
import { colours, danger, impactLabel, strikePreview } from '../../src/client/render/art-of-war';
import { createInitialIntelligenceState, refreshAllIntelligence } from '../../src/sim/intelligence';
import { placeUnit } from '../../src/sim/world';

const rook='victoria-rook-a';
function setup(){
  const c=new BattlefieldSceneController();
  c.runtime.world=refreshAllIntelligence(placeUnit(c.world,{
    id:'raid',kind:'pawn',faction:'obsidian',position:{x:5,y:13}
  }));
  return c;
}

it('subtracts queued strikes before predicting the next hit without changing live health',()=>{
  const c=setup(),w=c.world,orders=c.runtime.commands;
  const hp=w.combat.raid!.health;
  for(let i=0;i<2;i++){
    const plan=plannedCompany(w,orders.peekTactical());
    const hit=strikePreview(plan,rook,'raid')!;
    expect(hit.damage).toBeGreaterThan(0);
    orders.attack(w,rook,'raid');
    const result=plannedCompany(w,orders.peekTactical());
    expect(result.combat.raid?.health??0).toBe(hit.left);
    expect(w.combat.raid!.health).toBe(hp);
  }
});

it('withholds range warnings and target forecasts without sight',()=>{
  const w=setup().world;
  expect(danger(w,rook).map(u=>u.id)).toContain('raid');
  const blind={...w,intelligence:createInitialIntelligenceState('triptych-v2')};
  expect(danger(blind,rook)).toEqual([]);
  expect(strikePreview(plannedCompany(blind,[]),rook,'raid')).toBeUndefined();
});

it('distinguishes nearby protection from end-of-round losses',()=>{
  const w=setup().world;
  const friend='victoria-pawn-a';
  const before={...w,brotherhood:{records:{[rook]:{morale:91,bond:4,friend}},down:{}}};
  expect(colours(before,rook)).toMatchObject({friend,mood:'Inspired'});
  const hit={target:rook,damage:4,before,after:before,duration:1000,impact:500,label:''};
  expect(impactLabel(hit)).toBe('−4 HP');
  expect(impactLabel({...hit,faction:'obsidian'})).toContain('PROTECTED');
});
