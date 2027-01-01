import {beginChapter,chapters,wonChapter,type Campaign} from './campaign';
import {declarations,envoys,realms,type Realm} from '../../sim/dynasty';
import {refreshAllIntelligence} from '../../sim/intelligence';
import {placeUnit} from '../../sim/world';
import {blockedGround} from '../../sim/terrain';
import {tileId} from '../../sim/board-topology';

export const kingdoms=['Westhaven','Fjords','Obsidian','Sun Coast','Green March'] as const;
export const frontiers=[1,4,3] as const;
export const foreign=(i:number):Realm|undefined=>i===1?'Fjords':i===3?'Sun Coast':i===4?'Green March':undefined;
export type Passage='home'|'passage'|'accord'|'war'|'siege';
export interface March {id:number; via:Passage}
export const route=(run:Campaign):March[]=>run.route??(run.chapter===0?[{id:0,via:'home'}]:
  [{id:0,via:'home'},{id:run.chapter===2?1:run.chapter,via:'passage'},...(run.chapter===2?[{id:2,via:'siege'} as const]:[])]);
export const secured=(run:Campaign)=>route(run).filter(m=>m.id!==run.chapter||wonChapter(run.chapter,run.world));
export const victories=(run:Campaign)=>secured(run).filter(m=>foreign(m.id));
export function standing(run:Campaign,r:Realm) {
  const d=run.world.council!.dynasty!;
  if(d.wars?.includes(r)) return route(run).some(m=>foreign(m.id)===r)?'At war':'War declared';
  if(d.spouse===r||d.treaty===r||d.relations[r]>=65) return 'Alliance';
  if(d.relations[r]<20) return 'War declared';
  return d.relations[r]<45?'Closed border':'Open border';
}
export function options(run:Campaign,id:number):Passage[] {
  if(run.chapter===2||!wonChapter(run.chapter,run.world)||route(run).some(m=>m.id===id)) return [];
  if(id===2) return victories(run).length>=2?['siege']:[];
  const r=foreign(id);
  if(!r) return [];
  const state=standing(run,r);
  if(state==='Alliance') return ['passage'];
  if(state==='War declared'||state==='At war') return ['war'];
  return state==='Closed border'?['accord','war']:['passage','war'];
}
export function treasury(run:Campaign,id:number,via:Passage) {
  const r=foreign(id);
  const allies=victories(run).filter(m=>m.via!=='war').length;
  const alliesHere=r&&standing(run,r)==='Alliance';
  return {victoria:10+allies+(via==='accord'?-4:alliesHere?3:0),
    obsidian:10+(via==='war'?4:0)+(via==='siege'?2*(victories(run).length-allies):0)};
}
export function march(run:Campaign,id:number,via:Passage):Campaign|null {
  if(!options(run,id).includes(via)) return null;
  const next=beginChapter(id,run.world,run.company,run.legacy);
  const c=next.world.council!,d=c.dynasty!,r=foreign(id);
  const relations={...d.relations}, loyalty={...c.loyalty};
  const wars=[...(d.wars??[])];
  const crownPower=treasury(run,id,via);
  let world=next.world;
  if(r) {
    const h=envoys[r].patron;
    if(via==='war') {
      if(!wars.includes(r)) wars.push(r);
      relations[r]=0;
      for(const other of realms) if(other!==r) relations[other]=Math.max(0,relations[other]-15);
      loyalty[h]=Math.max(0,loyalty[h]-20);
      d.rival=Math.min(100,d.rival+15);
    } else {
      relations[r]=Math.min(100,Math.max(45,relations[r])+10);
      loyalty[h]=Math.min(100,loyalty[h]+10);
    }
  }
  const levies=via==='war'?[id]:via==='siege'?victories(run).filter(m=>m.via==='war').map(m=>m.id):[];
  for(const province of levies) {
    const cell=[16,18,13,19,12,17,14].map(y=>({x:26,y})).find(p=>!world.occupancy[tileId(p)]&&!blockedGround(world,p))!;
    world=placeUnit(world,{id:'obsidian-levy-'+province,kind:province===1?'knight':province===3?'rook':'bishop',faction:'obsidian',position:cell});
  }
  const dynasty={...d,wars:declarations({...d,wars,relations}),relations};
  const retaliation=dynasty.wars.filter(h=>!wars.includes(h));
  const event={chapter:id,round:1,title:chapters[id]!.title,ruling:kingdoms[id]+' · '+(via==='war'?'War declared':via==='accord'?'Safe conduct purchased':via==='siege'?'Siege begun':'Peaceful passage'),
    outcome:'Opening treasury · '+crownPower.victoria+' Crown against '+crownPower.obsidian+' · '+levies.length+' hostile levies'+(retaliation.length?' · War declared by '+retaliation.join(', '):'')};
  world=refreshAllIntelligence({...world,economy:{crownPower},council:{...c,loyalty,history:[event,...c.history],dynasty}});
  return {...next,route:[...route(run),{id,via}],world,start:world};
}
export function ending(run:Campaign) {
  const lands=victories(run);
  const wars=lands.filter(m=>m.via==='war').length;
  if(wars>=2) return 'The Iron Crown · The prince comes home under guard. Beyond the gate, two courts have sworn to avenge their dead.';
  if(wars) return 'A divided peace · The bells ring for the prince. One embassy stands empty at the feast.';
  if(lands.length===3) return 'The Concord of Five · Three envoys light the beacons. For the first time, the black towers answer in gold.';
  return 'The Lantern Peace · Two kingdoms escort the prince home. The third keeps its own counsel.';
}
