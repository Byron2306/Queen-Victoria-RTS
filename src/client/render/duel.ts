import type Phaser from 'phaser';
import type { ScreenPoint } from '../board/projection';
import type { ResponsiveBattlefieldLayout } from './responsive-battlefield';
import type { Cue, OrderPlayback } from './order-playback';
import { ranged, release, unitPose } from './unit-pose';
import { member } from '../session/company';

type Ink=Phaser.GameObjects.Graphics;
type Point=ScreenPoint;
const clamp=(n:number)=>Math.min(1,Math.max(0,n));

// The same weapon path is rendered on the board and in the illuminated miniature.
export function weapon(g:Ink,cue:Cue,ms:number,a:Point,b:Point,size:number) {
  const actor=cue.actor && cue.before.units[cue.actor];
  if (!actor || (!cue.damage && cue.action!=='siege')) return;
  const shadow=actor.faction==='obsidian';
  const sacred=actor.kind==='bishop';
  const hue=sacred?(shadow?0x829bff:0x65f8ff):(shadow?0xbc72ff:0xffbd41);
  const light=shadow?0xf2dcff:0xfffee1;
  const dx=b.x-a.x,dy=b.y-a.y;
  const t=(ms-release(cue))/400;
  const age=(ms-cue.impact)/320;
  if (age>1) return;
  const s=Math.max(.65,size/48);
  const dot=(x:number,y:number,r:number,c:number,o:number)=>g.fillStyle(c,o).fillCircle(x,y,r*s);
  if (ranged(actor.kind)||cue.action==='siege') {
    const rock=actor.kind==='rook'||cue.action==='siege';
    if (t<0) {
      const q=clamp(ms/Math.max(1,release(cue)));
      for (let i=0;i<6;i++) {
        const angle=i*Math.PI/3+q*4;
        const r=size*(.6-.51*q);
        dot(a.x+r*Math.cos(angle),a.y+r*Math.sin(angle),2,hue,q);
      }
      dot(a.x,a.y,8*q,hue,.54);
      dot(a.x,a.y,4*q,light,.95);
    } else if (t<=1) {
      const arc=rock?Math.min(size*.86,Math.hypot(dx,dy)*.47):0;
      for(let i=10;i>=0;i--) {
        const f=clamp(t-i*.027);
        const x=a.x+dx*f,y=a.y+dy*f-4*f*(1-f)*arc;
        const pulse=(10-i)/10;
        dot(x,y,9*pulse,hue,.23*pulse);
        dot(x,y,4*pulse,rock?0xf88639:light,.86*pulse);
        if (sacred && i===0) {
          g.lineStyle(1.8*s,light,1).lineBetween(x-8*s,y,x+8*s,y).lineBetween(x,y-12*s,x,y+12*s);
        } else if (!rock) {
          const swirl=Math.sin(f*16)*s*6;
          dot(x,y+swirl,2,hue,pulse);
          dot(x,y-swirl,2,light,pulse);
        }
        if (!i && rock) {
          dot(x,y,5.6,0x251728,1);
          dot(x-s,y-2*s,2,0xa17e74,1);
        }
      }
    }
  } else if (age>-.52 && age<.35) {
    const p=clamp((age+.52)/.52);
    const fade=1-clamp(age/.35);
    if (actor.kind==='king') {
      const aim=Math.atan2(dy,dx);
      let last=a;
      for(let i=0;i<=18;i++) {
        const f=i/18;
        const angle=aim-1.25+p*1.85-(1-f)*1.16;
        const pt={x:a.x+Math.cos(angle)*size*.66,y:a.y+Math.sin(angle)*size*.66};
        if(i) g.lineStyle((2+4*f)*s,hue,fade*f).lineBetween(last.x,last.y,pt.x,pt.y);
        last=pt;
      }
    } else {
      const f=clamp(p-.58);
      g.lineStyle(5*s,hue,.47*fade).lineBetween(a.x+dx*f,a.y+dy*f,a.x+dx*p,a.y+dy*p);
      g.lineStyle(1.8*s,light,fade).lineBetween(a.x+dx*f,a.y+dy*f,a.x+dx*p,a.y+dy*p);
    }
  }
  if (age>=0) {
    dot(b.x,b.y,15*(1-age),light,.7*(1-age));
    for(let i=0;i<10;i++){
      const angle=i*Math.PI/5;
      const r=(7+age*22)*s;
      const end=r+(i%2?5:11)*s*(1-age);
      g.lineStyle(s*1.7,i%2?hue:light,1-age).lineBetween(b.x+r*Math.cos(angle),b.y+r*Math.sin(angle),
        b.x+end*Math.cos(angle),b.y+end*Math.sin(angle));
    }
  }
}

