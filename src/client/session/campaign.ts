import {Checkpoints,validCheckpoint} from './checkpoints';
import {carryGrudges} from '../../sim/grudge';
import {prepare} from '../../sim/thinking';
import {openGates,breaches} from '../../sim/war';
import {succession} from '../../sim/dynasty';
import {network} from '../../sim/intrigue';
import {convene} from '../../sim/council';
import { newField } from '../../sim/wildfire';
import { waterways } from '../../sim/rivers';
import {campaignCenter} from '../../sim/nodes';
import { landscape } from '../../sim/terrain';
import { freshLegacy, nextField, type Legacy } from './legacy';
import { muster, withCompany, type Company } from './company';
import { fortifyChapter, reservedForWorks } from './battlefields';
import { createPhase6SkirmishWorld } from './skirmish';
import { refreshAllIntelligence } from '../../sim/intelligence';
import { createWorld } from '../../sim/world';
import { resolveRankUps } from '../../sim/rank';
import { applyTriptychOpeningFortifications } from '../../sim/triptych-opening';
import { applyTriptychOpeningTerritory } from '../../sim/triptych-territory';
import { capacityUsage } from '../../sim/economy';
import type { WorldState, UnitState } from '../../sim/types';

export const chapters = [
  {title:'The Western March', rival:'conqueror', goal:'Capture one beacon and hold it at round end.'},
  {title:'The Iron Crossing', rival:'architect', goal:'Hold two beacons at round end, including a Crown beacon.'},
  {title:'The Obsidian Throne', rival:'strategist', goal:'Defeat the King, breach two forts and hold four beacons, or breach four and hold three including a Crown.'},
  {title:'The Lantern Fleet', rival:'economist', goal:'Hold the southern Crown beacon and one minor beacon at dusk.'},
  {title:'The Hollow Road', rival:'executioner', goal:'Open three minor beacons at dusk, then hold two for four more dusks. Story ends at the first evacuation.'},
] as const;

export interface Campaign {
  crown?:import('./coronation').Crown;
  road?:import('./roads').Road;
  route?:import('./overworld').March[];
  legacy:Legacy;
  openingLegacy:Legacy;
  company:Company;
  openingCompany:Company;
  chapter:number;
  start:WorldState;
  world:WorldState;
}

export function wonChapter(chapter:number, world:WorldState) {
  if (world.match.status!=='active') return world.match.victor==='victoria';
  if(!openGates(world)) return false;
  const nodes = Object.values(world.territory.nodes).filter(n=>n.owner==='victoria' && !n.contested);
  if(chapter===3) return nodes.some(n=>n.kind==='crown'&&n.center.y>16)&&nodes.some(n=>n.kind==='minor');
  if(chapter===4){
    const count=nodes.filter(n=>n.kind==='minor').length;
    if(!world.council?.war || world.difficulty==='story')return count>=3;
    return count>=2 && (world.council.war.evacuated??0)>=5;
  }
  if(chapter===2 && breaches(world)>=4 && nodes.length>=3 && nodes.some(n=>n.kind==='crown'))return true;
  return chapter===0 ? nodes.length>=1 : chapter===1 ? nodes.length>=2 && nodes.some(n=>n.kind==='crown') : nodes.length>=4;
}

