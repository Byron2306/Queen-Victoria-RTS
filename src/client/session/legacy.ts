import type { Coord, WorldState } from '../../sim/types';
import { fortificationsFor } from '../../sim/fortifications';
import { isTileObserved } from '../../sim/intelligence';
import type { BannerState } from '../../sim/polarity';
import type { Cue } from '../render/order-playback';
import { identity, type Company } from './company';

export type Scar = {cell:Coord,kind:'shield'|'standard'|'ruin',royal:boolean};
export interface Legacy {
  scars:Scar[];
  lessons:Partial<Record<'raids'|'works'|'fires',number>>;
  origins?:Partial<Record<'raids'|'works'|'fires',string>>;
  letters:string[];
  response?:{profile:'executioner'|'economist'|'architect',rounds:number};
}
export const freshLegacy=():Legacy=>({scars:[],lessons:{},letters:[]});
export function nextField(old:Legacy):Legacy {
  return {...old,scars:[]};
}

const banners=(w:WorldState)=>(w.territory as {banners?:Record<string,BannerState>}).banners??{};

// Only record losses seen on the field. The King can count his own dead,
// but may identify an attacker or a new construction only through his scouts.
export function remember(old:Legacy,cues:readonly Cue[],before:WorldState,after:WorldState,place:string):Legacy {
  const next:Legacy={...old,lessons:{...old.lessons},scars:[...old.scars]};
  if (old.response) {
    if (old.response.rounds>1) next.response={...old.response,rounds:old.response.rounds-1};
    else delete next.response;
  }
  const mark=(cell:Coord,kind:Scar['kind'],royal:boolean)=>{
    next.scars=next.scars.filter(s=>s.cell.x!==cell.x || s.cell.y!==cell.y);
    next.scars.push({cell,kind,royal});
  };
  const lessons=next.lessons;
  for (const cue of cues) {
    const victim=cue.target && cue.before.units[cue.target];
    if (victim && !cue.after.units[victim.id] && !cue.after.brotherhood?.down[victim.id]) {
      mark(victim.position,'shield',victim.faction==='victoria');
      if (victim.faction==='obsidian' && cue.faction==='victoria') lessons.raids=(lessons.raids??0)+1;
    }
    if (cue.action==='build_fortification' && cue.faction==='victoria' &&
      cue.highlight?.some(cell=>isTileObserved(cue.after,'obsidian',cell))) lessons.works=(lessons.works??0)+1;
  }
  for (const [id,fort] of Object.entries(fortificationsFor(before))) {
    if (!fortificationsFor(after)[id] && (fort.faction==='victoria'||isTileObserved(before,'victoria',fort.cell)))
      mark(fort.cell,'ruin',fort.faction==='victoria');
  }
  for (const [id,b] of Object.entries(banners(before))) {
    if (!banners(after)[id] && (b.faction==='victoria'||isTileObserved(before,'victoria',b.cell)))
      mark(b.cell,'standard',b.faction==='victoria');
  }
  next.scars=next.scars.slice(-64);
  for (const node of Object.values(after.territory.nodes)) {
    if (node.owner==='victoria' && before.territory.nodes[node.id]?.owner!=='victoria' &&
      (before.territory.nodes[node.id]?.owner==='obsidian'||isTileObserved(after,'obsidian',node.center)))
      lessons.fires=(lessons.fires??0)+1;
  }
  const origins={...old.origins};
  for (const key of ['raids','works','fires'] as const) {
    if (lessons[key] && !origins[key]) origins[key]=place;
  }
  next.origins=origins;
  const answer=(key:keyof Legacy['lessons'],profile:NonNullable<Legacy['response']>['profile'],words:string)=>{
    if (next.response || (lessons[key]??0)<2) return;
    lessons[key]=(lessons[key]??0)-2;
    const origin=origins[key];
    const recall=origin && origin!==place?'Did you think I had forgotten '+origin+'? ':'';
    if (!lessons[key]) delete origins[key];
    next.response={profile,rounds:3};
    next.letters=[place+' · Round '+before.turn.round+' · '+profile+'\n“'+recall+words+'”',...old.letters].slice(0,8);
  };
  const repeated=(profile:string)=>old.letters.some(l=>l.includes(' · '+profile+'\n'));
  answer('raids','architect',repeated('architect')?
    'The last wall cost me stone. The next will cost you blood.':'Two empty chairs at my table. I have bricked up the door you came through.');
  answer('works','economist',repeated('economist')?
    'Stone is so very heavy. Gold travels faster.':'Another wall? My riders will take the gold that pays your masons.');
  answer('fires','executioner',repeated('executioner')?
    'Every beacon casts a shadow. Tell your sentries to stand closer.':'I counted two flames. Which of your little torchbearers rides alone?');
  return next;
}

export function honours(previous:Company,company:Company) {
  return Object.values(company).filter(r=>!r.lost && (r.medals?.length??0)>(previous[r.id]?.medals?.length??0))
    .map(r=>({...r,medals:r.medals!.slice(previous[r.id]?.medals?.length??0)}));
}

export function friendshipNews(previous:Company,company:Company) {
  const news:string[]=[];
  for (const r of Object.values(company)) {
    if (!r.friend || (r.bond??0)<3 || r.lost) continue;
    const pair=identity(r.id).name+' & '+identity(r.friend).name;
    if (company[r.friend]?.lost && !previous[r.friend]?.lost)
      news.push(identity(r.id).name+' · “I still turn to tell '+identity(r.friend).name+' the watch is over.”');
    else if (r.id<r.friend && r.bond!==previous[r.id]?.bond && (r.bond===3 || r.bond===6))
      news.push(pair+(r.bond===6?' · Sworn companions':' · Friends'));
  }
  return news;
}
