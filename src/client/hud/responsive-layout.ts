import {preferences} from './standard';
import { createResponsiveBattlefieldLayout, type Rect } from '../render/responsive-battlefield';

export const hudSideWidth = (width:number) => Math.min(310, Math.max(140, width * .22));

export function battlefieldHudLayout(width: number, height: number) {
  const field = createResponsiveBattlefieldLayout(width, height);
  const side = hudSideWidth(width);
  const gap = 12;
  const middle = { x: side + gap, width: width - 2 * side - 2 * gap };
  const bottom = field.hud.y;
  const tall = field.hud.height >= 110 && middle.width >= 365;
  const inline = middle.width >= 365;
  const spacing = Math.min(76, Math.floor(middle.width*.48/4));
  const rail = inline ? spacing*4 : 0;
  const commandY = bottom + (inline ? field.hud.height - (tall ? 62 : 52) : 23);
  const buttonWidth = Math.min(215, (middle.width-rail-16)/2);
  const start = width/2-(rail+buttonWidth*2+16)/2;
  return {
    field,
    side,
    middle,
    top: { x: 0, y: 0, width, height: field.board.y },
    bottom: field.hud,
    guide: { x: middle.x, y: bottom + (tall ? 3 : inline ? 6 : 1), width: middle.width, height: tall ? 22 : 20 },
    detail: { x: middle.x, y: bottom + 25, width: middle.width, height: 22 },
    showDetail: tall,
    undo: { x: start+rail+8, y: commandY, width: buttonWidth, height: 40 },
    commit: { x: start+rail+buttonWidth+16, y: commandY, width: buttonWidth, height: 40 },
    ability: { x: inline ? start : middle.x, y: inline ? commandY+20 : bottom+86, width: inline ? rail : middle.width, height: 40 },
    selected: { x: 8, y: bottom + 10, width: side - 16, height: field.hud.height - 20 },
    deploy: { x: width - side + 8, y: bottom + 10, width: side - 16, height: field.hud.height - 20 },
  };
}

export function fitHudText(item: any, box: Rect, fontSize = 13): void {
  if (!item) return;
  item.setVisible?.(true);
  item.setOrigin?.(.5);
  item.setPadding?.(4, 2, 4, 2);
  item.setScale?.(1);
  item.setFixedSize?.(0, 0);
  item.setStroke?.('#1a0d08', 1);
  item.setFontSize?.(fontSize);
  const measured = Number(item.width ?? item.displayWidth) || 1;
  if (measured > box.width - 4) {
    item.setFontSize?.(Math.max(9, Math.floor(fontSize * (box.width - 8) / measured)));
  }
  item.setPosition?.(box.x + box.width / 2, box.y + box.height / 2);
  item.setDepth?.(200020);
}

function art(item: any, box: Rect, visible = true): void {
  item?.setVisible?.(visible);
  if (!visible) return;
  item?.setPosition?.(box.x + box.width / 2, box.y + box.height / 2);
  item?.setDisplaySize?.(box.width, box.height);
  item?.setDepth?.(200010);
}