export function beginChapter(chapter=0, prior?:WorldState, priorCompany:Company={}, history:Legacy=freshLegacy()): Campaign {
  const scenario = chapters[chapter]!;
  let world = createPhase6SkirmishWorld();
  const terrain=landscape(chapter);
  if (prior) {
    // Preserve identities (including promoted pawns) and rebuild opening occupancy
    // from survivors. The sovereign and Victoria always return for the next map.
    const opening = Object.values(world.units);
    const evacuated=Object.values(prior.brotherhood?.down??{});
    const troops = [...Object.values(prior.units),...evacuated.map(d=>d.unit)].filter(u=>u.faction==='victoria' && u.kind!=='king' && u.kind!=='queen');
    const positions = opening.filter(u=>u.faction==='victoria' && u.kind!=='king' && u.kind!=='queen').map(u=>u.position);
    for (const x of [5,3,1]) for (let y=12;y<=19;y++) {
      if(terrain[x+','+y]==='mountain'||reservedForWorks(chapter,x,y))continue;
      positions.push({x,y});
    }
    const units: UnitState[] = opening.filter(u=>u.faction==='obsidian' || u.kind==='king' || u.kind==='queen');
    troops.forEach((u,i)=>units.push({...u,position:positions[i]!}));
    const fresh = createWorld(units,{topologyId:'triptych-v2',heroIds:{victoria:'victoria-queen'},aiFactions:['obsidian']});
    const military = {...fresh.military};
    for (const u of units) if (u.faction==='victoria' && prior.military[u.id]) military[u.id]=prior.military[u.id]!;
    for(const d of evacuated) military[d.unit.id]=d.military;
    const records={...prior.brotherhood?.records};
    for(const [id,r] of Object.entries(records)) {
      const copy={...r};
      delete copy.stand;
      delete copy.held;
      delete copy.ralliedRound;
      delete copy.warned;
      delete copy.recovered;
      delete copy.savedBy;
      delete copy.release;
      delete copy.ralliedBy;
      delete copy.vendetta;
      records[id]=copy;
    }
    const hero = prior.heroes.victoria;
    const {queues,ready,nextEntryOrdinal} = prior.production;
    world = resolveRankUps({
      ...applyTriptychOpeningFortifications(applyTriptychOpeningTerritory(fresh)),
      startingCapacity:Math.max(8,capacityUsage(prior,'victoria')),
      military,brotherhood:{records,down:{}},
      economy:{crownPower:{victoria:10,obsidian:10}},
      production:{...fresh.production,queues:{victoria:queues.victoria.map(q=>({...q,queuedRound:0})),obsidian:[]},
        ready:{victoria:ready.victoria,obsidian:[]},nextEntryOrdinal:{victoria:nextEntryOrdinal.victoria,obsidian:1}},
      heroes:{...fresh.heroes,victoria:{...fresh.heroes.victoria,level:hero.level,xp:hero.xp}},
    });
  }
  const nodes=Object.fromEntries(Object.entries(world.territory.nodes).map(([id,n])=>
    [id,{...n,center:campaignCenter(chapter,id,n.center)}]));
  world={...world,territory:{...world.territory,nodes}};
  world = fortifyChapter({...world,...(prior?.difficulty?{difficulty:prior.difficulty}:{}),field:newField(chapter), rivers:waterways(chapter), terrain},chapter);
  world = refreshAllIntelligence({...world,ai:{...world.ai,obsidian:{...world.ai.obsidian,profile:scenario.rival,
    ...(prior?.ai.obsidian.grudge?{grudge:carryGrudges(prior.ai.obsidian.grudge)}:{}),
    ...(prior?.ai.obsidian.study?{study:prepare(prior.ai.obsidian.study)}:{})}}});
  const company=muster(world,priorCompany);
  world=withCompany({...world,council:convene(chapter,prior?.council)},company);
  const legacy=nextField(history);
  return {legacy,openingLegacy:legacy,chapter,start:world,world,company,openingCompany:company};
}

export const checkpoints=new Checkpoints(decodeCampaign);
export let campaign:Campaign|null = null;
export let saveFailed = false;
export function readCampaign():Campaign|null {
  return checkpoints.load();
}
export function decodeCampaign(raw:string|null):Campaign|null {
  try {
    const data = JSON.parse(raw || 'null') as Campaign|null;
    if(!data||!validCheckpoint(data)||data.crown&&!wonChapter(2,data.world))return null;
    if(!data.world.council) data.world={...data.world,council:convene(data.chapter)};
    if(!data.start.council) data.start={...data.start,council:convene(data.chapter)};
    for(const key of ['start','world'] as const) {
      const w=data[key],c=w.council!;
      if(!c.network || !c.dynasty) data[key]={...w,council:{...c,network:c.network??{...network(data.chapter),due:w.turn.round+3},dynasty:c.dynasty??succession(data.chapter,undefined,w.turn.round)}};
    }
    data.legacy ??= freshLegacy();
    data.openingLegacy ??= freshLegacy();
    data.openingCompany ??= muster(data.start);
    data.company ??= muster(data.world);
    if(!data.world.brotherhood) data.world=withCompany(data.world,data.company);
    if(!data.start.brotherhood) data.start=withCompany(data.start,data.openingCompany);
    return data;
  } catch {return null;}
}
export function setCampaign(next:Campaign) {
  campaign=next;
  saveFailed=!checkpoints.save(next);
  return !saveFailed;
}
export function checkpoint(world:WorldState,company:Company,legacy=campaign?.legacy??freshLegacy()) {
  if (campaign && campaign.world!==world) setCampaign({...campaign,world,company,legacy});
}
