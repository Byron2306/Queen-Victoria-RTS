import type { BattlefieldTopologyId } from './battlefield-topology-authority';
import type { CaptureNodeState, TerritoryState } from './types';
import {deriveFactionSupply} from './supply';
import {tileId} from './board-topology';
import { topologyForWorld, hasAdjacentFactionTile } from './territory';

export const DEFAULT_CAPTURE_NODES = {
  crown: { id: 'crown', kind: 'crown', center: { x: 11, y: 1 } },
  'crown-south': { id: 'crown-south', kind: 'crown', center: { x: 12, y: 22 } },
  'minor-nw': { id: 'minor-nw', kind: 'minor', center: { x: 9, y: 7 } },
  'minor-ne': { id: 'minor-ne', kind: 'minor', center: { x: 14, y: 7 } },
  'minor-w': { id: 'minor-w', kind: 'minor', center: { x: 10, y: 11 } },
  'minor-e': { id: 'minor-e', kind: 'minor', center: { x: 13, y: 12 } },
  'minor-sw': { id: 'minor-sw', kind: 'minor', center: { x: 9, y: 16 } },
  'minor-se': { id: 'minor-se', kind: 'minor', center: { x: 14, y: 16 } },
} as const;

export const TRIPTYCH_V2_CAPTURE_NODES = {
  crown: { id: 'crown', kind: 'crown', center: { x: 15, y: 1 } },
  'crown-south': { id: 'crown-south', kind: 'crown', center: { x: 16, y: 30 } },
  'minor-nw': { id: 'minor-nw', kind: 'minor', center: { x: 12, y: 10 } },
  'minor-ne': { id: 'minor-ne', kind: 'minor', center: { x: 19, y: 10 } },
  'minor-w': { id: 'minor-w', kind: 'minor', center: { x: 13, y: 15 } },
  'minor-e': { id: 'minor-e', kind: 'minor', center: { x: 18, y: 16 } },
  'minor-sw': { id: 'minor-sw', kind: 'minor', center: { x: 12, y: 21 } },
  'minor-se': { id: 'minor-se', kind: 'minor', center: { x: 19, y: 21 } },
} as const;

function captureNodesFor(topologyId: BattlefieldTopologyId) {
  return topologyId === 'triptych-v2'
    ? TRIPTYCH_V2_CAPTURE_NODES
    : DEFAULT_CAPTURE_NODES;
}

// The two pass keeps overlook the inner switchbacks in the Fjords.
export function campaignCenter(chapter:number,id:string,original:Coord):Coord {
  // The harbour beacons stand on the inner quays.
  if(chapter===3)return id==='crown'?{x:17,y:3}:id==='crown-south'?{x:14,y:28}:original;
  if(chapter!==1)return original;
  return id==='crown'?{x:17,y:5}:id==='crown-south'?{x:14,y:26}:original;
}

export function createInitialTerritoryState(
  topologyId: BattlefieldTopologyId = 'triptych-v1',
): TerritoryState {
  const source = captureNodesFor(topologyId);
  const nodes: Record<string, CaptureNodeState> = {};
  for (const id of Object.keys(source).sort()) {
    const node = source[id as keyof typeof source];
    nodes[id] = {
      id: node.id,
      kind: node.kind,
      center: { ...node.center },
      owner: null,
      capturingFaction: null,
      captureProgressTicks: 0,
      contested: false,
    };
  }
  return { nodes };
}

import type { Coord, Faction, SimEvent, WorldState } from './types';

export const NODE_CAPTURE_TICKS = 30;

export function isInsideCaptureZone(coord: Coord, node: CaptureNodeState): boolean {
  return Math.abs(coord.x - node.center.x) <= 1 && Math.abs(coord.y - node.center.y) <= 1;
}

function presentFactions(world: WorldState, node: CaptureNodeState): readonly Faction[] {
  const found = new Set<Faction>();
  for (const unit of Object.values(world.units)) {
    if (unit.kind === 'king' || !isInsideCaptureZone(unit.position, node)) continue;
    const combat = world.combat[unit.id];
    if (combat && combat.health > 0) found.add(unit.faction);
  }
  return (['victoria', 'obsidian'] as const).filter((faction) => found.has(faction));
}

function hasStrategicTileState(world: WorldState): boolean {
  return Object.prototype.hasOwnProperty.call(world.territory, 'tiles');
}

// Resolve both sides against the same supply graph for all 30 capture
// ticks. A Crown won this dusk cannot supply its own capture.
function captureLines(world:WorldState) {
  if (!world.council || world.difficulty==='story' || !hasStrategicTileState(world)) return null;
  const lines = (side:Faction)=>new Set(deriveFactionSupply(world,side).suppliedTileIds);
  return {victoria:lines('victoria'),obsidian:lines('obsidian')};
}

