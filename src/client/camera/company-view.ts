import {tileCenter, type BoardCell} from '../board/projection';
import {createResponsiveBattlefieldLayout} from '../render/responsive-battlefield';
import {getBattlefieldCameraState, setBattlefieldCameraState} from './battlefield-camera-store';

type View = {width:number; height:number};
const centre = (v:View) => {
  const {board, projection}=createResponsiveBattlefieldLayout(v.width,v.height);
  // Coordinates relative to a fixed landmark work across the phone/desktop
  // projection change, even with the camera away from the opening formation.
  const offset=(cell:BoardCell)=>{
    const p=tileCenter(cell,projection,'triptych-v2');
    return {x:p.x-board.width/2,y:p.y-board.y-board.height/2};
  };
  return {board,offset,span:projection.topRight.y-projection.topLeft.y};
};

export function frameCompany(view:View, previous:View|undefined, focus:BoardCell) {
  const camera=getBattlefieldCameraState();
  const next=centre(view);
  const point=next.offset(focus);
  const openingZoom=(v:View,area:number)=>Math.max(.6,Math.min(2.05,2520/v.width,area/(v.width*.148)));
  const zoom=openingZoom(view,next.board.height);
  if(previous){
    const old=centre(previous);
    const from=old.offset(focus);
    const automatic=Math.abs(camera.zoom-openingZoom(previous,old.board.height))<.001;
    const factor=automatic?zoom/camera.zoom:1;
    const ratio=next.span/old.span*factor;
    setBattlefieldCameraState({zoom:camera.zoom*factor,
      panX:(camera.panX-point.x)*factor+from.x*ratio,panY:(camera.panY-point.y)*factor+from.y*ratio});
    return;
  }
  // Allow headroom for the sovereign four ranks behind the front line.

  const lift=focus.x===6 ? Math.min(next.board.height*.23,view.width*zoom*.034) : 0;
  setBattlefieldCameraState({zoom,panX:(camera.panX-point.x)*zoom/camera.zoom,
    panY:(camera.panY-point.y)*zoom/camera.zoom+lift});
}
