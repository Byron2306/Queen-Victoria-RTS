import {expect,it} from 'vitest';
import {counsel,lessons} from '../../src/client/hud/first-command';
import {beginChapter,campaign,wonChapter} from '../../src/client/session/campaign';
import {createRoyalBattlefieldSceneClass} from '../../src/client/phaser/royal-battlefield-scene';

it('teaches a legal six-round opening, including a paid recruit, earned Crown and a real attack',()=>{
  const Scene=createRoyalBattlefieldSceneClass(class {constructor(_?:unknown){}});
  const s=new Scene() as any;
  const c=s.controller;
  const run=beginChapter();
  c.runtime.world=run.world;
  s.company=run.company;
  s.royalGuideInstruction={setText:()=>{}};
  for(const k of ['refreshHudText','refreshRoyalGuidance','redrawRoyalMoveMarkers','redrawStrategicOverlay','refreshStrategicControls','selectUnit'])s[k]=()=>{};
  const steps=lessons(c,{
    select:id=>s.selectUnit(id),
    recruit:()=>s.recruitOrPromote('pawn'),
    deploy:p=>{s.mode='ready';s.targetAction(p)},
    power:()=>s.queueVictoriaAbility('royal_decree'),
    commit:()=>c.endTurn(),
  });
  for(const build of steps){
    const step=build();
    if(step.title==='Beacon secured'){
      expect(wonChapter(0,c.world)).toBe(true);
      expect(c.world.economy.crownPower.victoria).toBe(1);
    }
    expect(step.act(),step.title).toBe(true);
    while(c.playback.cue)c.playback.advance(100);
    if(step.title==='A new recruit'){
      expect(c.world.economy.crownPower.victoria).toBe(0);
      expect(counsel(c.world,0)).toContain('Recruitment');
    }
  }
  expect(c.world.turn.round).toBe(7);
  expect(c.world.units['unit:victoria-recruit-1']).toBeTruthy();
  expect(c.world.heroes.victoria.abilities.royal_decree.cooldownTicksRemaining).toBe(5);
  expect(c.world.combat['training-raider'].health).toBeLessThan(60);
  expect(campaign).toBeNull();
},30000);
