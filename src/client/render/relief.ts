import type { Landscape } from '../../sim/terrain';
import type { Coord } from '../../sim/types';
import type { ScreenPoint } from '../board/projection';

// Draw into the board cache, under territory, fog and miniatures. Never
// use hidden occupancy to place, shrink or remove a landscape feature.
export function paintRelief(ctx:CanvasRenderingContext2D, cell:Coord, points:ScreenPoint[],
  map:Landscape, atlas:HTMLImageElement, road:HTMLImageElement, chapter=0) {
  const {x,y}=cell;
  const ground=map[x+','+y];
  const seed=(x*37+y*17+x*y*11+chapter*5);
  if (!ground && seed%13!==0) return;
  const [tr,br,bl,tl]=points as [ScreenPoint,ScreenPoint,ScreenPoint,ScreenPoint];
  const w=(tr.x+br.x-tl.x-bl.x)/2,h=bl.y-tl.y;
  const cx=(tl.x+tr.x+bl.x+br.x)/4;
  if (ground==='road') {
    ctx.save();
    ctx.translate(cx,tl.y+h/2);
    ctx.transform(w,0,(bl.x+br.x-tl.x-tr.x)/2,h,0,0);
    // Local up, right, down, left correspond to -x, -y, +x, +y.
    ctx.globalAlpha=.92;
    const horizontal=map[x+','+(y-1)]==='road' || map[x+','+(y+1)]==='road';
    const vertical=map[(x-1)+','+y]==='road' || map[(x+1)+','+y]==='road';
    if (horizontal!==vertical) {
      if (horizontal) ctx.rotate(Math.PI/2);
      ctx.drawImage(road,-.42,-.5,.84,1);
      ctx.restore();
      return;
    }
    for (const [dx,dy] of [[-1,0],[0,-1],[1,0],[0,1]] as const) {
      if (map[(x+dx)+','+(y+dy)]==='road') ctx.drawImage(road,-.42,-.51,.84,.54);
      ctx.rotate(Math.PI/2);
    }
    ctx.drawImage(road,0,road.height*.3,road.width,road.height*.4,-.42,-.22,.84,.44);
    ctx.restore();
    return;
  }
  const row=ground==='forest'?0:ground==='hill'?1:ground==='mountain'?2:3;
  const size=ground?Math.min(w*.94,h*(row===2?1.24:1.08)):w*.39;
  const offset=ground?0:w*.22;
  ctx.drawImage(atlas,(seed%4)*160,row*160,160,160,cx+offset-size/2,bl.y-size-h*.035,size,size);
}
