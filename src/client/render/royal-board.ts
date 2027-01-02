import { patchAt } from '../../sim/wildfire';
import { waterAt, highWater } from '../../sim/rivers';
import { paintRelief } from './relief';
import type { BattlefieldTopologyAuthority } from '../../sim/battlefield-topology-authority';
import type { PresentedTile } from '../intelligence/presented-world';
import { tilePolygon, type BoardProjection, type ScreenPoint } from '../board/projection';

type Context = CanvasRenderingContext2D;
type Art = HTMLImageElement;
type Edge = {a:ScreenPoint;b:ScreenPoint;row:number;side:number};
type Slab = {points:ScreenPoint[];frame:number};

export function marbleFrame({cell,polarity}:PresentedTile) {
  const dark = polarity ? polarity==='black' : (cell.x+cell.y)%2===1;
  const variant = (cell.x*13 + cell.y*7 + cell.x*cell.y*3) % 11 < 5;
  return dark ? (variant ? 1 : 2) : (variant ? 0 : 3);
}

// Use the picking polygons for both the stones and the exposed edges. No
// rectangle enclosing the cross, including at its four inside corners.
export function boardGeometry(tiles:readonly PresentedTile[], projection:BoardProjection, topology:BattlefieldTopologyAuthority) {
  const edges:Edge[]=[];
  const slabs:Slab[]=[];
  for (const tile of tiles) {
    const {x,y}=tile.cell;
    const points=tilePolygon(tile.cell,projection,topology.id);
    slabs.push({points,frame:marbleFrame(tile)});
    const neighbors=[[x,y-1],[x+1,y],[x,y+1],[x-1,y]] as const;
    neighbors.forEach(([nx,ny],side)=>{
      if (!topology.isPlayableCell(nx,ny))
        edges.push({a:points[side]!,b:points[(side+1)%4]!,side,row:x});
    });
  }
  return {edges,slabs};
}

function drawRail(ctx:Context,edges:Edge[],size:number,lion:Art,n:number) {
  const rail = new Path2D();
  for (const {a,b} of edges) {
    rail.moveTo(a.x,a.y);
    rail.lineTo(b.x,b.y);
  }
  ctx.save();
  ctx.lineCap='round';
  // Broad strokes sit under the stone, hiding the inner half of the rail.
  const layers = [
    [1.43,'#130e19'],[1.34,'#66381d'],[1.27,'#eeb657'],[1.2,'#fff0a4'],
    [1.14,'#803e18'],[1.01,'#241521'],[.91,'#692332'],[.83,'#3a1423'],
    [.52,'#1e1015'],[.44,'#b9712e'],[.35,'#ffdd82'],[.23,'#78421d'],[.13,'#211318'],
  ] as const;
  ctx.translate(0,size*.24);
  ctx.strokeStyle='#090611aa';
  ctx.lineWidth=1.55*size;
  ctx.stroke(rail);
  ctx.translate(0,-size*.24);
  for (const [width,color] of layers) {
    ctx.lineWidth=width*size;
    ctx.strokeStyle=color;
    ctx.stroke(rail);
  }
  for (const {a,b,side,row} of edges) {
    const length=Math.hypot(b.x-a.x,b.y-a.y);
    ctx.save();
    ctx.translate((a.x+b.x)/2,(a.y+b.y)/2);
    ctx.rotate(Math.atan2(b.y-a.y,b.x-a.x));
    ctx.translate(0,-size*.36);
    ctx.fillStyle='#e9b65c';
    ctx.beginPath();
    ctx.moveTo(-length*.5,0);
    ctx.lineTo(0,-size*.09);
    ctx.lineTo(length*.5,0);
    ctx.lineTo(0,size*.09);
    ctx.fill();
    ctx.rotate(Math.PI/4);
    const r=size*.105;
    ctx.fillStyle='#ffe298';
    ctx.fillRect(-r,-r,2*r,2*r);
    ctx.fillStyle=row<n*.375?'#b70d35':row>=n*.625?'#8043cf':'#239995';
    ctx.fillRect(-r*.64,-r*.64,1.28*r,1.28*r);
    ctx.restore();
    if ((side===0 || side===2) && (row===4 || row===n-5)) {
      const sign=side===0?1:-1;
      const x=(a.x+b.x)/2+sign*size*1.06;
      const y=(a.y+b.y)/2;
      const w=size*1.98;
      ctx.save();
      if (row>n/2) ctx.filter='hue-rotate(-70deg)';
      ctx.drawImage(lion,x-w/2,y-w/2,w,w);
      ctx.restore();
    }
  }
  ctx.restore();
}

