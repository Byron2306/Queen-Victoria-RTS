import type Phaser from 'phaser';
import {coord,threatenedWoods} from '../../sim/wildfire';
import type {WorldState} from '../../sim/types';
import {tileCenter,tilePolygon,type BoardProjection} from '../board/projection';

export class FireFront {
  private field?:WorldState['field'];
  private flames:ReturnType<typeof coord>[]=[];
  private risks:ReturnType<typeof coord>[]=[];
  private round=0;
  draw(g:Phaser.GameObjects.Graphics,w:WorldState,projection:BoardProjection,time:number) {
    g.clear();
    if(!w.field) return;
    if(this.field!==w.field || this.round!==w.turn.round) {
      this.field=w.field;
      this.round=w.turn.round;
      this.flames=Object.entries(w.field.patches).filter(([,p])=>p.kind==='fire').map(([k])=>coord(k));
      this.risks=[...threatenedWoods(w)].map(coord);
    }
    for(const c of this.risks) {
      const points=tilePolygon(c,projection,'triptych-v2');
      g.lineStyle(2,0xffaf35,.85);
      points.forEach((a,i)=>{
        const b=points[(i+1)%4]!;
        g.lineBetween(a.x,a.y,b.x,b.y);
      });
    }
    for(const c of this.flames) {
      const {x,y}=tileCenter(c,projection,'triptych-v2');
      const poly=tilePolygon(c,projection,'triptych-v2');
      const size=poly[1]!.y-poly[0]!.y;
      const t=time/900+c.x*.53+c.y*.17;
      g.fillStyle(0xff5511,.17+.06*Math.sin(t*10)).fillCircle(x,y,size*.65);
      for(let i=0;i<10;i++) {
        const age=(t+i*.31)%1;
        const px=x+(Math.sin(i*4.18)*.39+Math.sin(t*5+i)*.11)*size;
        const py=y+(.18-age*1.45)*size;
        if(i%3===0) g.fillStyle(0x342c39,.32*(1-age)).fillCircle(px,py-size*.44,size*(.1+age*.15));
        else g.fillStyle(i%2?0xffd656:0xff8020,1-age).fillEllipse(px,py,2.5,2+size*.3*(1-age)**3);
      }
    }
  }
}
