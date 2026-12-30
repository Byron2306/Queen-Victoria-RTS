import type Phaser from 'phaser';
import type { Scar } from '../session/legacy';
import type { ScreenPoint } from '../board/projection';

// Ground decals share the tile projection and the board's pan/zoom lifecycle.
export function scarArt(g:Phaser.GameObjects.Graphics,scar:Scar,point:ScreenPoint,tile:number) {
  const {x,y}=point;
  const s=tile/40;
  const dye=scar.royal?0xc93538:0x9563cf;
  const line=(a:number,b:number,c:number,d:number,color:number,width=2)=>
    g.lineStyle(width*s,color,.96).lineBetween(x+a*s,y+b*s,x+c*s,y+d*s);
  g.fillStyle(0x200e13,.54).fillEllipse(x,y+4*s,33*s,15*s);
  if (scar.kind==='ruin') {
    for (const [a,b] of [[-12,1],[-4,3],[6,0],[-8,-5],[3,7]] as const) {
      g.fillStyle(0x493942).fillRect(x+a*s,y+b*s,8*s,6*s);
      line(a,b,a+7,b,0xc59874);
      line(a,b,a,b+4,0x866c64);
    }
  } else if (scar.kind==='standard') {
    line(-13,9,10,-9,0x452420,4);
    line(-13,8,10,-10,0xf5bc68,1);
    g.fillStyle(dye).fillTriangle(x+s,y-2*s,x+9*s,y-9*s,x+13*s,y+5*s);
    line(2,-2,12,5,0xf5bc68,1);
  } else {
    line(-11,9,11,-9,0x321921,5);
    line(-10,8,11,-9,0xe0d6b8);
    line(4,-9,10,-2,0xffc464);
    g.fillStyle(0xe3ae58).fillCircle(x-3*s,y,9*s);
    g.fillStyle(dye).fillCircle(x-3*s,y,7*s);
    line(-6,-9,-2,-2,0x311e29,3);
    line(-2,-2,-5,2,0x311e29,3);
    line(-5,2,-1,9,0x311e29,3);
  }
}
