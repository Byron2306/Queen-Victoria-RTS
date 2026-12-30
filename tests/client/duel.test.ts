import { expect,it } from 'vitest';
import { unitPose } from '../../src/client/render/unit-pose';
import { tileCenter } from '../../src/client/board/projection';
import { createResponsiveBattlefieldLayout } from '../../src/client/render/responsive-battlefield';
import { createWorld } from '../../src/sim';
import { OrderPlayback } from '../../src/client/render/order-playback';
import { resolveCommittedOrders } from '../../src/sim/resolve-orders';
import { soundTrack } from '../../src/client/render/battle-effects';
import type { UnitKind } from '../../src/sim/types';

const {projection}=createResponsiveBattlefieldLayout(915,412);
function duel(kind:UnitKind) {
  const before=createWorld([
    {id:'v',faction:'victoria',kind,position:{x:4,y:19}},
    {id:'scout',faction:'victoria',kind:'rook',position:{x:5,y:18}},
    {id:'o',faction:'obsidian',kind:'pawn',position:{x:5,y:19}},
  ],{topologyId:'triptych-v2'});
  const playback=new OrderPlayback();
  const result=resolveCommittedOrders(before,[{kind:'attack',orderId:'hit',unitId:'v',
    targetUnitId:'o',issuedRound:1,faction:'victoria',commandCost:1}],playback.record);
  if (!playback.cue) throw new Error(JSON.stringify(result.outcomes));
  const pose=(id:string,ms:number)=>{
    playback.elapsed=ms;
    return unitPose(before.units[id]!,playback,projection);
  };
  return {playback,pose,before};
}

it('keeps the vertical lance charge clear of the defender and recoils only after contact',()=>{
  const {playback,pose,before}=duel('knight');
  const impact=playback.cue!.impact;
  const a=tileCenter(before.units.v!.position,projection,'triptych-v2');
  const b=tileCenter(before.units.o!.position,projection,'triptych-v2');
  const charge=pose('v',impact);
  expect(charge.position!.y).toBeGreaterThan(a.y);
  expect(charge.position!.y).toBeLessThan(a.y+(b.y-a.y)*.55);
  expect(pose('o',impact-1).flash).toBe(0);
  expect(pose('o',impact).flash).toBe(1);
  expect(pose('o',impact+95).position!.y).toBeGreaterThan(b.y);
  expect(pose('v',impact+400).position).toEqual(a);
  expect(pose('v',impact)).toEqual(charge);
});

it('synchronizes rook recoil with launch and lands the hit on the clang',()=>{
  const {playback,pose,before}=duel('rook');
  const cue=playback.cue!;
  const launch=soundTrack(cue).beats.find(b=>b.sound==='hammer')!;
  expect(launch.at).toBe(cue.impact-400);
  const a=tileCenter(before.units.v!.position,projection,'triptych-v2');
  expect(pose('v',launch.at+120).position!.x).not.toBeCloseTo(a.x);
  expect(pose('v',cue.impact).position).toEqual(a);
  expect(soundTrack(cue).beats.find(b=>b.sound==='clang')?.at).toBe(cue.impact);
});

it('uses all four horse frames per stride and returns its hooves to the destination',()=>{
  const {before}=duel('knight');
  const unit=before.units.v!;
  const dest={x:6,y:18};
  const playback=new OrderPlayback();
  playback.record(before,{...before,units:{...before.units,v:{...unit,position:dest}}},
    {kind:'move',destination:dest,unitId:'v',faction:'victoria',orderId:'ride',issuedRound:1,commandCost:1},[]);
  const pose=(ms:number)=>{
    playback.elapsed=ms;
    return unitPose(unit,playback,projection);
  };
  expect([0,60,120,180].map(t=>pose(t).frame)).toEqual([8,9,10,11]);
  expect(pose(120).lift).toBeGreaterThan(0);
  expect(pose(240).lift).toBe(0);
  expect(pose(720).position).toEqual(tileCenter(dest,projection,'triptych-v2'));
});
