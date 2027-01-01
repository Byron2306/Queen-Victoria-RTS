import {getBattlefieldCameraState,panStoredBattlefieldCamera,zoomStoredBattlefieldCamera} from '../camera/battlefield-camera-store';
import type {CameraBounds,BattlefieldCameraState} from '../camera/battlefield-camera';
import {createResponsiveBattlefieldLayout} from '../render/responsive-battlefield';

type Point={x:number;y:number};
export function pinchDelta(camera:BattlefieldCameraState,zoom:number,anchor:Point,next:Point) {
  const ratio=zoom/camera.zoom;
  return {x:next.x-camera.panX-(anchor.x-camera.panX)*ratio,
    y:next.y-camera.panY-(anchor.y-camera.panY)*ratio};
}

export function installGestures(canvas:HTMLCanvasElement,scene:any,bounds:()=>CameraBounds,cancelDrag:()=>void) {
  let pinch:{distance:number;anchor:Point;camera:BattlefieldCameraState}|undefined;
  let frame=0;
  const update=(event:TouchEvent)=>{
    if(event.touches.length<2){
      pinch=undefined;
      // Phaser sees the final release before the next frame. Swallow both taps.
      if(!event.touches.length&&scene.pinching) {
        cancelDrag();
        requestAnimationFrame(()=>{if(!pinch)scene.pinching=false;});
      }
      return;
    }
    const a=event.touches[0]!,b=event.touches[1]!;
    const {width,height}=scene.scale;
    const {board,hud}=createResponsiveBattlefieldLayout(width,height);
    const rect=canvas.getBoundingClientRect();
    const y=((a.clientY+b.clientY)/2-rect.top)*height/rect.height;
    if(!pinch&&(y<board.y||y>=hud.y))return;
    event.preventDefault();
    cancelDrag();
    scene.pinching=true;
    const anchor={x:((a.clientX+b.clientX)/2-rect.left)*width/rect.width-width/2,y:y-board.y-board.height/2};
    const distance=Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY));
    if(!pinch){pinch={anchor,distance,camera:getBattlefieldCameraState()};return;}
    const camera=zoomStoredBattlefieldCamera(pinch.camera.zoom*distance/pinch.distance);
    const delta=pinchDelta(pinch.camera,camera.zoom,pinch.anchor,anchor);
    panStoredBattlefieldCamera({x:delta.x+pinch.camera.panX-camera.panX,y:delta.y+pinch.camera.panY-camera.panY},bounds());
    if(!frame)frame=requestAnimationFrame(()=>{frame=0;scene.layoutBattlefield();});
  };
  const events=['touchstart','touchmove','touchend','touchcancel'] as const;
  for(const name of events)canvas.addEventListener(name,update,{capture:true,passive:false});
  return ()=>{cancelAnimationFrame(frame);for(const name of events)canvas.removeEventListener(name,update,true);};
}