function drawSlab(ctx:Context,atlas:Art,{points,frame}:Slab, chapter?:number) {
  // The board is rotated in presentation. The top edge runs from 3 to 0.
  const [tr,br,bl,tl]=points as [ScreenPoint,ScreenPoint,ScreenPoint,ScreenPoint];
  const w=atlas.width/2,h=atlas.height/2;
  const top=tr.x-tl.x, bottom=br.x-bl.x;
  const width=(top+bottom)/2;
  const shear=(bl.x+br.x-tl.x-tr.x)/2;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(tl.x,tl.y);
  ctx.lineTo(tr.x,tr.y);
  ctx.lineTo(br.x,br.y);
  ctx.lineTo(bl.x,bl.y);
  ctx.closePath();
  ctx.clip();
  ctx.transform(1,0,shear/(bl.y-tl.y),1,tl.x+(top-width)/2,tl.y);
  const bleed=Math.abs(top-bottom)/4+.25;
  ctx.drawImage(atlas,(frame%2)*w,Math.floor(frame/2)*h,w,h,
    -bleed,0,width+bleed*2,bl.y-tl.y);
  if (chapter!==undefined) {
    const dark=frame===1 || frame===2;
    ctx.fillStyle = chapter===1 ? (dark?'#082e55a6':'#93dcff62')
      : chapter===3 ? (dark?'#084f57a6':'#ffcf7277')
      : chapter===4 ? (dark?'#082d1aad':'#8ec58677')
      : chapter===2 ? (dark?'#20073899':'#d896f049')
      : (dark?'#7a260f40':'#ffaf3424');
    ctx.fillRect(-bleed,0,width+bleed*2,bl.y-tl.y);
  }
  ctx.restore();
}

// Engrave the rose across the four central seams. Project every vertex with
// the same bilinear perspective as the board, including the widening far rail.
function compass(ctx:Context,p:BoardProjection,size:number,n:number) {
  const point=(angle:number,radius:number)=>{
    const v=.5+Math.sin(angle)*radius/n, u=.5+Math.cos(angle)*radius/n;
    const left=p.bottomLeft.x+(p.bottomRight.x-p.bottomLeft.x)*v;
    const right=p.topLeft.x+(p.topRight.x-p.topLeft.x)*v;
    return {x:left+(right-left)*u,y:p.topLeft.y+size*n*v};
  };
  const trace=(points:ScreenPoint[],width:number,fill?:string)=>{
    ctx.beginPath();
    for(const a of points) ctx.lineTo(a.x,a.y);
    ctx.closePath();
    if(fill){ctx.fillStyle=fill;ctx.fill();}
    ctx.strokeStyle='#321c12';
    ctx.lineWidth=width+1.2;
    ctx.stroke();
    ctx.strokeStyle='#ffcf75';
    ctx.lineWidth=width;
    ctx.stroke();
  };
  ctx.save();
  ctx.globalAlpha=.76;
  const arc=Math.PI/4;
  for(const radius of [1.52,1.67,1.73,.28]) {
    trace(Array.from({length:96},(_,i)=>point(i*Math.PI/48,radius)),size*.022);
  }
  for(let i=0;i<48;i++) {
    const a=i*Math.PI/24;
    trace([point(a,1.53),point(a,1.65)],size*.018);
  }
  for(let i=0;i<8;i++) {
    const a=i*arc;
    const tip=point(a,i%2?1.35:2.05);
    const root=point(a,.22);
    trace([point(a-arc/2,.5),tip,root],size*.016,'#b6793480');
    trace([point(a+arc/2,.5),tip,root],size*.016,'#ffe19488');
  }
  trace(Array.from({length:8},(_,i)=>point(i*arc,.22)),size*.04,'#84263e');
  ctx.restore();
}

// Rasterize a padded camera window once. During a short drag only move the
// cached surface. Cap memory even at large desktop resolutions and high zoom.
export function boardPadding(width:number) {
  // Cover a short swipe on landscape phones without growing desktop textures.
  return Math.min(184,Math.max(96,Math.ceil(width*.2)));
}

