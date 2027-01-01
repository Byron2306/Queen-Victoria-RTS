import {refreshFactionIntelligence, isTileObserved} from './intelligence';
import {createFactionKnowledgeView} from './intelligence-view';
import type {TacticalOrder} from './orders';
import type {Coord, WorldState, UnitState} from './types';

export const counters = {
  siege: {tell:'Gate bombardment',name:'Iron curtain',profile:'architect',recruit:'rook',hunt:'rook',
    line:'I have masons enough to bury your guns.',plan:'Repair the walls and bring a reserve up behind the gates.',foil:'Split your fire between gates, then seize a beacon.'},
  battery: {tell:'Long volleys',name:'Cut the strings',profile:'executioner',recruit:'knight',hunt:'rook',
    line:'Your gunners never look behind them.',plan:'Send riders around the firing line and hunt rooks and bishops.',foil:'Keep a pawn behind the guns to meet his riders.'},
  cavalry: {tell:'Knight raids',name:'Hedge of spears',profile:'architect',recruit:'pawn',hunt:'knight',
    line:'Every hoofbeat tells my spears where to wait.',plan:'Close ranks ahead of the throne and concentrate fire on knights.',foil:'Draw the screen home, then take the distant beacons.'},
  escort: {tell:'Royal escort',name:'Empty throne',profile:'executioner',recruit:'bishop',hunt:'queen',
    line:'They all watch you. Who watches the roads?',plan:'Threaten both flanks of the escort and strike Victoria when exposed.',foil:'Detach a wing to catch the flanking force.'},
  wings: {tell:'Divided wings',name:'The wedge',profile:'conqueror',recruit:'rook',hunt:'bishop',
    line:'Two armies. Between them, a road to your heart.',plan:'Drive through the gap and annex the centre.',foil:'Leave a rook covering the middle file.'},
  line: {tell:'Extended line',name:'Broken lance',profile:'executioner',recruit:'knight',hunt:'bishop',
    line:'I need only turn one end of your line.',plan:'Mass against the northern or western end of the line.',foil:'Fold the exposed end back into a second rank.'},
  mass: {tell:'Close ranks',name:'Raven pincers',profile:'executioner',recruit:'bishop',hunt:'pawn',
    line:'Stay close. It saves us the trouble of a chase.',plan:'Encircle the cluster from opposite sides and pick off its screen.',foil:'Fan out before both jaws close.'},
  north: {tell:'Northern push',name:'North watch',profile:'conqueror',recruit:'rook',hunt:'knight',
    line:'Your footprints in the snow are still there.',plan:'Race for the northern beacons and reinforce the high road.',foil:'Feint north and turn south once his reserves commit.'},
  south: {tell:'Southern push',name:'Salt blockade',profile:'conqueror',recruit:'bishop',hunt:'knight',
    line:'Even the tide knows your route.',plan:'Occupy the southern road and contest the coast.',foil:'Strike the northern flank while his army marches south.'},
} as const;
export type Tactic = keyof typeof counters;
const tactics = Object.keys(counters) as Tactic[];
type RecordOfWar = {hits:number; battles:number; chapter:number; strength:number};
export interface Study {
  book:Partial<Record<Tactic,RecordOfWar>>;
  active:Tactic|null;
  opening:Tactic|null;
  round:number;
  quiet:number;
  seen:Tactic[];
}
const range=(a:Coord,b:Coord)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y));

export function formation(units:readonly UnitState[]):Set<Tactic> {
  const seen=new Set<Tactic>();
  const army=units.filter(u=>u.kind!=='king');
  if (army.filter(u=>u.position.y<=13).length>=2) seen.add('north');
  if (army.filter(u=>u.position.y>=18).length>=2) seen.add('south');
  if (seen.has('north') && seen.has('south')) seen.add('wings');
  for(const u of army) {
    const nearby=army.filter(v=>range(u.position,v.position)<=2);
    if(nearby.length>=3) seen.add(u.kind==='queen'?'escort':'mass');
    for(const axis of ['x','y'] as const) {
      const rank=army.filter(v=>v.position[axis]===u.position[axis]);
      if(rank.length>=3 && rank.some(v=>range(u.position,v.position)>=4)) seen.add('line');
    }
  }
  if(seen.has('escort')||seen.has('line')) seen.delete('mass');
  return seen;
}

