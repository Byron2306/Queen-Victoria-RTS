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

it('uses all eight horse frames per stride and returns its hooves to the destination',()=>{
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
  expect([0,30,60,90,120,150,180,210].map(t=>pose(t).frame)).toEqual([8,9,10,11,12,13,14,15]);
  expect(pose(120).lift).toBeGreaterThan(0);
  expect(pose(240).lift).toBe(0);
  expect(pose(720).position).toEqual(tileCenter(dest,projection,'triptych-v2'));
});

it('uses the wounded gait at 35% health without changing the route or arrival time',()=>{
  const {before}=duel('pawn');
  const unit=before.units.v!;
  const destination={x:4,y:18};
  const playback=new OrderPlayback();
  playback.record(before,{...before,units:{...before.units,v:{...unit,position:destination}}},
    {kind:'move',destination,unitId:'v',faction:'victoria',orderId:'march',issuedRound:1,commandCost:1},[]);
  const frame=(hp:number)=>unitPose(unit,playback,projection,0,false,hp);
  playback.elapsed=90;
  expect(frame(21).frame).toBe(50);
  expect(frame(22).frame).toBe(10);
  expect(frame(21).lift).toBeLessThan(frame(22).lift);
  playback.elapsed=720;
  expect(frame(21).position).toEqual(frame(22).position);
  expect(frame(21).frame).toBe(30);
});

it('plays victory only for the winning side and replays it without changing health',()=>{
  const {before}=duel('queen');
  const playback=new OrderPlayback();
  playback.celebrate(before,'obsidian');
  const pose=(id:string)=>unitPose(before.units[id]!,playback,projection);
  playback.elapsed=1200;
  expect(pose('o').frame).toBe(47);
  expect(pose('v').frame).toBe(0);
  for(let i=0;i<3;i++) playback.advance(100);
  playback.replay();
  expect(pose('o').frame).toBe(40);
  expect(playback.world).toBe(before);
});

it('runs a full clash and collapse for each class without invalid atlas coordinates',()=>{
  for (const kind of ['king','queen','bishop','knight','rook','pawn'] as const) {
    const before=duel(kind).playback.cue!.before;
    const playback=new OrderPlayback();
    const units={...before.units};
    delete units.o;
    playback.record(before,{...before,units},
      {kind:'attack',unitId:'v',targetUnitId:'o',faction:'victoria',orderId:'kill',issuedRound:1,commandCost:1},
      [{type:'unit.damaged',tick:0,unitId:'o',damage:9,healthBefore:9,healthAfter:0}]);
    const frames=new Set<number>();
    const fallen=new Set<number>();
    for (let ms=0;ms<1550;ms+=10) {
      playback.elapsed=ms;
      frames.add(unitPose(before.units.v!,playback,projection).frame);
      fallen.add(unitPose(before.units.o!,playback,projection).frame);
    }
    for(let i=0;i<8;i++){
      expect(frames.has(16+i),kind+" strike "+i+" "+[...frames]).toBe(true);
      expect(fallen.has(32+i),kind+" fall "+i+" "+[...fallen]).toBe(true);
      expect(frames.has(40+i),kind+" salute "+i+" "+[...frames]).toBe(true);
    }
  }
});
