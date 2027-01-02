import { tileId, type TileId } from './board-topology';
import { getBattlefieldTopology, type BattlefieldTopologyId } from './battlefield-topology-authority';
import { fortificationsFor } from './fortifications';
import { bannersFor } from './polarity';
import { strategicTiles, topologyForWorld } from './territory';
import { computeFactionVisibleCells } from './vision';
import type {
  Coord,
  Faction,
  IntelligenceState,
  TileMemory,
  WorldState,
} from './types';

const UNKNOWN_MEMORY: TileMemory = {
  visibility: 'unknown',
  lastSeenRound: null,
  lastKnownPolarity: null,
  lastKnownControl: null,
  lastKnownUnitId: null,
  lastKnownFortificationId: null,
  lastKnownBannerId: null,
};

function createFactionMemory(topologyId?: BattlefieldTopologyId): Record<TileId, TileMemory> {
  const memory: Partial<Record<TileId, TileMemory>> = {};
  for (const cell of getBattlefieldTopology(topologyId).allPlayableCells()) {
    memory[tileId(cell)] = { ...UNKNOWN_MEMORY };
  }
  return memory as Record<TileId, TileMemory>;
}

export function createInitialIntelligenceState(topologyId?: BattlefieldTopologyId): IntelligenceState {
  return {
    byFaction: {
      victoria: createFactionMemory(topologyId),
      obsidian: createFactionMemory(topologyId),
    },
  };
}

export function getTileMemory(
  world: WorldState,
  faction: Faction,
  cell: Coord,
): TileMemory {
  const memory = world.intelligence.byFaction[faction][tileId(cell)];
  if (!memory) {
    throw new RangeError(`Cell ${cell.x},${cell.y} has no battlefield intelligence record`);
  }
  return memory;
}

export function isTileObserved(
  world: WorldState,
  faction: Faction,
  cell: Coord,
): boolean {
  return getTileMemory(world, faction, cell).visibility === 'observed';
}

export function isTileKnown(
  world: WorldState,
  faction: Faction,
  cell: Coord,
): boolean {
  return getTileMemory(world, faction, cell).visibility !== 'unknown';
}

// Index once per refresh, retaining the original first-match order.
function byCell(items:readonly {id:string;cell:Coord}[]){
  const ids=new Map<TileId,string>();
  for(const item of items){
    const id=tileId(item.cell);
    if(!ids.has(id))ids.set(id,item.id);
  }
  return ids;
}

export function refreshFactionIntelligence(
  world: WorldState,
  faction: Faction,
): WorldState {
  const visible = computeFactionVisibleCells(world, faction);
  const tiles=strategicTiles(world);
  const forts=byCell(Object.values(fortificationsFor(world)));
  const banners=byCell(Object.values(bannersFor(world)).sort((a,b)=>a.id.localeCompare(b.id)));
  const previous = world.intelligence.byFaction[faction];
  const next: Partial<Record<TileId, TileMemory>> = {};

  for (const cell of topologyForWorld(world).allPlayableCells()) {
    const id = tileId(cell);
    const oldMemory = previous[id] ?? UNKNOWN_MEMORY;

    if (visible.has(id)) {
      const tile=tiles[id]!;
      next[id] = {
        visibility:'observed',
        lastSeenRound:world.turn.round,
        lastKnownPolarity:tile.polarity,
        lastKnownControl:tile.factionControl,
        lastKnownUnitId:world.occupancy[id]??null,
        lastKnownFortificationId:forts.get(id)??null,
        lastKnownBannerId:banners.get(id)??null,
      };
      continue;
    }

    next[id] = oldMemory.visibility === 'observed'
      ? { ...oldMemory, visibility: 'remembered' }
      : oldMemory;
  }

  return {
    ...world,
    intelligence: {
      ...world.intelligence,
      byFaction: {
        ...world.intelligence.byFaction,
        [faction]: next as Record<TileId, TileMemory>,
      },
    },
  };
}

export function refreshAllIntelligence(world: WorldState): WorldState {
  return refreshFactionIntelligence(
    refreshFactionIntelligence(world, 'victoria'),
    'obsidian',
  );
}