function suppliedFactions(
  world: WorldState,
  node: CaptureNodeState,
  factions: readonly Faction[],
  lines: ReturnType<typeof captureLines>,
): readonly Faction[] {
  // Pure node-clock fixtures can remain isolated. In actual round resolution
  // settlement has materialized tile state, and supply is then mandatory.
  if (!hasStrategicTileState(world)) return factions;

  if (lines) {
    const adjacent=topologyForWorld(world).orthogonalNeighbors(node.center.x,node.center.y);
    return factions.filter(side=>adjacent.some(p=>lines[side].has(tileId(p))));
  }
  return factions.filter((faction) =>
    hasAdjacentFactionTile(world, node.center, faction),
  );
}

function decayProgress(node: CaptureNodeState): CaptureNodeState {
  if (node.captureProgressTicks <= 0) return { ...node, capturingFaction: null, captureProgressTicks: 0 };
  const next = node.captureProgressTicks - 1;
  return { ...node, captureProgressTicks: next, capturingFaction: next === 0 ? null : node.capturingFaction };
}

function disputed(node:CaptureNodeState,present:readonly Faction[],blockade:boolean) {
  return present.length>1 || (blockade && node.owner!==null && present.some(side=>side!==node.owner));
}

// Attrition follows settlement. Release empty blockades before paying income
// without awarding a second capture clock to the survivors.
export function clearBrokenBlockades(world:WorldState):WorldState {
  if (!world.council || world.difficulty==='story') return world;
  const nodes={...world.territory.nodes};
  let changed=false;
  for(const node of Object.values(nodes)) {
    if(node.contested && !disputed(node,presentFactions(world,node),true)) {
      nodes[node.id]={...node,contested:false};
      changed=true;
    }
  }
  return changed?{...world,territory:{...world.territory,nodes}}:world;
}

export function evaluateNodeControl(world: WorldState) {
  return tickNodes(world,captureLines(world));
}

function tickNodes(world:WorldState,lines:ReturnType<typeof captureLines>): { state: WorldState; events: readonly SimEvent[] } {
  const nodes: Record<string, CaptureNodeState> = { ...world.territory.nodes };
  const events: SimEvent[] = [];

  for (const nodeId of Object.keys(nodes).sort()) {
    const original = nodes[nodeId]!;
    const present = presentFactions(world, original);
    const nowContested = disputed(original,present,!!lines);
    let node: CaptureNodeState = { ...original, contested: nowContested };
    if (nowContested && !original.contested) events.push({type:'node.contested',tick:world.tick,nodeId});
    if (present.length>1) {
      nodes[nodeId] = node;
      continue;
    }
    if (!nowContested && original.contested) events.push({ type: 'node.uncontested', tick: world.tick, nodeId });

    const factions = suppliedFactions(world, original, present, lines);
    const faction = factions[0];
    if (!faction) {
      node = decayProgress(node);
      nodes[nodeId] = node;
      continue;
    }

    if (node.owner === faction && node.captureProgressTicks === 0) {
      nodes[nodeId] = { ...node, capturingFaction: null };
      continue;
    }

    if (node.captureProgressTicks > 0 && node.capturingFaction !== faction) {
      nodes[nodeId] = decayProgress(node);
      continue;
    }

    const nextProgress = node.captureProgressTicks + 1;
    if (nextProgress < NODE_CAPTURE_TICKS) {
      nodes[nodeId] = { ...node, capturingFaction: faction, captureProgressTicks: nextProgress };
      continue;
    }

    if (node.owner && node.owner !== faction) {
      events.push({ type: 'node.neutralized', tick: world.tick, nodeId, previousOwner: node.owner, byFaction: faction });
      nodes[nodeId] = { ...node, owner: null, contested:false, capturingFaction: faction, captureProgressTicks: 0 };
      continue;
    }

    events.push({ type: 'node.captured', tick: world.tick, nodeId, owner: faction });
    nodes[nodeId] = { ...node, owner: faction, capturingFaction: null, captureProgressTicks: 0 };
  }

  return {
    state: {
      ...world,
      territory: {
        ...world.territory,
        nodes,
      },
    },
    events,
  };
}

export function evaluateNodeControlForRound(world: WorldState): { state: WorldState; events: readonly SimEvent[] } {
  let state = world;
  const events: SimEvent[] = [];

  const lines=captureLines(world);
  for (let step = 0; step < NODE_CAPTURE_TICKS; step += 1) {
    const result = tickNodes(state,lines);
    state = result.state;
    events.push(...result.events);
  }

  const freshlyCaptured = new Set(
    events
      .filter((event): event is Extract<SimEvent, { type: 'node.captured' }> => event.type === 'node.captured')
      .map((event) => event.nodeId),
  );

  if (freshlyCaptured.size > 0) {
    const nodes = { ...state.territory.nodes };
    for (const nodeId of freshlyCaptured) {
      const node = nodes[nodeId];
      if (node) nodes[nodeId] = { ...node, captureProgressTicks: 1 };
    }
    state = {
      ...state,
      territory: {
        ...state.territory,
        nodes,
      },
    };
  }

  return { state, events };
}
