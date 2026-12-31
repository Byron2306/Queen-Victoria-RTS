import { waterAt } from '../../sim/rivers';
import { blockedGround } from '../../sim/terrain';
import { canBuildFortification } from '../../sim/fortifications';
import { getBannerAt } from '../../sim/polarity';
import {
  canFactionClaimTile,
  getTileFactionControl,
  topologyForWorld,
} from '../../sim/territory';
import type { Coord, Faction, WorldState } from '../../sim/types';
import type { ClientCommandBridge } from '../runtime/command-bridge';

export type StrategicTargetMode =
  | 'deploy_banner'
  | 'build_bastion'
  | 'build_redoubt'
  | 'build_barracks'
  | 'build_depot'
  | 'build_battery'
  | 'annex_tile';

function isLegalStrategicTarget(
  world: WorldState,
  faction: Faction,
  mode: StrategicTargetMode,
  cell: Coord,
): boolean {
  if (blockedGround(world,cell)) return false;
  if (mode === 'deploy_banner') {
    return (
      !waterAt(world,cell) && getTileFactionControl(world, cell) === faction &&
      getBannerAt(world, cell) === null
    );
  }

  if (mode.startsWith('build_')) {
    return canBuildFortification(world, faction, cell).allowed;
  }

  return canFactionClaimTile(world, faction, cell, 'annex_command').allowed;
}

export function legalStrategicTargets(
  world: WorldState,
  faction: Faction,
  mode: StrategicTargetMode,
): readonly Coord[] {
  return topologyForWorld(world).allPlayableCells()
    .filter(cell => isLegalStrategicTarget(world, faction, mode, cell))
    .map(cell => ({ ...cell }));
}

export function stageStrategicTarget(
  bridge: ClientCommandBridge,
  world: WorldState,
  faction: Faction,
  mode: StrategicTargetMode,
  cell: Coord,
): boolean {
  if (!topologyForWorld(world).isPlayableCell(cell.x, cell.y)) return false;
  if (!isLegalStrategicTarget(world, faction, mode, cell)) return false;

  if (mode === 'deploy_banner') {
    bridge.deployBanner(world, faction, cell);
  } else if (mode !== 'annex_tile') {
    const kind = {build_bastion:'bastion',build_redoubt:'redoubt',build_barracks:'barracks',build_depot:'depot',build_battery:'battery'} as const;
    bridge.buildFortification(world, faction, kind[mode], cell);
  } else {
    bridge.annexTile(world, faction, cell);
  }

  return true;
}
