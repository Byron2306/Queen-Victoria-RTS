import { waterAt } from './rivers';
import { blockedGround } from './terrain';
import {
  tileId,
  type BoardTile,
  type TileId,
  type TilePolarity,
} from './board-topology';
import { strategicAbilityModifiers } from './strategic-ability-hooks';
import {
  strategicTiles,
  topologyForWorld,
  type TriptychTerritoryState,
} from './territory';
import { coordKey } from './world';
import type { Coord, Faction, WorldState } from './types';

export type BannerState = Readonly<{
  id: string;
  faction: Faction;
  cell: Coord;
  roundsHeld: number;
  mature: boolean;
  contestedBy: Faction | null;
}>;

export type BannerOrder = Readonly<{
  bannerId: string;
  faction: Faction;
  cell: Coord;
}>;

export type BannerResult = Readonly<{
  state: WorldState;
  accepted: boolean;
}>;

type TerritoryWithBanners = TriptychTerritoryState & Readonly<{
  banners?: Readonly<Record<string, BannerState>>;
}>;

export function bannersFor(world: WorldState): Readonly<Record<string, BannerState>> {
  return (world.territory as TerritoryWithBanners).banners ?? {};
}

function occupyingEnemyFaction(
  world: WorldState,
  banner: BannerState,
): Faction | null {
  const occupantId = world.occupancy[coordKey(banner.cell)];
  const occupant = occupantId ? world.units[occupantId] : undefined;
  return occupant && occupant.faction !== banner.faction
    ? occupant.faction
    : null;
}

export function getBannerState(
  world: WorldState,
  bannerId: string,
): BannerState | undefined {
  const banner = bannersFor(world)[bannerId];
  if (!banner) return undefined;
  return {
    ...banner,
    contestedBy: occupyingEnemyFaction(world, banner) ?? banner.contestedBy,
  };
}

export function getBannerAt(
  world: WorldState,
  cell: Coord,
): BannerState | null {
  const key = tileId(cell);
  const banner = Object.values(bannersFor(world))
    .sort((a, b) => a.id.localeCompare(b.id))
    .find(candidate => tileId(candidate.cell) === key);
  return banner ?? null;
}

export function getTilePolarity(
  world: WorldState,
  cell: Coord,
): TilePolarity {
  const topology = topologyForWorld(world);
  if (!topology.isPlayableCell(cell.x, cell.y)) {
    throw new RangeError(`Cell ${cell.x},${cell.y} is outside the royal battlefield`);
  }
  return strategicTiles(world)[tileId(cell)]!.polarity;
}

export function queueBanner(
  world: WorldState,
  order: BannerOrder,
): BannerResult {
  const topology = topologyForWorld(world);
  if (waterAt(world,order.cell) || blockedGround(world,order.cell) || !topology.isPlayableCell(order.cell.x, order.cell.y)) {
    return { state: world, accepted: false };
  }

  const banners: Record<string, BannerState> = {
    ...bannersFor(world),
    [order.bannerId]: {
      id: order.bannerId,
      faction: order.faction,
      cell: { ...order.cell },
      roundsHeld: 0,
      mature: false,
      contestedBy: null,
    },
  };

  return {
    accepted: true,
    state: {
      ...world,
      territory: {
        ...world.territory,
        banners,
      } as TerritoryWithBanners,
    },
  };
}

export function removeBanner(
  world: WorldState,
  bannerId: string,
): BannerResult {
  const current = bannersFor(world);
  if (!current[bannerId]) {
    return { state: world, accepted: false };
  }

  const banners: Record<string, BannerState> = { ...current };
  delete banners[bannerId];

  return {
    accepted: true,
    state: {
      ...world,
      territory: {
        ...world.territory,
        banners,
      } as TerritoryWithBanners,
    },
  };
}

export function contestBannerAtLanding(
  world: WorldState,
  faction: Faction,
  cell: Coord,
): WorldState {
  const current = bannersFor(world);
  let changed = false;
  const banners: Record<string, BannerState> = { ...current };

  for (const [id, banner] of Object.entries(current)) {
    if (
      banner.cell.x !== cell.x ||
      banner.cell.y !== cell.y ||
      banner.faction === faction
    ) {
      continue;
    }

    banners[id] = {
      ...banner,
      mature: false,
      contestedBy: faction,
    };
    changed = true;
  }

  if (!changed) return world;

  return {
    ...world,
    territory: {
      ...world.territory,
      banners,
    } as TerritoryWithBanners,
  };
}

export function resolveBannerProgress(world: WorldState): BannerResult {
  const banners: Record<string, BannerState> = {};

  for (const [id, banner] of Object.entries(bannersFor(world))) {
    const contestedBy = occupyingEnemyFaction(world, banner);

    if (contestedBy) {
      banners[id] = {
        ...banner,
        mature: false,
        contestedBy,
      };
      continue;
    }

    const bonus = strategicAbilityModifiers(
      world,
      banner.faction,
    ).bannerProgressBonus;
    const roundsHeld = Math.min(2, banner.roundsHeld + 1 + bonus);
    banners[id] = {
      ...banner,
      roundsHeld,
      mature: roundsHeld >= 2,
      contestedBy: null,
    };
  }

  return {
    accepted: true,
    state: {
      ...world,
      territory: {
        ...world.territory,
        banners,
      } as TerritoryWithBanners,
    },
  };
}

export function applyMaturePolarityFlips(world: WorldState): BannerResult {
  const currentBanners = bannersFor(world);
  const mature = Object.values(currentBanners).filter(
    (banner) => banner.mature && occupyingEnemyFaction(world, banner) === null,
  );

  if (mature.length === 0) {
    return { state: world, accepted: true };
  }

  const tiles: Record<TileId, BoardTile> = {
    ...strategicTiles(world),
  };
  const banners: Record<string, BannerState> = { ...currentBanners };

  for (const banner of mature.sort((a, b) => a.id.localeCompare(b.id))) {
    const id = tileId(banner.cell);
    const tile = tiles[id];
    if (!tile) continue;

    tiles[id] = {
      ...tile,
      polarity: tile.polarity === 'black' ? 'white' : 'black',
    };
    delete banners[banner.id];
  }

  return {
    accepted: true,
    state: {
      ...world,
      territory: {
        ...world.territory,
        tiles,
        banners,
      } as TerritoryWithBanners,
    },
  };
}
