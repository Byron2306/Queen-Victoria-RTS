import {tileId} from './board-topology';
import type {Coord, Faction, WorldState} from './types';

const skies=[
  ['leaves','mist','storm','torchlight'],
  ['snow','storm','mist','torchlight'],
  ['sparks','torchlight','storm','mist'],
  ['storm','leaves','mist','torchlight'],
  ['mist','torchlight','leaves','storm']
] as const;
export function sky(chapter:number,round:number) {
  // Repeatable forecasts for saves and replays. Later seasons rotate
  // the middle fronts while preserving each chapter's opening weather.
  const cycle=Math.floor((round-1)/8);
  const phase=Math.floor((round-1)/2)%4;
  const index=phase===0 ? 0 : 1+(phase-1+cycle+Math.floor(cycle/3))%3;
  return skies[chapter]![index]!;
}
const names={leaves:'Autumn gale',mist:'Mist',storm:'Downpour',snow:'Snow',sparks:'Ember wind',torchlight:'Night wind'};
const winds=[{x:1,y:0,arrow:'↓'},{x:0,y:1,arrow:'←'},{x:-1,y:0,arrow:'↑'},{x:0,y:-1,arrow:'→'}];
export type LandOrder='ignite'|'fell'|'douse'|'restore';
type Damage='fire'|'ash'|'stumps'|'crater'|'saplings'|'meadow';
type Patch={kind:Damage;left:number};
export type Field={chapter:number;patches:Readonly<Record<string,Patch>>};
export function newField(chapter:number):Field{
  const patches:Record<string,Patch>={};
  if(chapter===2){
    // Broken districts between the two fort lines. Engineers can reclaim
    // these sites early, otherwise the scars fade during the siege.
    for(const [x,y] of [[5,14],[5,15],[6,14],[3,17],[3,18],[4,18]] as const){
      patches[x+','+y]=patches[(31-x)+','+(31-y)]={kind:'crater',left:12};
    }
  }
  return {chapter,patches};
}
export const patchAt=(w:WorldState,c:Coord)=>w.field?.patches[tileId(c)];
export const burning=(w:WorldState,c:Coord)=>patchAt(w,c)?.kind==='fire';
export const climate=(w:WorldState)=>w.field && sky(w.field.chapter,w.turn.round);
export const wet=(w:WorldState)=>climate(w)==='storm'||climate(w)==='snow';
export const fireLoss=(w:WorldState,c:Coord)=>burning(w,c)&&!wet(w)?12:0;
export function coord(key:string):Coord {
  const [x,y]=key.split(',').map(Number);
  return {x:x!,y:y!};
}
function wind(round:number) {return winds[(Math.floor((round-1)/2)+Math.floor((round-1)/8))%4]!;}
export function forecastSky(chapter:number,round:number) {
  const mode=sky(chapter,round);
  return names[mode]+(mode==='snow'||mode==='storm'?' · quenches fires':mode==='mist'?' · −1 sight': ' '+wind(round).arrow);
}
export const patchNames={fire:'Wildfire',ash:'Burnt wood',stumps:'Firebreak',crater:'Siege crater',saplings:'Young forest',meadow:'New grass'};
export function groundReport(w:WorldState,c:Coord) {
  const p=patchAt(w,c);
  if(!p) return '';
  return patchNames[p.kind]+' · '+p.left+(p.kind==='fire'?' rounds left · −12 HP':' ticks to next stage');
}
export function workLand(w:WorldState,faction:Faction,id:string,c:Coord,kind:LandOrder):WorldState|null {
  const u=w.units[id], field=w.field;
  if(!field || !u || u.faction!==faction || !w.combat[id]?.health ||
    Math.max(Math.abs(u.position.x-c.x),Math.abs(u.position.y-c.y))>1) return null;
  const k=tileId(c), p=field.patches[k];
  const patches={...field.patches};
  if(kind==='douse') {
    if(p?.kind!=='fire') return null;
    patches[k]={kind:'ash',left:3};
  } else if(kind==='restore') {
    if(!p || p.kind==='fire') return null;
    delete patches[k];
  } else {
    if(p || w.terrain?.[k]!=='forest' || w.occupancy[k] || (kind==='ignite' && wet(w))) return null;
    patches[k]=kind==='ignite'?{kind:'fire',left:2}:{kind:'stumps',left:5};
  }
  return {...w,field:{...field,patches}};
}

export function devastate(w:WorldState,c:Coord):WorldState {
  const k=tileId(c);
  if(!w.field || w.rivers?.[k] || w.terrain?.[k]==='mountain') return w;
  const forest=w.terrain?.[k]==='forest';
  const patch:Patch=forest&&!wet(w)&&!patchAt(w,c)?{kind:'fire',left:2}:{kind:forest?'ash':'crater',left:4};
  return {...w,field:{...w.field,patches:{...w.field.patches,[k]:patch}}};
}

// Only the current front can ignite trees. Newly ignited cells get a full
// command phase before dealing damage, independent of map insertion order.
export function threatenedWoods(w:WorldState) {
  const result=new Set<string>();
  if(!w.field || wet(w) || climate(w)==='mist') return result;
  const next=sky(w.field.chapter,w.turn.round+1);
  if(next==='storm'||next==='snow') return result;
  const d=wind(w.turn.round);
  for(const [k,p] of Object.entries(w.field.patches)) {
    if(p.kind!=='fire') continue;
    const c=coord(k);
    const offsets=[d,{x:d.y,y:-d.x},{x:-d.y,y:d.x}];
    for(const offset of offsets) {
      const target=tileId({x:c.x+offset.x,y:c.y+offset.y});
      if(w.terrain?.[target]!=='forest'||w.field.patches[target]||w.rivers?.[target]) continue;
      result.add(target);
      if(climate(w)!=='sparks') break;
    }
  }
  return result;
}

export function advanceField(w:WorldState):WorldState {
  const field=w.field;
  if(!field) return w;
  const patches:Record<string,Patch>={};
  const next=sky(field.chapter,w.turn.round+1);
  const rain=next==='storm'||next==='snow';
  for(const [k,p] of Object.entries(field.patches)) {
    const left=p.left-(wet(w)?2:1);
    if(p.kind==='fire' && (rain||wet(w)||left<=0)) patches[k]={kind:'ash',left:4};
    else if(left>0) patches[k]={...p,left};
    else if(p.kind==='ash'||p.kind==='stumps') patches[k]={kind:'saplings',left:2};
    else if(p.kind==='crater') patches[k]={kind:'meadow',left:2};
  }
  if(!rain) {
    for(const k of threatenedWoods(w)) patches[k]={kind:'fire',left:2};
    // Lightning at the trailing edge of a storm strikes a mirrored pair
    // of wild groves. Selection uses public terrain only.
    if(climate(w)==='storm') {
      const groves=Object.keys(w.terrain??{}).filter(k=>{
        const {x,y}=coord(k);
        return x>=8 && x<16 && w.terrain?.[k]==='forest' && w.terrain?.[tileId({x:31-x,y:31-y})]==='forest';
      }).sort();
      const site=groves.length ? groves[Math.floor(w.turn.round/8)%groves.length] : undefined;
      if(site) {
        const {x,y}=coord(site);
        for(const k of [site,tileId({x:31-x,y:31-y})]) if(!field.patches[k]) patches[k]={kind:'fire',left:2};
      }
    }
  }
  return {...w,field:{...field,patches}};
}
