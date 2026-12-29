import { tileId, type TileId } from '../../sim/board-topology';
import { deriveFactionSupply } from '../../sim/supply';
import { strategicTiles, topologyForWorld } from '../../sim/territory';
import type { Coord, WorldState } from '../../sim/types';

// Trace only land already classified as supplied by the simulation.
export function supplyRoute(world:WorldState, unitId:string): Coord[] {
  const unit = world.units[unitId];
  if (!unit || unit.faction !== 'victoria') return [];
  const supply = deriveFactionSupply(world, unit.faction);
  const open = new Set(supply.suppliedTileIds);
  const roots = new Set(supply.rootTileIds);
  const first = tileId(unit.position);
  if (!open.delete(first)) return [];
  const tiles = strategicTiles(world);
  const topology = topologyForWorld(world);
  const parent = new Map<TileId,TileId>();
  const queue = [first];
  for (const id of queue) {
    if (roots.has(id)) {
      const route:Coord[] = [];
      for (let step:TileId|undefined = id; step; step = parent.get(step)) {
        const {x,y} = tiles[step]!;
        route.push({x,y});
      }
      return route;
    }
    const tile = tiles[id]!;
    for (const adjacent of topology.orthogonalNeighbors(tile.x,tile.y)) {
      const next = tileId(adjacent);
      if (!open.delete(next)) continue;
      parent.set(next,id);
      queue.push(next);
    }
  }
  return [];
}