// Called only for resolved orders. A hit on one's own wall is known even in fog.
export function witness(seen:Set<Tactic>,before:WorldState,after:WorldState,order:TacticalOrder) {
  if(order.faction!=='victoria') return;
  if(order.kind==='siege') seen.add('siege');
  if(order.kind!=='attack'&&order.kind!=='assault'&&order.kind!=='move') return;
  const actor=before.units[order.unitId],end=after.units[order.unitId];
  if(!actor) return;
  if(order.kind==='move') {
    if(end?.kind==='knight' && isTileObserved(after,'obsidian',end.position)) seen.add('cavalry');
    return;
  }
  if(!isTileObserved(before,'obsidian',actor.position)) return;
  if(actor.kind==='knight') seen.add('cavalry');
  const victim=before.units[order.targetUnitId];
  if(victim && (actor.kind==='rook'||actor.kind==='bishop') && range(actor.position,victim.position)>=3) seen.add('battery');
}

function favourite(book:Study['book'],choices:Tactic[]) {
  return choices.filter(t=>(book[t]?.hits??0)>=2 && (book[t]?.strength??0)>=3)
    .sort((a,b)=>book[b]!.strength-book[a]!.strength)[0]??null;
}

export function prepare(old:Study):Study {
  const book:Study['book']={};
  for(const t of tactics) {
    const entry=old.book[t];
    if(entry && entry.strength>1) book[t]={...entry,strength:entry.strength-1};
  }
  const opening=favourite(book,tactics);
  return {book,opening,active:opening,quiet:0,round:0,seen:[]};
}

export function studyTurn(world:WorldState,actions:ReadonlySet<Tactic>):WorldState {
  const court=world.council,old=world.ai.obsidian.study,round=world.turn.round;
  if(!court || old?.round===round) return world;
  const informed=refreshFactionIntelligence(world,'obsidian');
  const reads=formation(createFactionKnowledgeView(informed,'obsidian').observedEnemyUnits);
  for(const t of actions) reads.add(t);
  if(court.war?.used===round && court.history.some(h=>h.chapter===court.chapter&&h.round===round&&h.ruling==='Trebuchets')) reads.add('siege');
  const seen=tactics.filter(t=>reads.has(t));
  const book={...old?.book};
  for(const t of tactics) {
    const e=book[t];
    if(reads.has(t)) {
      book[t]={hits:(e?.hits??0)+1,battles:(e?.battles??0)+Number(e?.chapter!==court.chapter),
        chapter:court.chapter,strength:Math.min(9,(e?.strength??0)+(actions.has(t)||t==='siege'?3:2))};
    } else if(e && seen.length) {
      // Contradictory evidence is stronger than silence in the fog.
      if(e.strength<=1) delete book[t];
      else book[t]={...e,strength:e.strength-1};
    }
  }
  const quiet=old?.active && !reads.has(old.active)?old.quiet+1:0;
  const choice=favourite(book,seen);
  const active=choice??(quiet<3?old?.active??null:null);
  const study:Study={book,seen,active,opening:old?.opening??null,round,quiet:choice?0:quiet};
  return {...informed,ai:{...world.ai,obsidian:{...world.ai.obsidian,study}}};
}

export function response(w:WorldState) {
  const active=w.ai.obsidian.study?.active;
  return active && !w.match.sovereigns.obsidian.threatened ? counters[active] : undefined;
}

// Only the projected planning world may supply positions. Opening moves use
// known roads and home landmarks, never remembered unit coordinates.
export function objectives(planning:WorldState):Coord[] {
  const t=planning.ai.obsidian.study?.active;
  if(!t || !response(planning)) return [];
  const foes=Object.values(planning.units).filter(u=>u.faction==='victoria'&&u.kind!=='king')
    .sort((a,b)=>a.position.y-b.position.y||a.position.x-b.position.x);
  const focus=foes.find(u=>u.kind===counters[t].hunt)??foes[Math.floor(foes.length/2)];
  const {x,y}=focus?.position??{x:17,y:16};
  switch(t) {
    case 'siege':return [{x:23,y:14},{x:23,y:18}];
    case 'battery':return [{x:x-1,y:y-2},{x:x-1,y:y+2}];
    case 'cavalry':return [{x:24,y:15},{x:24,y:16}];
    case 'escort':return [{x,y:y-3},{x,y:y+3}];
    case 'wings':return [{x:18,y:16},{x:13,y:15}];
    case 'line':return [foes[0]?.position??{x:16,y:12},{x:15,y:11}];
    case 'mass':return [{x:x-2,y:y-4},{x:x-2,y:y+4}];
    case 'north':return [planning.territory.nodes['minor-ne']?.center??{x:19,y:10},planning.territory.nodes.crown?.center??{x:15,y:1}];
    case 'south':return [planning.territory.nodes['minor-se']?.center??{x:19,y:21},planning.territory.nodes['crown-south']?.center??{x:16,y:30}];
  }
}
