import { expect, it } from 'vitest';
import { BattleStory, speaker } from '../../src/client/render/royal-dialogue';
import { createPhase6SkirmishWorld } from '../../src/client/session/skirmish';
import type { Cue } from '../../src/client/render/order-playback';

const before = createPhase6SkirmishWorld();
const cue:Cue = {before,after:before,impact:300,duration:980,label:'',action:'deploy_banner',faction:'victoria'};

it('includes both speakers in every opening',()=>{
  for (const chapter of [undefined,0,1,2])
    expect(new Set(new BattleStory(chapter).intro().map(speaker))).toEqual(new Set(['Victoria','Shadow King']));
});

it('reacts to a first royal banner, ignoring replay and enemy orders',()=>{
  const story = new BattleStory(1);
  expect(story.react(cue,true)).toEqual([]);
  expect(story.react({...cue,faction:'obsidian'},false)).toEqual([]);
  expect(story.react(cue,false)).toEqual(['flags','roads']);
  expect(story.react(cue,false)).toEqual([]);
});

it('tells the rescue once on both the beacon and direct victory routes',()=>{
  const story = new BattleStory(2);
  const after = structuredClone(before);
  const node = Object.values(after.territory.nodes)[0]!;
  const owned = {...after,territory:{...after.territory,nodes:{...after.territory.nodes,[node.id]:{...node,owner:'victoria' as const}}}};
  const summary:Cue = {before,after:owned,summary:true,duration:1100,impact:0,label:''};
  expect(story.react(summary,true)).toEqual([]);
  expect(story.react(summary,false)).toEqual(['third','escape']);
  expect(story.react(summary,false)).toEqual([]);
  expect(story.outcome(true)).toEqual(['key','eyes','home']);
  expect(new BattleStory(2).outcome(true)).toEqual(['third','escape','key','eyes','home']);
  expect(story.outcome(false)).toEqual(['returning']);
});
