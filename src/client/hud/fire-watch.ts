import {coord, forecastSky, groundReport, patchAt, threatenedWoods, wet, type LandOrder} from '../../sim/wildfire';
import type {WorldState,Coord} from '../../sim/types';
import {showGuide} from './field-guide';

export function fireWatch(w:WorldState,centre:(c:Coord)=>void) {
  if(!w.field) return;
  const {chapter,patches}=w.field;
  const n=w.turn.round;
  const fires=Object.keys(patches).filter(k=>patches[k]!.kind==='fire');
  const exposed=[...threatenedWoods(w)];
  const next=n+2-(n-1)%2;
  const actions=fires.map(k=>({label:'Fire · '+k,run:()=>centre(coord(k))}));
  showGuide({title:forecastSky(chapter,n)+' · Round '+n,lines:[
    'Round '+next+' · '+forecastSky(chapter,next)+'     /     Round '+(next+2)+' · '+forecastSky(chapter,next+2),
    fires.length+' burning · '+exposed.length+' threatened · '+(Object.keys(patches).length-fires.length)+' recovering',
  ],actions:[...actions,{label:'Fire & recovery rules',run:()=>showGuide({title:'Fire & recovery',lines:[
    'Select a unit and tap an adjacent wood to ignite it or fell a firebreak. Tap damaged land to restore it. Each costs one order.',
    'Fire cuts supply and deals 12 HP and 1 fort damage at round end. Spreading flames give you one turn to escape or douse them. Select a troop standing in fire and tap it again to douse.',
    'Fire follows the wind or spreads sideways. Ember winds fan out. Mist stops spread and shortens rook, bishop and queen sight by one.',
    'Rain and snow extinguish fires and double recovery. Lightning can start fires as storms clear. Damaged land blocks construction until restored. Each round removes one recovery tick, or two in wet weather.',
  ]})}]});
}

export function forestOrders(w:WorldState,c:Coord,queue:(action:LandOrder)=>void,march:(()=>void)|null,reason:string) {
  const p=patchAt(w,c);
  const actions=[];
  if(march) actions.push({label:p?.kind==='fire'?'Enter fire':'March',run:march});
  if(p?.kind==='fire') actions.push({label:'Douse',run:()=>queue('douse')});
  else if(p) actions.push({label:'Restore',run:()=>queue('restore')});
  else {
    actions.push({label:'Fell firebreak',run:()=>queue('fell')});
    if(!wet(w)) actions.push({label:'Ignite',run:()=>queue('ignite')});
  }
  showGuide({title:groundReport(w,c)||'Forest · 25% ranged cover',lines:[
    forecastSky(w.field!.chapter,w.turn.round)+' · Each action costs one order.',
    p?.kind==='fire'?'Fire cuts supply. Douse to leave ash and stop the spread.':
    p?'Restore the original terrain immediately, or wait for natural recovery.':
    'Felling removes cover and blocks spread. '+(wet(w)?'Too wet to ignite.':'Fire burns for two rounds, damaging troops and forts.'),
  ],actions,reason});
}
