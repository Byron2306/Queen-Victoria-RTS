import {expect,it,vi} from 'vitest';
import {beginChapter,readCampaign,type Campaign} from '../../src/client/session/campaign';
import {advance,depart,encounter,questText,resolveQuest,roadEpilogue,tales} from '../../src/client/session/roads';
import {march} from '../../src/client/session/overworld';
import {morale} from '../../src/sim/spirit';
import {FixedTickRuntime} from '../../src/client/runtime/fixed-tick-runtime';
import {BattlefieldSceneController} from '../../src/client/phaser/battlefield-scene';

const choose=(run:Campaign,label:string)=>{
  const i=encounter(run).choices.findIndex(c=>c.label===label);
  expect(i).toBeGreaterThanOrEqual(0);
  return advance(run,run.road!.step,i)!;
};
const kit='victoria-pawn-a';
const ride=(run:Campaign,...actions:string[])=>actions.reduce(choose,depart(run));
function hold(run:Campaign,...indices:number[]) {
  const world=structuredClone(run.world);
  Object.values(world.territory.nodes).forEach((n,i)=>{
    if(indices.includes(i)) Object.assign(n,{owner:'victoria',contested:false});
  });
  return {...run,world};
}
it('saves the escort at the ambush and settles the cargo exactly once',()=>{
  const run=ride(beginChapter(),'Give your word','Escort the wagons');
  vi.stubGlobal('localStorage',{getItem:()=>JSON.stringify(run)});
  try {
    const saved=readCampaign()!;
    expect(saved.road).toEqual(run.road);
    expect(advance(saved,1,0)).toBeNull();
    const battle=ride(saved,'Flank the archers','Search the ruins','Enter battle');
    expect(battle.world.economy.crownPower).toEqual({victoria:17,obsidian:7});
    expect(battle.world).toBe(battle.start);
    expect(battle.company[kit]?.memories.at(-1)).toContain('wagons');
    expect(advance(battle,4,0)).toBeNull();
    expect(depart(battle)).toBe(battle);
    expect(run.world.economy.crownPower.victoria).toBe(9);
  } finally {vi.unstubAllGlobals();}
});
it('gives up the fee if the carts are abandoned and bypasses undiscovered sites',()=>{
  const r=ride(beginChapter(),'Keep marching','Escort the wagons','Abandon the carts','Enter battle');
  expect(r.world.economy.crownPower.victoria).toBe(12);
  expect(morale(r.world,kit)).toBe(60);
  expect(r.world.council?.quest).toBeUndefined();
});
it('blocks unaffordable purchases and heals without mutating the prior snapshot',()=>{
  const start=beginChapter();
  start.world.brotherhood!.records[kit]={wound:'ribs'};
  const r=ride(start,'Give your word');
  const healed=choose(r,'Hire a surgeon');
  expect(healed.world.brotherhood?.records[kit]?.wound).toBeUndefined();
  expect(start.world.brotherhood?.records[kit]?.wound).toBe('ribs');
  const empty={...r,world:{...r.world,economy:{crownPower:{victoria:0,obsidian:0}}}};
  expect(advance(empty,1,0)).toBeNull();
  expect(choose(empty,'Share supper').road?.step).toBe(2);
});
it.each([0,1,2,3,4])('supports an ambush and a unique quest in kingdom %i',id=>{
  const r=ride(beginChapter(id),'Give your word','Share supper','Hold the line','Light a vigil','Enter battle');
  const enemy=r.world.units['obsidian-ambush-'+id]!;
  expect(enemy.kind).toBe(id===2?'knight':'pawn');
  const c=new BattlefieldSceneController(new FixedTickRuntime(r.world));
  c.endTurn();
  expect(c.world.turn.round).toBe(2);
  expect(questText(r.world)[0]).toContain(tales[id]!.name);
  expect(resolveQuest(r.world,false)).toBe(r.world);
  expect(resolveQuest(r.world,true).council?.quest?.status).toBe('missed');
  const held=hold(r,...[[2],[0],[0,1],[2,3],[4,6]][id]!).world;
  const done=resolveQuest(held,false);
  expect(done.council?.quest?.status).toBe('fulfilled');
  expect(done.economy.crownPower.victoria).toBe(held.economy.crownPower.victoria+4);
  expect(resolveQuest(done,true)).toBe(done);
});
it('keeps discoveries and fulfilled promises through different kingdoms',()=>{
  let run=beginChapter();
  for(const id of [0,3,4]) {
    if(id) run=march(run,id,'passage')!;
    const arrival=ride(run,'Give your word','Escort the wagons','Flank the archers','Search the ruins','Enter battle');
    if(id===4) arrival.world.council!.war!.evacuated=5;
    run={...arrival,world:resolveQuest(hold(arrival,0,1,2,3,4,5,6,7).world,true)};
  }
  expect(roadEpilogue(run.world)).toHaveLength(3);
  expect(depart(march(run,2,'siege')!).road?.from).toBe(4);
});
it('keeps the arrival snapshot free of later rewards on a retry',()=>{
  const arrived=ride(beginChapter(),'Give your word','Escort the wagons','Flank the archers','Search the ruins','Enter battle');
  const rewarded=resolveQuest(hold(arrived,2).world,false);
  expect(rewarded.economy.crownPower.victoria).toBe(21);
  expect(arrived.start.economy.crownPower.victoria).toBe(17);
  expect(arrived.start.council?.quest?.status).toBe('open');
  expect(arrived.openingCompany[kit]?.memories).toHaveLength(1);
  expect(arrived.start.council?.history.filter(e=>e.ruling==='Enter battle')).toHaveLength(1);
});
