import {tileId,type TileId} from './board-topology';
import {canUnitAttackTarget,UNIT_COMBAT_PROFILES,chebyshevDistance as dist} from './combat';
import {effectiveAttackRange} from './abilities';
import {rootDamage} from './resolve-orders';
import {validateMoveGeometry} from './geometry';
import {validateMoveKnowledge} from './knowledge-legality';
import {isTileObserved} from './intelligence';
import {canFactionClaimTile,strategicTiles,topologyForWorld} from './territory';
import {fortificationsFor} from './fortifications';
import {deriveFactionSupply} from './supply';
import {terrainAt,clearShot} from './terrain';
import {burning} from './wildfire';
import {waterAt,workBridge} from './rivers';
import {siegeDamage} from './siege';
import {isInsideCaptureZone} from './nodes';
import {captain} from './war';
import type {WorldState,Coord,UnitState} from './types';
import type {TacticalOrder} from './orders';

type Action=Extract<TacticalOrder,{kind:'attack'|'move'|'siege'|'guard'}>;
type Draft<T>=T extends Action?Omit<T,'orderId'|'issuedRound'|'commandCost'|'faction'>:never;
type Step=Draft<Action>|{kind:'demolish';unitId:string;cell:Coord};
export type Manoeuvre='assault'|'retreat'|'ambush'|'spring'|'diversion'|'thrust'|'raid'|'sacrifice'|'blockade'|'pursuit';
export interface Mission {
  kind:Manoeuvre;round:number;point:Coord;actors:string[];
}
export interface Operations {
  pending:Mission|null;
  history:{kind:Manoeuvre;round:number;resolved:number;total:number}[];
}
export interface Proposal {mission:Mission;steps:Step[];score:number}
const move=(unitId:string,destination:Coord):Step=>({kind:'move',unitId,destination});
const fire=(unitId:string,targetUnitId:string):Step=>({kind:'attack',unitId,targetUnitId});

// Only visible forts have a known function. Never use unseen node ownership
// as an enemy supply root. Remembered control still informs route estimates.
function logistics(w:WorldState,source:WorldState) {
  const known=(p:Coord)=>isTileObserved(w,'obsidian',p);
  const forts={...fortificationsFor(w)};
  for(const f of Object.values(fortificationsFor(source))) {
    if(f.faction==='obsidian'||known(f.cell)) forts[f.id]=f;
  }
  const nodes=Object.fromEntries(Object.entries(w.territory.nodes).map(([id,n])=>
    [id,known(n.center)||n.owner==='obsidian'?n:{...n,owner:null,contested:false}]));
  const territory={...w.territory,nodes,fortifications:forts};
  return {...w,territory};
}

