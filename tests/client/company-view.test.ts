import {afterEach,expect,it} from 'vitest';
import {frameCompany} from '../../src/client/camera/company-view';
import {getBattlefieldCameraState,resetBattlefieldCamera,setBattlefieldCameraState} from '../../src/client/camera/battlefield-camera-store';
import {createResponsiveBattlefieldLayout} from '../../src/client/render/responsive-battlefield';
import {tileCenter} from '../../src/client/board/projection';

afterEach(()=>{ resetBattlefieldCamera(); });
const home={x:6,y:16};
const phone={width:568,height:320},desktop={width:1366,height:768};
for(const [width,height] of [[568,320],[667,375],[844,390],[915,412],[1366,768],[1920,1080]] as const){
  it('keeps the monarchs between the rails at '+width+'×'+height,()=>{
    frameCompany({width,height},undefined,home);
    const {projection,board,hud}=createResponsiveBattlefieldLayout(width,height);
    const queen=tileCenter(home,projection,'triptych-v2');
    const king=tileCenter({x:2,y:16},projection,'triptych-v2');
    expect(king.y-board.y).toBeGreaterThan(width*getBattlefieldCameraState().zoom*.019);
    expect(queen.x).toBeCloseTo(width/2);
    expect(hud.y-queen.y).toBeGreaterThan(23);
  });
}
it('retains manual zoom and pan through rotation and back',()=>{
  const focus={x:26,y:7};
  frameCompany(phone,undefined,focus);
  setBattlefieldCameraState({panX:110,panY:-85,zoom:1.73});
  const before=getBattlefieldCameraState();
  frameCompany(desktop,phone,home);
  expect(getBattlefieldCameraState().zoom).toBe(before.zoom);
  frameCompany(phone,desktop,home);
  expect(getBattlefieldCameraState().panX).toBeCloseTo(before.panX);
  expect(getBattlefieldCameraState().panY).toBeCloseTo(before.panY);
});
