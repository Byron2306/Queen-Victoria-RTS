import {it,expect} from 'vitest';
import {pinchDelta} from '../../src/client/input/gestures';
import {createBattlefieldSceneRuntime,BATTLEFIELD_PROJECTION} from '../../src/client/phaser/scene-rendering';
import {createPhase6SkirmishWorld} from '../../src/client/session/skirmish';
import {applyBattlefieldHudLayout} from '../../src/client/hud/responsive-layout';

it('keeps the map point under moving fingers at the clamped zoom',()=>{
  const camera={panX:28,panY:-13,zoom:1.6};
  const anchor={x:90,y:-48},next={x:64,y:50};
  const delta=pinchDelta(camera,2.4,anchor,next);
  expect((anchor.x-camera.panX)*1.5+camera.panX+delta.x).toBeCloseTo(next.x);
  expect((anchor.y-camera.panY)*1.5+camera.panY+delta.y).toBeCloseTo(next.y);
});

it('reuses the idle frame and refreshes for selection, camera, side and simulation changes',()=>{
  const w=createPhase6SkirmishWorld();
  const render=createBattlefieldSceneRuntime;
  const first=render(w,null);
  expect(render(w,null,structuredClone(BATTLEFIELD_PROJECTION))).toBe(first);
  const selected=render(w,'victoria-queen');
  expect(selected).not.toBe(first);
  const view={...BATTLEFIELD_PROJECTION,topLeft:{x:1203,y:180}};
  const panned=render(w,'victoria-queen',view);
  expect(panned).not.toBe(selected);
  const enemy=render(w,'victoria-queen',view,'obsidian');
  expect(enemy).not.toBe(panned);
  expect(render({...w,tick:w.tick+1},'victoria-queen',view,'obsidian')).not.toBe(enemy);
});

it.each([320,360,390,430,540])('keeps the command row usable at width %i',width=>{
  class Control {
    x=0;y=0;width=0;height=0;
    setPosition(x:number,y:number){this.x=x;this.y=y;}
    setFixedSize(width:number,height:number){Object.assign(this,{width,height});}
  }
  const controls=[new Control(),new Control(),new Control(),new Control()];
  const [zoomOut,zoomIn,cancelLast,commitOrders]=controls;
  applyBattlefieldHudLayout({scale:{width,height:780},hudText:{zoomOut,zoomIn,cancelLast,commitOrders}});
  let edge=0;
  for(const c of controls){
    expect(c.width).toBeGreaterThanOrEqual(40);
    expect(c.x-c.width/2).toBeGreaterThanOrEqual(edge);
    expect(c.y+c.height/2).toBeLessThanOrEqual(780);
    edge=c.x+c.width/2;
  }
  expect(edge).toBeLessThanOrEqual(width);
});
