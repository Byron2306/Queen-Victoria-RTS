import type {Campaign} from './campaign';
import type {WorldState} from '../../sim/types';
import {strategicTiles,topologyForWorld} from '../../sim/territory';
import {TRIPTYCH_V2_CAPTURE_NODES,campaignCenter} from '../../sim/nodes';
import {levels} from '../../sim/difficulty';

const primary='victoria.campaign.v1';
const previous=primary+'.previous';
const index=(n:number)=>Number.isInteger(n)&&n>=0&&n<=4;
const strings=(list:unknown)=>Array.isArray(list)&&list.every(item=>typeof item==='string');

function validWorld(w:WorldState,chapter:number){
  if(w.width!==32||w.height!==32||!Number.isSafeInteger(w.turn.round)||w.turn.round<1||
    !Number.isSafeInteger(w.tick)||w.tick<0||!w.turn.royalCommandsRemaining||
    !['active','victoria_won','obsidian_won','draw'].includes(w.match.status)||
    (w.match.status==='active'&&w.turn.phase!=='victoria_command')||
    w.match.victor!==(w.match.status==='victoria_won'?'victoria':w.match.status==='obsidian_won'?'obsidian':null)||
    (w.difficulty!==undefined&&!Object.hasOwn(levels,w.difficulty)))return false;
  if(w.council&&(w.council.chapter!==chapter||!Array.isArray(w.council.history)||
    !w.council.loyalty||!strings(w.council.resolved)||
    (w.council.network&&!w.council.network.memory)||
    (w.council.dynasty&&!w.council.dynasty.relations)||
    (w.council.quest&&w.council.quest.id!==chapter)||
    (w.council.war&&!strings(w.council.war.gates))))return false;
  if(w.brotherhood&&(!w.brotherhood.down||!w.brotherhood.records))return false;
  const map=topologyForWorld(w);
  if(!('tiles' in w.territory) || !w.territory.tiles)return false;
  const tiles=strategicTiles(w);
  for(const {x,y} of map.allPlayableCells()){
    const id=`${x},${y}` as const;
    const tile=tiles[id];
    if(!tile || tile.x!==x || tile.y!==y || tile.id!==id ||
      !['neutral','victoria','obsidian'].includes(tile.factionControl) ||
      !['white','black'].includes(tile.polarity))return false;
    for(const side of ['victoria','obsidian'] as const){
      const intel=w.intelligence.byFaction[side][id];
      if(!intel || !['unknown','observed','remembered'].includes(intel.visibility))return false;
    }
  }
  for(const side of ['victoria','obsidian'] as const){
    if(!Number.isSafeInteger(w.turn.royalCommandsRemaining[side])||w.turn.royalCommandsRemaining[side]<0||
      !Array.isArray(w.production.queues[side])||!Array.isArray(w.production.ready[side])||
      !w.heroes[side]?.abilities||!w.ai[side]||!w.intelligence.byFaction[side]||
      !Number.isSafeInteger(w.economy.crownPower[side])||w.economy.crownPower[side]<0)return false;
    const king=w.match.sovereigns[side].kingId;
    if(w.match.status==='active'&&(!king||w.units[king]?.kind!=='king'||w.units[king]?.faction!==side))return false;
  }
  if(Object.keys(w.occupancy).length!==Object.keys(w.units).length)return false;
  for(const [id,u] of Object.entries(w.units)){
    const {x,y}=u.position;
    if(!Number.isInteger(x)||!Number.isInteger(y)||id!==u.id||!map.isPlayableCell(x,y)||w.occupancy[x+','+y]!==id||
      !['victoria','obsidian'].includes(u.faction)||!['king','queen','bishop','rook','knight','pawn'].includes(u.kind)||
      !Number.isFinite(w.combat[id]?.health)||!w.military[id])return false;
  }
  for(const [id,n] of Object.entries(TRIPTYCH_V2_CAPTURE_NODES)){
    const actual=w.territory.nodes[id];
    const center=campaignCenter(chapter,id,n.center);
    // Retain existing saves with the original Crown locations.
    if(!actual||actual.id!==id||actual.kind!==n.kind||((actual.center.x!==n.center.x||actual.center.y!==n.center.y)&&(actual.center.x!==center.x||actual.center.y!==center.y))||
      ![null,'victoria','obsidian'].includes(actual.owner))return false;
  }
  return !!w.supply.exposureRoundsByUnit&&Array.isArray(w.pendingOrders)&&Array.isArray(w.promotions.pending);
}