// 'board' is the faction projection. Source is used only for identified forts.
export function grandStrategy(board:WorldState,source:WorldState,used:ReadonlySet<string>,
  reserved:ReadonlySet<string>,committed:ReadonlyMap<string,number>,budget:number):Proposal|null {
  if(!board.council || budget<1 || board.match.sovereigns.obsidian.threatened) return null;
  const w=logistics(board,source);
  const sorted=Object.values(w.units).sort((a,b)=>a.id.localeCompare(b.id));
  const foes=sorted.filter(u=>u.faction==='victoria');
  const army=sorted.filter(u=>u.faction==='obsidian'&&u.kind!=='king'&&!used.has(u.id));
  if(!army.length||foes.some(u=>u.kind==='king'&&army.some(a=>canUnitAttackTarget(w,a.id,u.id)))) return null;
  const round=w.turn.round,old=w.ai.obsidian.operations;
  const pending=old?.pending;
  const cells=topologyForWorld(w).allPlayableCells();
  const tiles=strategicTiles(w);
  const nodes=Object.values(w.territory.nodes);
  const friendly=deriveFactionSupply(w,'obsidian').suppliedTileIds;
  const hp=(u:UnitState)=>w.combat[u.id]!.health;
  const sight=foes.map(u=>({u,range:effectiveAttackRange(w,u.id)}));
  const dangerAt=new Map<string,number>();
  function danger(p:Coord) {
    const key=tileId(p);
    if(!dangerAt.has(key)) dangerAt.set(key,sight.reduce((n,{u,range})=>n+
      (dist(u.position,p)<=range && clearShot(w,u.position,p)?UNIT_COMBAT_PROFILES[u.kind].damage:0),0));
    return dangerAt.get(key)!;
  }
  const sentry=pending?.kind==='ambush' && round===pending.round+1 ?
    army.find(a=>pending.actors.includes(a.id)&&terrainAt(w,a.position)==='forest'&&!danger(a.position)):undefined;
  const reachable=new Map<string,Coord[]>();
  function moves(a:UnitState) {
    const cache=reachable.get(a.id);
    if(cache) return cache;
    const legal=cells.filter(p=>!reserved.has(tileId(p))&&!w.occupancy[tileId(p)] &&
      validateMoveKnowledge(w,'obsidian',a.position,p,a.kind).legal &&
      validateMoveGeometry(w,a,p).legal && !burning(w,p));
    reachable.set(a.id,legal);
    return legal;
  }
  const offers:Proposal[]=[];
  function offer(kind:Manoeuvre,point:Coord,score:number,...steps:Step[]) {
    if(!steps.length || steps.length>budget) return;
    const actors=steps.map(s=>s.unitId);
    if(new Set(actors).size!==actors.length) return;
    offers.push({score,steps,mission:{kind,point:{x:point.x,y:point.y},actors,round}});
  }
  // Concentrate the smallest lethal volley. A prepared trap fires only on
  // observed units that enter the approach during the following two turns.
  for(const target of foes) {
    const need=hp(target)-(committed.get(target.id)??0);
    if(need<=0) continue;
    const trap=pending?.kind==='ambush' && round<=pending.round+2 && dist(target.position,pending.point)<=2;
    const shots=army.filter(a=>(a!==sentry||trap)&&canUnitAttackTarget(w,a.id,target.id))
      .map(a=>({a,hit:rootDamage(w,a.id,target.id).damage,ready:!!trap&&pending.actors.includes(a.id)}))
      .sort((a,b)=>Number(b.ready)-Number(a.ready)||b.hit-a.hit);
    let damage=0;
    const volley:Step[]=[];
    for(const shot of shots.slice(0,Math.min(3,budget))) {
      volley.push(fire(shot.a.id,target.id));
      damage+=shot.hit;
      if(damage>=need) break;
    }
    if(shots[0]?.ready) offer('spring',target.position,165,...volley);
    else if(volley.length>=2) offer('assault',target.position,
      (damage>=need?128:65)+Math.min(18,damage/3)+(target.kind==='queen'?8:0),...volley);
  }

  for(const a of army) {
    const risk=danger(a.position);
    const cut=(w.supply.exposureRoundsByUnit[a.id]??0)>=2;
    if(!risk&&!cut) continue;
    // If one annexation can reconnect the unit this turn, hold the line.
    if(!risk && cut && canFactionClaimTile(w,'obsidian',a.position,'settlement').allowed &&
      topologyForWorld(w).orthogonalNeighbors(a.position.x,a.position.y).some(p=>friendly.includes(tileId(p)))) continue;
    if(!cut && hp(a)>Math.max(risk,UNIT_COMBAT_PROFILES[a.kind].maxHealth*.4)) continue;
    const recovery=moves(a).filter(p=>danger(p)<risk || (cut&&friendly.includes(tileId(p))&&danger(p)<=risk))
      .map(p=>({p,cost:danger(p)*3-(friendly.includes(tileId(p))?22:0)-(terrainAt(w,p)==='forest'?6:0)-p.x}))
      .sort((a,b)=>a.cost-b.cost)[0];
    if(recovery) offer('retreat',recovery.p,(risk>=hp(a)?152:96)+(a.kind==='queen'?6:0),move(a.id,recovery.p));
  }

  // Simulate removing each reachable link. A parallel supply route cancels
  // the raid unless it still strands a visible formation.
  const supplied=deriveFactionSupply(w,'victoria').suppliedTileIds;
  const fed=foes.filter(u=>supplied.includes(tileId(u.position)));
  const blocked=new Map<string,number>();
  function impact(p:Coord,a:UnitState) {
    const key=tileId(p);
    if(!fed.length || !supplied.includes(key)) return 0;
    if(!blocked.has(key)) {
      const snapshot=deriveFactionSupply({...w,occupancy:{...w.occupancy,[key]:a.id}},'victoria');
      blocked.set(key,fed.filter(v=>!snapshot.suppliedTileIds.includes(tileId(v.position))).length);
    }
    return blocked.get(key)!;
  }
  for(const a of army) {
    for(const f of Object.values(fortificationsFor(w))) {
      if(f.faction==='victoria' && f.kind==='depot' && isTileObserved(w,'obsidian',f.cell) && siegeDamage(w,a,f))
        offer('raid',f.cell,103+(f.durability===1?12:0),{kind:'siege',unitId:a.id,fortificationId:f.id});
    }
    for(const [key,span] of Object.entries(w.rivers??{})) {
      if(span.kind!=='bridge') continue;
      const p=tiles[key as TileId];
      if(!p||p.factionControl!=='victoria'||!isTileObserved(w,'obsidian',p)||!workBridge(w,'obsidian',a.id,p,'demolish')) continue;
      offer('raid',p,84+impact(p,a)*14+(span.hp===1?10:0),{kind:'demolish',unitId:a.id,cell:{x:p.x,y:p.y}});
    }
    for(const p of moves(a)) {
      const victims=impact(p,a);
      const crown=nodes.some(n=>n.kind==='crown' && n.owner==='victoria' && isInsideCaptureZone(p,n) &&
        foes.some(v=>v.kind!=='king'&&isInsideCaptureZone(v.position,n)) &&
        !sorted.some(u=>u.faction==='obsidian'&&u.kind!=='king'&&isInsideCaptureZone(u.position,n)));
      if(!victims&&!crown) continue;
      const risk=danger(p);
      if(risk>=hp(a)) {
        // A pawn is expendable only for a decisive denial, never a commander.
        if(a.kind==='pawn' && a.id!==captain(w).id && (victims>=2||crown))
          offer('sacrifice',p,119+victims*4,move(a.id,p));
      } else if(victims) offer('raid',p,96+victims*9-risk/4,move(a.id,p));
    }
  }

  if(w.difficulty!=='story' && round>=(w.difficulty==='veteran'?2:4)) {
    // The map and chapter objectives are public. Enemy positions and road
    // control below come only from the Shadow projection.
    const chapter=w.council!.chapter;
    const line=(p:Coord)=>tiles[tileId(p)]?.factionControl==='victoria';
    const adjacent=(p:Coord)=>topologyForWorld(w).orthogonalNeighbors(p.x,p.y);
    // In fog the home edge is usually unknown. Look for articulation
    // points in the remembered road network instead of assuming a root.
    // A known bypass, even one several cells away, rules out this raid.
    const corridors=new Set<TileId>();
    for(const p of Object.values(tiles)) {
      if(p.x<8 || !line(p)) continue;
      const links=adjacent(p).filter(line);
      if(links.length<2) continue;
      const seen=new Set([p.id,tileId(links[0]!)]);
      const queue=[links[0]!];
      for(const cell of queue) {
        for(const q of adjacent(cell)) {
          if(!line(q)||seen.has(tileId(q))) continue;
          seen.add(tileId(q));
          queue.push(q);
        }
        if(links.every(l=>seen.has(tileId(l)))) break;
      }
      if(links.some(l=>!seen.has(tileId(l)))) corridors.add(p.id);
    }
    const lone=foes.filter(v=>v.kind!=='king' && v.position.x>=9 &&
      !foes.some(u=>u!==v && dist(u.position,v.position)<=3));
    // Veteran commanders secure a local foothold before committing
    // their mobile reserve to a distant pass. Visible threats still override.
    const foothold=w.difficulty==='veteran' ? nodes.filter(n=>n.kind==='minor' &&
      n.center.x>w.width/2 && n.owner!=='obsidian' && !n.contested)
      .sort((a,b)=>Number(!adjacent(a.center).some(p=>friendly.includes(tileId(p))))-
        Number(!adjacent(b.center).some(p=>friendly.includes(tileId(p)))) ||
        Math.abs(a.center.y-w.height/2)-Math.abs(b.center.y-w.height/2))[0]:undefined;
    const guards=sorted.filter(u=>u.faction==='obsidian'&&u.kind!=='king');
    for(const a of army) {
      if(a===sentry || hp(a)<25) continue;
      const here=a.position;
      const firing=foes.some(v=>canUnitAttackTarget(w,a.id,v.id));
      const safe=moves(a).filter(p=>danger(p)<hp(a));
      for(const n of nodes) {
        const contact=foes.some(v=>v.kind!=='king'&&isInsideCaptureZone(v.position,n));
        const threatened=contact||n.owner==='victoria'||adjacent(n.center).some(line);
        // Patrol the western pass to the abbey or the road south to the Crown.
        const goal=foothold ? n===foothold : chapter!==0 && n.id===(chapter===4?'minor-w':'minor-sw');
        if(!threatened && !goal) continue;
        if(guards.some(g=>isInsideCaptureZone(g.position,n))) continue;
        for(const p of safe) {
          const d=dist(p,n.center);
          if(d<=1) {
            offer('blockade',n.center,(threatened?133:90)+(n.kind==='crown'?6:0)-danger(p)/3,move(a.id,p));
          } else if(!firing && d<dist(here,n.center) && hp(a)>=45 && a.kind!=='pawn') {
            const travel=Math.abs(p.x-n.center.x)+Math.abs(p.y-n.center.y);
            offer('blockade',n.center,(threatened?92:74)-travel-danger(p)/2,move(a.id,p));
          }
        }
      }
      if(!firing) {
        for(const p of safe) {
          if(corridors.has(tileId(p)) && !corridors.has(tileId(here)))
            offer('raid',p,111-danger(p)/2,move(a.id,p));
          for(const v of lone) {
            const d=dist(v.position,p);
            if(d>effectiveAttackRange(w,a.id)||!clearShot(w,p,v.position)) continue;
            offer('pursuit',v.position,108-danger(p)/2+d,move(a.id,p));
          }
        }
      }
    }
  }

  // Stage a covered firing position beside an approach, then keep the
  // sentry out of the ordinary movement pool while the trap is armed.
  const approaches=[...nodes.map(n=>n.center),...cells.filter(p=>waterAt(w,p)?.kind==='bridge')];
  const recent=(kind:Manoeuvre)=>old?.history.some(h=>h.kind===kind&&round-h.round<4);
  const forecast=w.ai.obsidian.study?.active;
  const anticipated=(lane:Coord)=>forecast==='north'?lane.y<=13:forecast==='south'?lane.y>=18:false;
  if((foes.length||forecast) && !pending && !recent('ambush')) {
    for(const a of army) {
      if(a.kind==='queen'||army.length<2||foes.some(v=>canUnitAttackTarget(w,a.id,v.id))) continue;
      const range=effectiveAttackRange(w,a.id);
      for(const p of moves(a)) {
        if(terrainAt(w,p)!=='forest'||danger(p)) continue;
        for(const lane of approaches) {
          if(dist(p,lane)>range || !clearShot(w,p,lane) || !(anticipated(lane)||foes.some(v=>dist(lane,v.position)<=6 && dist(lane,v.position)>1))) continue;
          offer('ambush',lane,70+range,move(a.id,p));
        }
      }
    }
  }
  if(sentry && pending) offer('ambush',pending.point,86,{kind:'guard',unitId:sentry.id,anchor:sentry.position});

  // Show one wing, commit the other. Only use public beacon locations.
  const approach=(a:UnitState,goal:Coord)=>moves(a).filter(p=>dist(p,goal)<dist(a.position,goal)&&danger(p)<hp(a))
    .sort((p,q)=>dist(p,goal)-dist(q,goal)||danger(p)-danger(q))[0];
  if(pending?.kind==='diversion' && round===pending.round+1) {
    const wing=army.find(u=>u.id===pending.actors[1]);
    if(wing) {
      const p=approach(wing,pending.point);
      if(dist(wing.position,pending.point)<=1)
        offer('thrust',pending.point,90,{kind:'guard',unitId:wing.id,anchor:wing.position});
      else if(p) offer('thrust',pending.point,90,move(wing.id,p));
    }
  }
  if(!pending && !recent('diversion') && round>1 && budget>=2 && army.length>=3) {
    const north=nodes.find(n=>n.id==='minor-ne')?.center,south=nodes.find(n=>n.id==='minor-se')?.center;
    if(north && south) {
      const upper=foes.reduce((n,v)=>n+(v.position.y<16?1:-1),0);
      const baitNorth=upper?upper>0:forecast==='north'||(forecast!=='south'&&Math.floor((round-2)/4)%2===0);
      const bait=baitNorth?north:south,goal=baitNorth?south:north;
      for(const decoy of army.filter(u=>u.kind==='pawn'||u.kind==='knight')) {
        const p=approach(decoy,bait);
        if(!p||dist(p,bait)>6 || nodes.some(n=>n.center===goal&&n.owner==='obsidian'&&!n.contested)) continue;
        for(const wing of army.filter(u=>u!==decoy&&u.kind!=='queen')) {
          const q=approach(wing,goal);
          if(!q||tileId(q)===tileId(p)||Math.abs(p.y-q.y)<4) continue;
          const occupied={...w.occupancy,[tileId(p)]:decoy.id};
          delete occupied[tileId(decoy.position)];
          if(!validateMoveGeometry({...w,occupancy:occupied},wing,q).legal) continue;
          // Require a credible follow-up from the new position. Only the
          // known board can be forecast and the plan is reassessed next turn.
          const advanced={...wing,position:q};
          delete occupied[tileId(wing.position)];
          occupied[tileId(q)]=wing.id;
          const future={...w,occupancy:occupied,units:{...w.units,[wing.id]:advanced,[decoy.id]:{...decoy,position:p}}};
          if(dist(q,goal)>1 && !cells.some(r=>!occupied[tileId(r)] && dist(r,goal)<dist(q,goal) &&
            !burning(w,r) && validateMoveKnowledge(w,'obsidian',q,r,wing.kind).legal &&
            validateMoveGeometry(future,advanced,r).legal && danger(r)<hp(wing))) continue;
          offer('diversion',goal,45-dist(p,bait)-dist(q,goal),move(decoy.id,p),move(wing.id,q));
        }
      }
    }
  }
  return offers.sort((a,b)=>b.score-a.score)[0]??null;
}

export function debrief(w:WorldState,proposal:Proposal,resolved:number):WorldState {
  const old=w.ai.obsidian.operations;
  const m=proposal.mission,total=proposal.steps.length;
  const pending=resolved===total && (m.kind==='diversion'||m.kind==='ambush')
    ? (m.kind==='ambush'&&old?.pending?.kind==='ambush'&&proposal.steps[0]?.kind==='guard'?old.pending:m) : null;
  const operations:Operations={pending,history:[{kind:m.kind,round:m.round,resolved,total},...old?.history??[]].slice(0,6)};
  return {...w,ai:{...w.ai,obsidian:{...w.ai.obsidian,operations}}};
}
