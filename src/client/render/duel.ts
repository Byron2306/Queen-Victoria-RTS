import { encounter, tracking, ease, type Encounter } from "./theatre";
import { clips } from "./unit-pose";
import { impactLabel } from "./art-of-war";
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
  if (!actor || (cue.damage===undefined && cue.action!=='siege')) return;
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
  private shot:Encounter|undefined;
  get showing(){return this.wideActive;}
  private wideActive=false;
  private landscape?:Phaser.GameObjects.Image;
  private caption?:Phaser.GameObjects.Text;
  private result?:Phaser.GameObjects.Text;
  draw(scene:Phaser.Scene,playback:OrderPlayback,layout:ResponsiveBattlefieldLayout,actor?:Point & {actionSize?:number},target?:Point) {
    const {cue,elapsed}=playback;
    const {board,projection}=layout;
    const width=Math.min(224,board.width*.235,board.height*.88);
    const unit=cue?.actor && cue.before.units[cue.actor];
    const victim=cue?.target && target && cue.before.units[cue.target];
    if (cue!==this.current) {
      this.current=cue;
      this.shot=cue ? encounter(cue) : undefined;
      this.right=!actor||actor.x+(target?.x??actor.x)<board.width;
    }
    this.wideActive=false;
    if(playback.cinematic && this.enabled && cue && this.shot && typeof document!=="undefined" && !document.querySelector("dialog[open]")){
      this.wideActive=true;
      this.wide(scene,playback,layout,this.shot);
      return;
    }
    this.landscape?.setVisible(false);
    this.ground?.clear();
    this.caption?.setVisible(false);
    this.result?.setVisible(false);
    const x=this.right?board.width-12-width/2:12+width/2;
    const y=board.y+board.height*.55;
    const busy=(pt?:Point)=>pt && Math.abs(pt.x-x)<width/2+42;
    if (!this.enabled || !cue || !unit || !actor || (cue.damage && !victim) || (cue.damage===undefined && cue.action!=='move') ||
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
    const alpha=ease(Math.min(elapsed/95,(cue.duration-elapsed)/145));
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
    if(title.style.fontSize!=='13px')title.setFontSize(13);
    title.setScale(1).setVisible(true).setText(label).setAlpha(alpha).setPosition(x,floor+w*.14);
    title.setScale(Math.min(1,(width-14)/title.width));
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

  // Keep the player's projection untouched. A second composition tracks the
  // charge across a cropped panorama, with separate foreground and sky motion.
  private wide(scene:Phaser.Scene,playback:OrderPlayback,layout:ResponsiveBattlefieldLayout,s:Encounter){
    const cue=playback.cue!, ms=playback.elapsed, age=ms-cue.impact;
    const {board,projection}=layout;
    const h=Math.min(board.height-10,(board.width-16)/2.65,430), w=h*2.65;
    const x=board.width/2, y=board.y+board.height/2, top=y-h/2, floor=top+h*.78;
    const fade=Math.min(ease(ms/125),ease((cue.duration-ms)/145));
    const {zoom,pan,jolt}=tracking(s,age);
    const gold=0xffd37b, violet=0xcaadff, hue=s.a.faction==='victoria'?gold:violet;
    const g=this.backing??=scene.add.graphics().setDepth(31000);
    const ink=this.ink??=scene.add.graphics().setDepth(31003);
    g.clear().setAlpha(fade);
    ink.clear().setAlpha(fade);
    g.fillStyle(0x0c050e,.78).fillRect(0,board.y,board.width,board.height);
    g.fillStyle(0x26172a,1).fillRect(x-w/2,top,w,h);
    const key='chapter-'+(cue.before.council?.chapter??0);
    if(scene.textures.exists(key)){
      const bg=this.landscape??=scene.add.image(0,0,key).setOrigin(0).setDepth(31000.1);
      if(bg.texture.key!==key)bg.setTexture(key);
      const scale=Math.max(w/bg.width,h/bg.height)*(1.12+(zoom-1)*.55);
      const u=(bg.width-w/scale)*(.5+pan),v=(bg.height-h/scale)*.56;
      bg.setVisible(true).setScale(scale).setPosition(x-w/2-u*scale,top-v*scale)
        .setCrop(u,v,w/scale,h/scale).setAlpha(fade*.86);
    }else this.landscape?.setVisible(false);
    const ground=this.ground??=scene.add.graphics().setDepth(31000.5);
    ground.clear().setAlpha(fade);
    ground.fillStyle(0x180d20,.22).fillRect(x-w/2,top,w,h);
    for(let i=0;i<10;i++){
      ground.fillStyle(0x150c17,.085).fillRect(x-w/2,floor-h*.12+i*h*.016,w,h*(.34-i*.016));
    }
    const lens=(p:number)=>x+(p-pan+jolt)*h*zoom;
    const t=clamp(ms/cue.impact),stride=t*3;
    const rush=s.charge?(.34*t+.66*ease(t)):ease((age+310)/310);
    const back=ease((age-55)/380);
    const parry=s.duel?Math.sin(Math.PI*clamp((age+730)/350)):0;
    const rangedStrike=ranged(s.a.kind);
    const start=s.charge?-.92:-.51;
    const reach=rangedStrike?-.45:-.115;
    const ax=lens(start+(reach-start)*rush*(1-back*.72)+.1*parry);
    const recoil=ease(age/110)*(1-ease((age-120)/335));
    const bx=lens(.39+.105*recoil-.085*parry);
    const size=h*.49*zoom;
    const gallop=s.charge&&age<0;
    const ay=floor-size*(gallop?.085*Math.sin(stride*Math.PI)**2:.042*Math.sin(rush*Math.PI));
    const rise=s.stand?ease((age-145)/330):0;
    const by=floor+size*(s.stand?.09*recoil:0);
    const a=unitPose(s.a,playback,projection),b=unitPose(s.b,playback,projection);

    if(s.duel && parry>.05)b.frame=clips.strike+Math.floor(5*parry);
    if(rise>0)b.frame=clips.salute+Math.floor(7*rise);
    this.attacker??=scene.add.image(0,0,a.sheet,a.frame).setOrigin(.5,1).setDepth(31002);
    this.defender??=scene.add.image(0,0,b.sheet,b.frame).setOrigin(.5,1).setDepth(31001);
    const paint=(im:Phaser.GameObjects.Image,p:typeof a,cx:number,cy:number,dir:number)=>{
      ground.fillStyle(0x100715,.7*p.alpha).fillEllipse(cx,floor,size*.71,size*.105);
      im.setVisible(true).setTexture(p.sheet,p.frame).setDisplaySize(size,size).setFlipX(dir<0)
        .setAngle(p.angle*dir*p.facing).setPosition(cx,cy).setAlpha(fade*p.alpha);
      if(p.flash>.55)im.setTint(0xffb482);
      else im.clearTint();
    };
    paint(this.attacker,a,ax,ay,1);
    paint(this.defender,b,bx,by,-1);
    // Hoofbeats lift dust on contact. A fresh puff starts at each landing,
    // then stays on the ground as the rider travels away.
    if(gallop){
      for(let beat=0;beat<3;beat++){
        const dt=stride-beat;
        if(dt<0 || dt>=.88)continue;
        const step=beat/3;
        const hoof=lens(start+(reach-start)*(.34*step+.66*ease(step)))-size*.13;
        for(let i=0;i<6;i++){
          const px=hoof-size*dt*(.16+i*.054);
          if(px<x-w/2+size*.06)continue;
          ground.fillStyle(i%2?0xc48c51:0xf8d699,.52*(1-dt/.88))
            .fillCircle(px,floor-size*Math.sin(dt*3.4)*(.04+i*.014),size*(.016+.04*dt));
        }
      }
    }
    if(s.charge){
      for(let i=0;i<18;i++){
        const drift=(ms/480+i*.27)%1;
        const px=ax-size*(.17+.82*drift);
        if(px<x-w/2+size*.13)continue;
        ground.fillStyle(i%2?0xffd094:0x935a39,.56*(1-drift)*(1-back))
          .fillCircle(px,floor-size*(.04+drift*(.08+i%4*.05)),size*(.025+.09*drift));
      }
    }
    if(parry>.3 && !rangedStrike){
      const py=floor-size*.48;
      const cross=(ax+bx)/2;
      for(const dir of [-1,1]){
        for(let i=0;i<10;i++){
          const angle=dir*(i*.14-.7);
          const px=cross+Math.sin(angle)*size*.35;
          const sy=py+dir*(Math.cos(angle)-.94)*size;
          ink.lineStyle(3,dir===1?hue:0xfff7de,parry*i/10)
            .lineBetween(px,sy,px+dir*size*.05,sy-Math.sin(angle)*size*.14);
        }
      }
      ink.fillStyle(0xffeab1,parry).fillCircle(cross,py,4*parry);
    }
    weapon(ink,cue,ms,{x:ax+size*.19,y:ay-size*.45},{x:bx,y:by-size*.41},size*.66);
    if(age>=0 && (s.stand || s.fallen)){
      const p=clamp(age/630),cy=floor-size*.38;
      for(let i=0;i<24;i++){
        const angle=i*2.4,r=size*(.12+(.38+i%5*.084)*Math.sqrt(p));
        const dx=Math.cos(angle),dy=Math.sin(angle);
        const px=bx+dx*r,py=cy+dy*r+(s.stand?-.24:.27)*size*p*p;
        if(py>floor||py<top+h*.16)continue;
        ink.lineStyle(i%2?2:1,s.stand?gold:hue,1-p).lineBetween(px,py,px+dx*9,py+dy*9);
      }
      if(s.stand){
        ground.fillStyle(gold,.16).fillCircle(bx,cy,size*.55);
        ground.lineStyle(3,gold,.94).strokeCircle(bx,cy,size*(.37+.15*rise));
        for(let i=-4;i<=4;i++)ground.lineStyle(2,gold,.48*rise)
          .lineBetween(bx,cy,bx+Math.sin(i*.38)*size*.7,cy-Math.cos(i*.38)*size*.66);
      }
    }
    const bar=Math.max(18,h*.16);
    for(const edge of [top,top+h-bar]){
      ink.fillStyle(0x170c16,.93).fillRect(x-w/2,edge,w,bar);
      ink.lineStyle(1,gold,.65).strokeRect(x-w/2,edge,w,bar);
    }
    ink.lineStyle(2,gold,1).strokeRect(x-w/2,top,w,h);
    const text=()=>scene.add.text(0,0,'',{fontFamily:'Georgia',fontStyle:'bold',color:'#ffe5a6',
      stroke:'#170813',strokeThickness:3}).setOrigin(.5).setDepth(31004);
    const label=(item:Phaser.GameObjects.Text,str:string,py:number,sz:number)=>{
      if(item.text!==str)item.setText(str);
      if(item.style.fontSize!==sz+'px')item.setFontSize(sz);
      item.setVisible(true).setPosition(x,py).setScale(Math.min(1,(w-22)/item.width)).setAlpha(fade);
    };
    const font=Math.max(13,Math.round(Math.min(24,h*.076)));
    label(this.title??=text(),age>=0&&s.ending?s.ending:s.opening,top+bar/2,font);
    label(this.caption??=text(),s.left+'    ⚔    '+s.right,top+h-bar/2,font);
    const result=this.result??=text();
    if(age>=0){
      const reward=cue.after.economy.crownPower.victoria-cue.before.economy.crownPower.victoria;
      label(result,impactLabel(cue)+(reward>0?'   +'+reward+' Crown':''),top+bar+Math.max(9,h*.073),font);
    }else result.setVisible(false);
  }
  private ground?:Ink;
}