export class RoyalBoard {
  private texture:any;
  private sprite:any;
  private signature='';
  private origin={x:0,y:0};
  render(scene:any,tiles:readonly PresentedTile[],projection:BoardProjection,topology:BattlefieldTopologyAuthority,chapter?:number) {
    if (!scene.textures?.exists?.('royal-marble') || !scene.textures.exists('royal-lion')) return false;
    const {width,height}=scene.scale;
    const pad=boardPadding(width);
    const scale=Math.min(width<=1024 ? 1 : 1.5,2048/(Math.max(width,height)+2*pad));
    const w=Math.ceil((width+2*pad)*scale),h=Math.ceil((height+2*pad)*scale);
    const size=(projection.bottomRight.y-projection.topLeft.y)/topology.width;
    const map=scene.controller?.displayWorld?.terrain;
    const world=scene.controller?.displayWorld;
    const waterKey=world?.rivers ? JSON.stringify(world.rivers)+highWater(world) : '';
    const key=[JSON.stringify(world?.field?.patches),waterKey,width,height,scale,chapter,!!map,topology.id,size.toFixed(5),tiles.map(marbleFrame).join('')].join('/');
    const dx=projection.topLeft.x-this.origin.x,dy=projection.topLeft.y-this.origin.y;
    if (this.signature===key && Math.max(Math.abs(dx),Math.abs(dy))<pad-2) {
      this.sprite.setPosition(dx-pad,dy-pad);
      return true;
    }
    if (!this.texture) {
      this.texture=scene.textures.createCanvas('royal-board-surface',w,h);
      if (!this.texture) return false;
      this.sprite=scene.add.image(0,0,this.texture).setOrigin(0).setDepth(2);
    }
    if(this.texture.width!==w || this.texture.height!==h)this.texture.setSize(w,h);
    this.sprite.setPosition(-pad,-pad).setDisplaySize(w/scale,h/scale);
    const ctx:Context=this.texture.getContext();
    ctx.save();
    ctx.clearRect(0,0,w,h);
    ctx.scale(scale,scale);
    ctx.translate(pad,pad);
    ctx.imageSmoothingEnabled=true;
    const {edges,slabs}=boardGeometry(tiles,projection,topology);
    drawRail(ctx,edges,size,scene.textures.get('royal-lion').getSourceImage(),topology.width);
    const atlas=scene.textures.get('royal-marble').getSourceImage();
    for (const slab of slabs) {
      const [tr,br,bl,tl]=slab.points as [ScreenPoint,ScreenPoint,ScreenPoint,ScreenPoint];
      if (tl.y>height+pad || bl.y< -pad || Math.min(tl.x,bl.x)>width+pad || Math.max(tr.x,br.x)< -pad) continue;
      drawSlab(ctx,atlas,slab,chapter);
    }
    compass(ctx,projection,size,topology.width);
    if (map && scene.textures.exists('relief') && scene.textures.exists('causeway')) {
      const land=scene.textures.get('relief').getSourceImage();
      const road=scene.textures.get('causeway').getSourceImage();
      slabs.forEach(({points},i)=>{
        if (points[1]!.y < -pad || points[0]!.y>height+pad+size ||
          points[2]!.x>width+pad || points[0]!.x < -pad) return;
        const water=world && waterAt(world,tiles[i]!.cell);
        if(water && scene.textures.exists('water')) {
          const art=scene.textures.get('water').getSourceImage();
          const frame=water.kind==='bridge'?5-water.hp:water.kind==='river'?(highWater(world)?2:0)
            : water.kind==='shallows' && highWater(world)?2:1;
          const [tr,br,bl,tl]=points as [ScreenPoint,ScreenPoint,ScreenPoint,ScreenPoint];
          ctx.save();
          ctx.beginPath();
          for(const p of points) ctx.lineTo(p.x,p.y);
          ctx.closePath();
          ctx.clip();
          ctx.transform(Math.max(tr.x-tl.x,br.x-bl.x)+1,0,(bl.x+br.x-tl.x-tr.x)/2,
            bl.y-tl.y,(tl.x+tr.x)/2,tl.y);
          ctx.drawImage(art,frame%3*192,Math.floor(frame/3)*192,192,192,-.5,0,1,1);
          ctx.restore();
          return;
        }
        const patch=world ? patchAt(world,tiles[i]!.cell) : undefined;
        if(patch && scene.textures.exists('aftermath')) {
          const art=scene.textures.get('aftermath').getSourceImage();
          const frame={fire:0,ash:1,saplings:2,crater:3,stumps:4,meadow:5}[patch.kind];
          const [tr,br,bl,tl]=points as [ScreenPoint,ScreenPoint,ScreenPoint,ScreenPoint];
          const cx=(tr.x+tl.x+br.x+bl.x)/4;
          const side=Math.min(br.x-bl.x,(bl.y-tl.y)*(patch.kind==='fire'?1.33:1.12));
          ctx.drawImage(art,frame%3*192,Math.floor(frame/3)*192,192,192,cx-side/2,bl.y-side,side,side);
          return;
        }
        paintRelief(ctx,tiles[i]!.cell,points,map,land,road,chapter);
      });
    }
    ctx.restore();
    this.texture.refresh();
    this.origin=projection.topLeft;
    this.signature=key;
    return true;
  }
}
