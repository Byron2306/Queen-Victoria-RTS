import { expect, it, vi } from 'vitest';
import { CueSounds, soundTrack } from '../../src/client/render/battle-effects';
import { fieldAudio } from '../../src/client/render/field-audio';
import { createPhase6SkirmishWorld } from '../../src/client/session/skirmish';
import { BattlefieldSceneController } from '../../src/client/phaser/battlefield-scene';

it('plays pairs of hoofbeats once per stride and repeats only foley in replay',()=>{
  const before = createPhase6SkirmishWorld();
  const actor = Object.values(before.units).find(u=>u.kind==='knight' && u.faction==='victoria')!.id;
  const cue = {before,after:before,actor,faction:'victoria',action:'move',duration:770,impact:720,label:''} as const;
  const play = vi.spyOn(fieldAudio,'play').mockResolvedValue();
  const say = vi.spyOn(fieldAudio,'troop').mockImplementation(()=>{});
  try {
    const track = new CueSounds();
    for (const replay of [false,true]) {
      track.begin(cue,replay);
      for (const ms of [0,0,180,320,320,520,710]) track.tick(ms);
    }
    expect(play.mock.calls.map(b=>b[0])).toEqual(Array(12).fill('hoof'));
    expect(say).toHaveBeenCalledTimes(1);
    expect(say.mock.calls[0]?.[0]).toMatchObject({take:2,soldier:{id:actor}});
    expect(soundTrack({...cue,action:'attack'}).beats.at(-1)).toMatchObject({at:720,sound:'clang'});
  } finally { vi.restoreAllMocks(); }
});

it('marks the banner at deployment and again when polarity flips',()=>{
  const c = new BattlefieldSceneController();
  const cell = {x:6,y:14};
  c.runtime.commands.deployBanner(c.world,'victoria',cell);
  c.endTurn();
  expect(c.playback.cue).toMatchObject({action:'deploy_banner',highlight:[cell]});
  const drain = ()=>{ while(c.playback.cue) c.update(100); };
  drain();
  c.endTurn();
  while(c.playback.cue && !c.playback.cue.summary) c.update(100);
  expect(c.playback.cue?.banners).toMatchObject([cell]);
});
