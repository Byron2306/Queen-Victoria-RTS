import {BattlefieldSceneController} from '../../src/client/phaser/battlefield-scene';
import {FixedTickRuntime} from '../../src/client/runtime/fixed-tick-runtime';
import {it,expect} from 'vitest';
import {beginChapter,wonChapter,type Campaign} from '../../src/client/session/campaign';
import {advance,depart} from '../../src/client/session/roads';
import {march,options} from '../../src/client/session/overworld';
import {crown} from '../../src/client/session/coronation';
import {arm,warDusk,siegeOrder} from '../../src/sim/war';
import {rules,type Difficulty} from '../../src/sim/difficulty';
import {projectedIncome} from '../../src/sim/economy';
import {planShadowTurn} from '../../src/sim/ai';
import {blockedGround} from '../../src/sim/terrain';
import {fortificationsFor} from '../../src/sim/fortifications';

function opening(difficulty:Difficulty) {
  const first=beginChapter();
  const world={...first.world,difficulty};
  return {...first,world,start:world};
}

it.each(['story','standard','veteran'] as const)('keeps %s through five kingdoms and the final siege',difficulty=>{
  let run:Campaign=opening(difficulty);
  for(const chapter of [0,1,3,4,2]) {
    if(chapter!==0) run=march(run,chapter,options(run,chapter)[0]!)!;
    run=depart(run);
    while(run.road) run=advance(run,run.road.step,0)!;
    run=JSON.parse(JSON.stringify(run));
    expect(run.start.difficulty).toBe(difficulty);
    expect(run.world.difficulty).toBe(difficulty);
    expect(run.world.council!.war!.next).toBe(rules(run.world).first);
    expect(wonChapter(chapter,run.world)).toBe(false);
    for(const u of Object.values(run.world.units)) expect(blockedGround(run.world,u.position),u.id).toBe(false);
    // Fixture the map objective, then use the actual siege orders and route gates.
    for(const n of Object.values(run.world.territory.nodes)) Object.assign(n,{owner:'victoria',contested:false});
    const war=run.world.council!.war!;
    if(run.chapter===4 && run.world.difficulty!=='story'){
      for(let dusk=1;dusk<=5;dusk++){
        if(dusk<5) expect(wonChapter(4,run.world)).toBe(false);
        run.world=warDusk(run.world,dusk);
      }
    }
    for(const gate of war.gates.slice(0,war.required)) {
      expect(wonChapter(chapter,run.world)).toBe(false);
      while(fortificationsFor(run.world)[gate]) {
        const w=siegeOrder(run.world,'bombard',gate)!;
        run.world={...w,turn:{...w.turn,round:w.turn.round+1}};
      }
    }
    expect(wonChapter(chapter,run.world)).toBe(true);
    expect(options(run,2)).toEqual([3,4].includes(chapter)?['siege']:[]);
  }
  expect(crown(run,'queen')?.crown?.ruler).toBe('Queen Victoria');
});

it('charges the correct order budget and includes stipends in projected income',()=>{
  const w=beginChapter().world;
  expect(rules(w).name).toBe('Standard');
  for(const difficulty of ['story','standard','veteran'] as const) {
    const field={...w,difficulty,turn:{...w.turn,phase:'shadow_command' as const}};
    expect(planShadowTurn(field)).toHaveLength(difficulty==='story'?3:4);
    for(const faction of ['victoria','obsidian'] as const)
      expect(projectedIncome(field,faction)-projectedIncome(w,faction)).toBe(Number(rules(field).bonus===faction));
  }
});

it('counts distinct, consecutive dusks and rewards breaking enemy control',()=>{
  const w=arm(opening('veteran').world,false);
  const nodes=Object.values(w.territory.nodes).slice(0,3);
  for(const n of nodes) Object.assign(n,{owner:'obsidian'});
  const first=warDusk(w,1);
  expect(warDusk(first,1)).toBe(first);
  const second=warDusk(first,2);
  expect(second.council!.war!.streak).toBe(2);
  const relieved=structuredClone(second);
  Object.assign(Object.values(relieved.territory.nodes)[0]!,{contested:true});
  expect(warDusk(relieved,3).council!.war!.streak).toBe(0);
  expect(warDusk(second,4).council!.war!.streak).toBe(1);
  expect(warDusk(second,3).match.victor).toBe('obsidian');
  expect(warDusk({...w,difficulty:'standard'},1)).toMatchObject({match:{status:'active'}});
  for(const n of Object.values(w.territory.nodes)) Object.assign(n,{owner:'obsidian'});
  const story={...w,difficulty:'story' as const};
  expect(warDusk(warDusk(warDusk(story,1),2),3).match.status).toBe('active');
});

it('breaks the Veteran Iron Crossing stalemate against an idle army',()=>{
  const base=beginChapter(1);
  let run=depart({...base,world:{...base.world,difficulty:'veteran'}});
  while(run.road) run=advance(run,run.road.step,0)!;
  let w=run.world;
  for(let round=1;round<=30&&w.match.status==='active';round++) {
    const battle=new BattlefieldSceneController(new FixedTickRuntime(w));
    battle.endTurn();
    w=warDusk(battle.world,round);
  }
  expect(w.match.victor).toBe('obsidian');
  expect(w.council?.war?.streak).toBe(3);
},30000);