// Place a close-up on the side opposite the action. Suppress it if the camera
// leaves too little space, the origin is hidden or a dialog is open.
export class Duel {
  enabled=true;
  private backing?:Ink;
  private ink?:Ink;
  private attacker?:Phaser.GameObjects.Image;
  private defender?:Phaser.GameObjects.Image;
  private title?:Phaser.GameObjects.Text;
  private current:Cue|undefined;
  private right=true;
  draw(scene:Phaser.Scene,playback:OrderPlayback,layout:ResponsiveBattlefieldLayout,actor?:Point & {actionSize?:number},target?:Point) {
    const {cue,elapsed}=playback;
    const {board,projection}=layout;
    const width=Math.min(224,board.width*.235,board.height*.88);
    const unit=cue?.actor && cue.before.units[cue.actor];
    const victim=cue?.target && target && cue.before.units[cue.target];
    if (cue!==this.current) {
      this.current=cue;
      this.right=!actor||actor.x+(target?.x??actor.x)<board.width;
    }
    const x=this.right?board.width-12-width/2:12+width/2;
    const y=board.y+board.height*.55;
    const busy=(pt?:Point)=>pt && Math.abs(pt.x-x)<width/2+42;
    if (!this.enabled || !cue || !unit || !actor || (cue.damage && !victim) || (!cue.damage && cue.action!=='move') ||
        width<144 || busy(actor) || busy(target) || !scene.add?.graphics ||
        typeof document==='undefined' || document.querySelector('dialog[open]')) {
      this.backing?.clear();
      this.ink?.clear();
      this.attacker?.setVisible(false);
      this.defender?.setVisible(false);
      this.title?.setVisible(false);
      return;
    }
    const g=this.backing??=scene.add.graphics().setDepth(31000);
    const ink=this.ink??=scene.add.graphics().setDepth(31003);
    const title=this.title??=scene.add.text(0,0,'',{fontFamily:'Georgia',fontSize:'13px',fontStyle:'bold',
      color:'#ffe4ac',stroke:'#210c17',strokeThickness:3}).setOrigin(.5).setDepth(31004);
    g.clear();
    ink.clear();
    const alpha=Math.min(1,elapsed/95,(cue.duration-elapsed)/145);
    const dark=unit.faction==='obsidian';
    const gold=dark?0xcb9dfb:0xecc479;
    const w=width/2, floor=y+w*.29;
    g.setAlpha(alpha);
    ink.setAlpha(alpha);
    g.fillStyle(0x130d18,.96).fillRoundedRect(x-w,y-w*.72,width,w*1.31,10);
    g.lineStyle(2,gold,.94).strokeRoundedRect(x-w,y-w*.72,width,w*1.31,10);
    g.lineStyle(1,gold,.36).strokeRoundedRect(x-w+4,y-w*.72+4,width-8,w*1.31-8,8);
    g.fillStyle(dark?0x5e366e:0x8f3f2b,.52).fillCircle(x,y-w*.18,w*.46);
    for(let i=0;i<13;i++) {
      const xx=x-w*.88+i*w*.145;
      const h=w*(.21+.14*Math.cos(i*3));
      g.fillStyle(0x342234,.93).fillRect(xx,floor-h,w*.12,h);
      g.fillStyle(gold,.55).fillRect(xx+3,floor-h+4,1,3);
    }
    g.lineStyle(1,gold,.7).lineBetween(x-w*.89,floor,x+w*.89,floor);
    if (cue.action==='move') {
      for (let i=0;i<10;i++) {
        const f=(elapsed/580+i*.17)%1;
        g.fillStyle(gold,.65*(1-f)).fillCircle(x+w*(.39-f*1.24),floor-2-Math.sin(f*Math.PI)*(4+i),1+f*1.9);
      }
    }
    const label=member(unit)?.name??(dark?'Shadow '+unit.kind:'Victoria');
    title.setVisible(true).setText(label).setAlpha(alpha).setPosition(x,floor+w*.14);
    const pose=unitPose(unit,playback,projection);
    const size=w*(victim ? .86 : .95);
    const run=cue.action==='move';
    const age=elapsed-cue.impact;
    const melee=!ranged(unit.kind);
    const leap=melee && !run ? clamp((age+285)/285)*(1-clamp((age-40)/270)):0;
    const kick=unit.kind==='rook'?Math.sin(Math.PI*clamp((elapsed-release(cue))/250))*.06:0;
    const ax=run?x+w*(elapsed/cue.duration-.5)*.67:x-w*(.5-leap*.23+kick);
    const gaitLift=pose.lift*size/Math.max(20,actor.actionSize??size);
    const ay=floor-Math.min(w*.13,Math.max(gaitLift,Math.sin(leap*Math.PI)*w*.13));
    const paint=(image:Phaser.GameObjects.Image,p:ReturnType<typeof unitPose>,cx:number,cy:number,dir:number)=>{
      g.fillStyle(0x080509,.82).fillEllipse(cx,floor-2,size*.65,7);
      image.setVisible(true).setTexture(p.sheet,p.frame).setDisplaySize(size,size).setFlipX(dir<0)
        .setAngle(p.angle*dir*p.facing).setPosition(cx,cy).setAlpha(alpha*p.alpha);
      if(p.flash>.55) image.setTint(0xff9b80);
      else image.clearTint();
    };
    this.attacker??=scene.add.image(0,0,pose.sheet,pose.frame).setOrigin(.5,1).setDepth(31002);
    paint(this.attacker,pose,ax,ay,1);
    if (victim) {
      const hit=unitPose(victim,playback,projection);
      const bx=x+w*(.45+.09*Math.sin(Math.PI*clamp(age/320)));
      this.defender??=scene.add.image(0,0,hit.sheet,hit.frame).setOrigin(.5,1).setDepth(31001);
      paint(this.defender,hit,bx,floor,-1);
      weapon(ink,cue,elapsed,{x:ax+size*.23,y:ay-size*.43},{x:bx,y:floor-size*.39},size*.69);
    } else this.defender?.setVisible(false);
  }
}
