import { describe, expect, it } from 'vitest';
import { createBattlefieldSceneClass } from '../../src/client/phaser/phaser-scene';
import { BattlefieldSceneController } from '../../src/client/phaser/battlefield-scene';
import { BATTLEFIELD_PROJECTION } from '../../src/client/phaser/scene-rendering';
import { unitPose } from '../../src/client/render/unit-pose';
import { OrderPlayback } from '../../src/client/render/order-playback';
import { createWorld } from '../../src/sim';
import { resolveCommittedOrders } from '../../src/sim/resolve-orders';

describe('animated battlefield', () => {
  it('loads the twelve miniature sheets and the feature sprite sheets without requesting nonexistent loose walk files', () => {
    const sheets: string[] = [];
    const Scene = createBattlefieldSceneClass(class {
      load = {
        spritesheet(key:string, url:string, size:unknown) {
          expect(url).toContain(key + '.webp');
          const span=key==='features'?96:key==='regalia'?112:128;
          expect(size).toEqual(key==='court'?{frameWidth:512,frameHeight:152}:{frameWidth:span,frameHeight:span});
          sheets.push(key);
        },
        image(_key:string,url:string) { expect(url).not.toContain('victoria-walk'); },
      };
    });
    new Scene().preload();
    expect(new Set(sheets).size).toBe(15); expect(sheets).toEqual(expect.arrayContaining(['court','regalia'])); expect(sheets).toContain('obsidian-knight');
  });

  it('keeps a committed walk in progress and ignores double commits until playback ends', () => {
    const controller = new BattlefieldSceneController();
    const queen = controller.world.units['victoria-queen']!;
    controller.runtime.commands.move(controller.world, queen.id, {x:5,y:16});
    controller.endTurn();
    const result = controller.world;
    controller.endTurn();
    expect(controller.world).toBe(result);
    expect(controller.displayWorld.units[queen.id]?.position).toEqual(queen.position);
    const frames = new Set<number>();
    for (let i=0;i<7;i++) {
      controller.update(100);
      frames.add(unitPose(queen,controller.playback,BATTLEFIELD_PROJECTION).frame);
    }
    expect(frames.size).toBe(7);
    controller.update(100);
    expect(controller.playback.cue?.label).toBe('Shadow turn');
    for (let i=0;i<200;i++) controller.update(100);
    expect(controller.displayWorld).toBe(result);
    expect(unitPose(queen,controller.playback,BATTLEFIELD_PROJECTION).frame).toBe(0);
  });

  it('delays Shadow damage to contact and keeps a fallen unit until the last frame', () => {
    const base = createWorld([
      {id:'v',faction:'victoria',kind:'pawn',position:{x:6,y:16}},
      {id:'o',faction:'obsidian',kind:'pawn',position:{x:7,y:16}},
    ],{topologyId:'triptych-v2'});
    const before = {...base,combat:{...base.combat,v:{...base.combat.v!,health:1}}};
    const playback = new OrderPlayback();
    const result = resolveCommittedOrders(before,[{kind:'attack',orderId:'hit',unitId:'o',
      targetUnitId:'v',issuedRound:1,faction:'obsidian',commandCost:1}],playback.record);
    expect(result.world.units.v).toBeUndefined();
    expect(playback.cue?.actor).toBe('o');
    for(let i=0;i<8;i++) playback.advance(100);
    expect(playback.world?.combat.v?.health).toBe(1);
    playback.advance(50);
    expect(playback.world?.combat.v?.health).toBe(0);
    expect(unitPose(before.units.v!,playback,BATTLEFIELD_PROJECTION).frame).toBe(32);
    for(let i=0;i<3;i++) playback.advance(100);
    expect(unitPose(before.units.v!,playback,BATTLEFIELD_PROJECTION).frame).toBe(36);
    for(let i=0;i<5;i++) playback.advance(100);
    expect(playback.cue).toBeUndefined();
  });

  it('keeps all twelve faction and piece combinations distinct', () => {
    const poses = new Set<string>();
    for(const faction of ['victoria','obsidian'] as const)
      for(const kind of ['pawn','knight','bishop','rook','king','queen'] as const) {
        const p = unitPose({id:'test',kind,faction,position:{x:0,y:0}},new OrderPlayback(),BATTLEFIELD_PROJECTION);
        poses.add(p.sheet + p.frame);
      }
    expect(poses.size).toBe(12);
  });
});

import { createTriptychBattlefieldSceneClass } from '../../src/client/phaser/triptych-battlefield-scene';
import { createResponsiveBattlefieldLayout } from '../../src/client/render/responsive-battlefield';
import { tilePolygon, screenToBoardCell, type ScreenPoint } from '../../src/client/board/projection';
import { topologyForWorld } from '../../src/sim/territory';
import { setBattlefieldCameraState, resetBattlefieldCamera } from '../../src/client/camera/battlefield-camera-store';

it('draws exactly the playable cells at the same corners used by selection and picking', () => {
  const polygons: ScreenPoint[][] = [];
  class Base {
    scale = {width:844,height:390};
    add = {graphics: () => ({
      setDepth(){return this;},clear(){polygons.length=0;},fillStyle(){},lineStyle(){},lineBetween(){},
      strokePoints(){},fillPoints(points:ScreenPoint[]){polygons.push(points);},
    })};
  }
  const Scene = createTriptychBattlefieldSceneClass(Base);
  const scene = new Scene() as any;
  const cells = topologyForWorld(scene.controller.world).allPlayableCells();
  try {
    for(const zoom of [1,1.6]) {
      setBattlefieldCameraState({zoom,panX:45,panY:-34});
      scene.drawFloor();
      const {projection} = createResponsiveBattlefieldLayout(844,390);
      expect(polygons).toHaveLength(cells.length);
      cells.forEach((cell,i)=>{
        const points = polygons[i]!;
        expect(points).toEqual(tilePolygon(cell,projection,'triptych-v2'));
        const center = points.reduce((a,p)=>({x:a.x+p.x/4,y:a.y+p.y/4}),{x:0,y:0});
        expect(screenToBoardCell(center,projection,'triptych-v2')).toEqual(cell);
      });
    }
  } finally { resetBattlefieldCamera(); }
});
