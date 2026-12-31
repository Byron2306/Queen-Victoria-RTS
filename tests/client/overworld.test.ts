import {it,expect} from 'vitest';
import {beginChapter,wonChapter,type Campaign} from '../../src/client/session/campaign';
import {options,standing,route,march,ending,frontiers} from '../../src/client/session/overworld';
import {proposals} from '../../src/sim/dynasty';
import {FixedTickRuntime} from '../../src/client/runtime/fixed-tick-runtime';
import {BattlefieldSceneController} from '../../src/client/phaser/battlefield-scene';
import {audience} from '../../src/sim/council';
import {blockedGround} from '../../src/sim/terrain';

function win(run:Campaign,...indices:number[]):Campaign {
  const world=structuredClone(run.world);
  Object.values(world.territory.nodes).forEach((n,i)=>{
    if(!indices.length||indices.includes(i)) Object.assign(n,{owner:'victoria',contested:false});
  });
  return {...run,world};
}
it('opens the siege after any two distinct passages and allows the third',()=>{
  const first=beginChapter();
  expect(march(first,1,'passage')).toBeNull();
  for(const a of frontiers) for(const b of frontiers) if(a!==b) {
    const one=win(march(win(first),a,'passage')!);
    expect(options(one,a)).toEqual([]);
    expect(options(one,2)).toEqual([]);
    const two=win(march(one,b,'passage')!);
    const last=march(two,2,'siege')!;
    expect(last.world.economy.crownPower.victoria).toBe(12);
    expect(options(win(last),frontiers.find(id=>id!==a&&id!==b)!)).toEqual([]);
    const three=win(march(two,frontiers.find(id=>id!==a&&id!==b)!,'passage')!);
    expect(ending(march(three,2,'siege')!)).toContain('Concord');
  }
});
it('honours old chapter saves and preserves routes through JSON checkpoints',()=>{
  expect(route(beginChapter(1)).map(m=>m.id)).toEqual([0,1]);
  expect(options(win(beginChapter(2)),3)).toEqual([]);
  const war=march(win(beginChapter()),3,'war')!;
  const reload:Campaign=JSON.parse(JSON.stringify(war));
  expect(standing(reload,'Sun Coast')).toBe('At war');
  expect(reload.world.units['obsidian-levy-3']?.kind).toBe('rook');
  expect(proposals(reload.world).some(o=>'realm' in o.action&&o.action.realm==='Sun Coast')).toBe(false);
  expect(options(win(reload),1)).toEqual(['accord','war']);
  expect(march(win(reload),1,'passage')).toBeNull();
  const accord=march(win(reload),1,'accord')!;
  expect(accord.start.economy.crownPower.victoria).toBe(6);
  expect(standing(accord,'Fjords')).toBe('Open border');
  const siege=march(win(accord),2,'siege')!;
  expect(siege.world.units['obsidian-levy-3']).toBeDefined();
  expect(siege.world.economy.crownPower).toEqual({victoria:11,obsidian:12});
});
it('enforces alliances, hostile declarations and closed borders',()=>{
  const run=win(beginChapter());
  const d=run.world.council!.dynasty!;
  d.spouse='Green March';d.treaty='Sun Coast';d.relations.Fjords=19;
  expect(options(run,4)).toEqual(['passage']);
  expect(march(run,4,'war')).toBeNull();
  expect(march(run,3,'passage')!.world.economy.crownPower.victoria).toBe(13);
  expect(standing(run,'Fjords')).toBe('War declared');
  expect(options(run,1)).toEqual(['war']);
});
it('requires the correct shore or the abbey evacuation chain',()=>{
  expect(wonChapter(3,win(beginChapter(3),0,2).world)).toBe(false);
  expect(wonChapter(3,win(beginChapter(3),1,2).world)).toBe(true);
  expect(wonChapter(4,win(beginChapter(4),1,2,3).world)).toBe(false);
  expect(wonChapter(4,win(beginChapter(4),2,3,4).world)).toBe(true);
});
it.each(frontiers)('advances a real battle with hostile levies in province %i',id=>{
  const w=march(win(beginChapter()),id,'war')!.world;
  for(const u of Object.values(w.units)) expect(blockedGround(w,u.position)).toBe(false);
  expect(audience(w)).toBeDefined();
  const c=new BattlefieldSceneController(new FixedTickRuntime(w));
  c.endTurn();
  expect(c.world.turn.round).toBe(2);
});
it('a hostile neighbour declares lasting war even before Victoria enters',()=>{
  const run=win(beginChapter());
  run.world.council!.dynasty!.relations.Fjords=30;
  const coast=march(run,3,'war')!;
  expect(standing(coast,'Fjords')).toBe('War declared');
  expect(proposals(coast.world).some(o=>'realm' in o.action&&o.action.realm==='Fjords')).toBe(false);
  expect(options(win(coast),1)).toEqual(['war']);
  expect(run.world.council?.dynasty?.relations.Fjords).toBe(30);
});