// Check both the current battle and the independent retry snapshot before loading.
export function validCheckpoint(run:Campaign){
  if(!index(run.chapter)||!validWorld(run.start,run.chapter)||!validWorld(run.world,run.chapter)||
    run.start.difficulty!==run.world.difficulty||run.start.turn.round>run.world.turn.round)return false;
  const {road,route,crown}=run;
  if(road&&(!index(road.step)||!index(road.from)||!strings(road.log)||road.step===3&&!road.scouted||
    run.world.council?.war||run.world.turn.round!==1||crown))return false;
  if(route&&(!Array.isArray(route)||(run.chapter===2&&route.length<4)||route[0]?.id!==0||route.at(-1)?.id!==run.chapter||
    new Set(route.map(m=>m.id)).size!==route.length||route.some(m=>!index(m.id)||
      (m.id===0?m.via!=='home':m.id===2?m.via!=='siege'||run.chapter!==2:!['passage','accord','war'].includes(m.via)))))return false;
  if(crown&&(run.chapter!==2||!['queen','brother','union','estates','isolde'].includes(crown.id)||
    typeof crown.story!=='string'||typeof crown.ruler!=='string'||!index(crown.art)))return false;
  if(crown?.tribute!==undefined && (typeof crown.tribute!=='string' ||
    (crown.tribute!=='company' && (!run.company||!Object.hasOwn(run.company,crown.tribute)||run.company[crown.tribute]!.deserted))))return false;
  for(const roll of [run.company,run.openingCompany]){
    if(roll&&(Array.isArray(roll)||Object.entries(roll).some(([id,s])=>id!==s.id||!strings(s.memories)||!strings(s.battles))))return false;
  }
  for(const legacy of [run.legacy,run.openingLegacy]){
    if(legacy&&(!Array.isArray(legacy.scars)||!legacy.lessons||!strings(legacy.letters)))return false;
  }
  return true;
}

type Decode=(raw:string|null)=>Campaign|null;
export class Checkpoints {
  private expected:string|null|undefined;
  private good=false;
  notice='';

  constructor(private decode:Decode){}

  load(){
    this.notice='';
    try{
      this.expected=localStorage.getItem(primary);
      const run=this.decode(this.expected);
      this.good=!!run;
      if(run)return run;
      const old=localStorage.getItem(previous);
      const backup=this.decode(old);
      if(backup)this.notice='The latest save could not be read. Your previous checkpoint is ready to resume.';
      else if(this.expected!==null||old!==null)this.notice='Neither checkpoint could be read. Import a backup or start a new campaign.';
      return backup;
    }catch{
      this.notice='Browser storage is unavailable. Export a backup before leaving.';
      return null;
    }
  }

  // Looking at the backup must never reset the stale-tab guard.
  previousSave(){
    try{
      const old=localStorage.getItem(previous);
      return this.good && old && old!==this.expected ? this.decode(old) : null;
    }catch{return null;}
  }

  restorePrevious(run:Campaign){
    const old=this.previousSave();
    if(!old || JSON.stringify(old)!==JSON.stringify(run)){
      this.notice='The recovery copy changed. Reload before restoring.';
      return false;
    }
    return this.save(old);
  }

  save(run:Campaign){
    try {
      const raw=JSON.stringify(run);
      if(!this.decode(raw)){
        this.notice='This checkpoint failed validation. The earlier save is unchanged.';
        return false;
      }
      const current=localStorage.getItem(primary);
      if(this.expected!==undefined&&current!==this.expected){
        this.notice='Another tab changed this campaign. Export this game before reloading.';
        return false;
      }
      if(raw!==current){
        // Never rotate an unreadable primary over a known-good recovery copy.
        const rotate=current && (this.expected===undefined?this.decode(current):this.good);
        const old=rotate?localStorage.getItem(previous):null;
        if(rotate)localStorage.setItem(previous,current);
        try{localStorage.setItem(primary,raw);}
        catch(error){
          // A failed primary write must not silently destroy the older fallback.
          if(rotate && old!==null && localStorage.getItem(primary)===current &&
            localStorage.getItem(previous)===current)localStorage.setItem(previous,old);
          throw error;
        }
      }
      this.expected=raw;
      this.good=true;
      this.notice='';
      return true;
    }catch{
      this.notice='Cannot save in this browser. Export a backup before leaving.';
      return false;
    }
  }
}
