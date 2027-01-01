import { patchAt, threatenedWoods } from '../../sim/wildfire';
import { forecast, waterAt, submerged } from '../../sim/rivers';
import { topologyForWorld } from '../../sim/territory';
import { terrainAt } from '../../sim/terrain';
import type { Coord, WorldState } from '../../sim/types';
import { assetUrl } from '../assets/base-url';

export const benefits = {
  hill:'Hill · Rooks, bishops and queens gain 1 sight and 1 attack range.',
  forest:'Forest · Reduces direct damage from more than one square away by 25%. Green March trees screen distant troops from low ground.',
  road:'Road · Pawns can march two squares forward along a clear road. Only the landing counts for control.',
  mountain:'Mountain · Blocks movement, straight sight lines, fire and construction. Knights can leap over.',
  plain:'Open ground · Standard rules.',
};

export function survey(world:WorldState,centre:(cell:Coord)=>void) {
  const panel=document.createElement('dialog');
  panel.className='field-guide survey';
  panel.innerHTML='<button class="dismiss">Close</button><h2>Earth &amp; Stone</h2><section><canvas width="480" height="480" aria-label="Terrain and eight beacons"></canvas><div><strong>Tap the map to visit a square</strong></div></section>';
  const canvas=panel.querySelector('canvas')!;
  const g=canvas.getContext('2d')!;
  const topology=topologyForWorld(world);
  const color={forest:'#399262',hill:'#d6c157',mountain:'#b4c9ec',road:'#de8540'};
  const key=panel.querySelector('div')!;
  if(world.rivers) {
    panel.querySelector('h2')!.textContent='Blood in the Water';
    key.insertAdjacentHTML('beforeend','<p><b>'+forecast(world)+'</b></p>'+
      '<small>Gold bridges · Orange damaged · Red ruined. Select an adjacent unit and tap an empty bridge to work on it. Opposing troops within one square cut supply and halt work.</small>'+
      '<p><small>White fords stay open. Turquoise fords close for two rounds in six. Pawns can sidestep along the bank. Knights can leap water.</small></p>');
  }
  for (const [i,k] of (['forest','hill','mountain','road'] as const).entries()) {
    const row=document.createElement('p');
    const art=document.createElement('span');
    art.style.backgroundImage='url("'+assetUrl('assets/battlefield/'+(k==='road'?'causeway':'relief')+'.webp')+'")';
    art.style.backgroundSize=k==='road'?'cover':'400% 400%';
    art.style.backgroundPosition='0 '+i*100/3+'%';
    art.style.borderColor=color[k];
    row.append(art,benefits[k]);
    key.append(row);
  }
  const risks=threatenedWoods(world);
  if(world.field) {
    panel.querySelector('h2')!.textContent='Fire & Ash';
    key.insertAdjacentHTML('afterbegin','<small>Flame orange · Fire. Amber · At risk. Grey · Recovering. Tap the weather for details.</small>');
  }
  const note=document.createElement('small');
  note.textContent='White diamonds mark beacons. Terrain is public. Scouts still have to find the enemy.';
  key.append(note);
  for (const cell of topology.allPlayableCells()) {
    const kind=terrainAt(world,cell);
    g.fillStyle=kind?color[kind]:(cell.x+cell.y)%2?'#574044':'#735657';
    const water=waterAt(world,cell);
    if(water) g.fillStyle=water.kind==='bridge'?['#ef4541','#fb9125','#ffdc63'][water.hp]!:
      water.kind==='ford'?'#fff':submerged(world,cell)?'#1677ba':'#49ffe3';
    const patch=patchAt(world,cell);
    if(patch) g.fillStyle=patch.kind==='fire'?'#ff5316':'#968483';
    if(risks.has(cell.x+','+cell.y)) g.fillStyle='#ffb339';
    g.fillRect((31-cell.y)*15,cell.x*15,14,14);
  }
  g.fillStyle='white';
  for (const node of Object.values(world.territory.nodes)) {
    g.save();
    g.translate((31-node.center.y)*15+7,node.center.x*15+7);
    g.rotate(Math.PI/4);
    g.fillRect(-5,-5,10,10);
    g.restore();
  }
  canvas.onclick=e=>{
    const rect=canvas.getBoundingClientRect();
    const cell={x:Math.floor((e.clientY-rect.top)*32/rect.height),y:31-Math.floor((e.clientX-rect.left)*32/rect.width)};
    if (!topology.isPlayableCell(cell.x,cell.y)) return;
    panel.close();
    centre(cell);
  };
  panel.querySelector('button')!.onclick=()=>panel.close();
  panel.onclose=()=>panel.remove();
  document.body.append(panel);
  panel.showModal();
}