/** One layout owner for base HUD and Royal guidance, reapplied after resize/text changes. */
export function applyBattlefieldHudLayout(scene: any): void {
  const width = Number(scene.scale?.width) || 1600;
  const height = Number(scene.scale?.height) || 900;
  const L = battlefieldHudLayout(width, height);
  const T = scene.hudText ?? {};
  const A = scene.hudArtwork ?? {};
  const key = JSON.stringify([width, height, scene.selectedUnitId, Object.values(T).map((item: any) => item.text),
    !!scene.recruitTouchZones, !!scene.royalGuideInstruction, scene.royalGuideInstruction?.text, scene.royalGuideDetail?.text]);
  if (scene.hudLayoutKey === key) return;
  scene.hudLayoutKey = key;
  // Reuse sprites on resize and selection changes. Every panel is text-free.
  const left = {x:0,y:0,width:L.side,height:L.top.height};
  const right = {...left,x:width-L.side};
  const center = {...left,x:L.side,width:width-2*L.side};
  const footer = (box:Rect)=>({...box,y:L.bottom.y,height:L.bottom.height});
  const panels:[Rect,number][] = [
    [left,0],[center,2],[right,1],[footer(left),0],[footer(center),2],[footer(right),3],
    [L.undo,4],[L.commit,5],
  ];
  const compact=width<610;
  const zoomY = compact?height-46:height-44;
  const zoomX = compact?52:L.side/2+(L.side>=184?L.side*.12:0);
  for (const offset of [-44,4]) panels.push([{x:zoomX+offset,y:zoomY,width:40,height:40},3]);
  if(compact){
    const half=width/2;
    panels.splice(0,6,[{...L.top,width:60},0],[{...L.top,x:60,width:width-120},2],[{...L.top,x:width-60,width:60},1],
      [{...L.bottom,width:half},0],[{...L.bottom,x:half,width:half},3],[{...L.bottom,width:0},2]);
    const span=(width-110)/2;
    Object.assign(L.undo,{x:102,y:zoomY,width:span-2});
    Object.assign(L.commit,{x:102+span,y:zoomY,width:span-2});
    Object.assign(L.ability,{x:4,y:height-84,width:half-8});
    Object.assign(L.deploy,{x:half+4,y:height-115,width:half-8,height:65});
    Object.assign(L.guide,{x:5,width:width-10,y:L.bottom.y+4});
    Object.assign(L.middle,{x:68,width:width-136});
  }
  const wide = L.middle.width>=540;
  const columns = wide ? 4 : 2;
  const col = L.middle.width/columns;
  const iconSize = compact?0:wide ? Math.min(32,L.top.height*.4) : 19;
  const topRow = (L.top.height-24)/(4/columns);
  const statKeys=['crown','nodes','command','royalCommands'];
  if (scene.add?.image) {
    scene.courtPanels ??= panels.map(([,frame])=>scene.add.image(0,0,'court',frame));
    panels.forEach(([box],i)=>{
      const panel=scene.courtPanels[i];
      art(panel,box,box.width>0);
      panel?.setDepth?.(200000+(i>=6?2:0));
    });
    scene.statIcons ??= statKeys.map((_,i)=>scene.add.image(0,0,'regalia',i+4));
    scene.unitBust ??= scene.add.image(0,0,'victoria-queen',0);
    const selected=scene.controller?.displayWorld?.units?.[scene.selectedUnitId];
    scene.unitBust?.setTexture?.(selected ? selected.faction+'-'+selected.kind : 'victoria-queen',0);
    const bust=Math.min(84,L.bottom.height-18,L.side*.32);
    art(scene.unitBust,{x:8,y:L.bottom.y+(L.bottom.height-bust)/2,width:bust,height:bust},!compact&&L.side>=184);
  }
  fitHudText(T.deployLabel,{x:L.deploy.x,y:L.bottom.y+5,width:L.deploy.width,height:18},11);
  const topTextWidth = L.side - 69;
  const centerY = L.top.height/2;
  const font = (width>=1100 && L.showDetail ? 15 : 13)+(preferences.large?2:0);
  for (const [name,hp,x] of [['victoriaName','victoriaHealth',61],['enemyName','enemyHealth',width-L.side+8]] as const) {
    fitHudText(T[name],{x,y:centerY-26,width:topTextWidth,height:20},font);
    fitHudText(T[hp],{x,y:centerY-2,width:topTextWidth,height:20},font-1);
  }
  statKeys.forEach((k,i)=>{
    const x=L.middle.x+(i%columns)*col;
    const y=3+Math.floor(i/columns)*(topRow-2);

    fitHudText(T[k],{x:x+iconSize+5,y,width:col-iconSize-6,height:topRow},font);
    const labelWidth=Number(T[k]?.displayWidth)||0;
    const badgeX=x+Math.max(4,(col-labelWidth-iconSize)/2-4);
    art(scene.statIcons?.[i],{x:badgeX,y:y+(topRow-iconSize)/2,width:iconSize,height:iconSize},!compact);
  });
  fitHudText(T.phase,{x:L.middle.x,y:L.top.height-24,width:L.middle.width*.54,height:20},font-1);
  fitHudText(T.pendingOrders,{x:L.middle.x+L.middle.width*.54,y:L.top.height-24,width:L.middle.width*.46,height:20},font-1);
  T.round?.setVisible?.(false);
  T.turnBanner?.setVisible?.(false);
  fitHudText(T.cancelLast,L.undo,14);
  fitHudText(T.commitOrders,L.commit,14);
  T.cancelLast?.setPadding?.(4,10,4,10);
  T.commitOrders?.setPadding?.(4,10,4,10);
  T.cancelLast?.setFixedSize?.(L.undo.width,L.undo.height);
  T.commitOrders?.setFixedSize?.(L.commit.width,L.commit.height);
  const inset=L.side>=184 ? Math.min(84,L.bottom.height-18,L.side*.32) : 0;
  const info={x:L.selected.x+inset,width:L.selected.width-inset,height:16};
  fitHudText(T.selectedName,{...info,y:L.bottom.y+L.bottom.height*.08},font);
  fitHudText(T.selectedHealth,{...info,y:L.bottom.y+L.bottom.height*.08+(L.showDetail?23:20)},font-1);
  fitHudText(T.zoomOut,{x:zoomX-44,y:zoomY,width:40,height:40},20);
  fitHudText(T.zoomIn,{x:zoomX+4,y:zoomY,width:40,height:40},20);
  T.zoomOut?.setPadding?.(4,6,4,6);
  T.zoomIn?.setPadding?.(4,6,4,6);
  T.zoomOut?.setFixedSize?.(40,40);
  T.zoomIn?.setFixedSize?.(40,40);
  const icons=[A.royalDecree,A.holdTheCrown,A.sovereignLine,A.imperialGambit];
  const spacing=L.ability.width/4;
  const size=Math.min(L.showDetail?46:40,spacing-3);
  icons.forEach((item,i)=>art(item,{x:L.ability.x+(i+.5)*spacing-size/2,y:L.ability.y-size/2,width:size,height:size}));
  const recruits=[A.pawn,A.knight,A.bishop,A.rook];
  const recruitSize=Math.min(compact?39:L.bottom.height-44,L.deploy.width/4);
  recruits.forEach((item,i)=>art(item,{x:L.deploy.x+(i+.5)*L.deploy.width/4-recruitSize/2,y:compact?height-85-recruitSize/2:L.bottom.y+(L.bottom.height-recruitSize)/2+2,width:recruitSize,height:recruitSize}));
  ['pawn','knight','bishop','rook'].forEach((kind,index)=>fitHudText(T[`${kind}Cost`],{
    x:L.deploy.x+index*L.deploy.width/4,y:compact?height-67:height-21,width:L.deploy.width/4,height:16,
  },font-1));
  scene.recruitTouchZones?.forEach((zone: any,index: number)=>{
    art(zone,{x:L.deploy.x+index*L.deploy.width/4,y:compact?height-109:L.deploy.y+18,width:L.deploy.width/4,height:compact?59:L.deploy.height-18});
    zone?.setDepth?.(200030);
  });
  if(compact){
    for(const key of ['victoriaName','victoriaHealth','enemyName','enemyHealth','deployLabel']) T[key]?.setVisible?.(false);
    const info={x:6,y:L.bottom.y+26,width:width/2-8,height:18};
    fitHudText(T.selectedName,info,font);
    fitHudText(T.selectedHealth,{...info,x:width/2},font-1);
    const room=L.bottom.height>=155;
    T.selectedName?.setVisible?.(room);T.selectedHealth?.setVisible?.(room);
    L.showDetail=false;
    if(!room)L.guide.y=L.bottom.y;
  }
  scene.royalGuideHeadline?.setVisible?.(false);
  fitHudText(scene.royalGuideInstruction,L.guide,font);
  fitHudText(scene.royalGuideDetail,L.detail,font-2);
  scene.royalGuideDetail?.setVisible?.(L.showDetail);
}
