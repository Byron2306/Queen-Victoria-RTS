import type {
  Faction,
  WorldState,
} from '../../sim/types';
import type {
  BattlefieldRenderProjection,
} from '../render/battlefield-model';
import {
  createPhaserBattlefieldFrame,
  type PhaserBattlefieldFrame,
} from './battlefield-renderer';
import {
  createPresentedWorld,
  createPresentedWorldState,
  type PresentedWorld,
} from '../intelligence/presented-world';
import {
  createIntelligenceOverlayModel,
  type IntelligenceOverlayModel,
} from '../render/intelligence-overlay';

export const BATTLEFIELD_PROJECTION: BattlefieldRenderProjection = {
  topLeft: { x: 1200, y: 180 },
  topRight: { x: 1480, y: 820 },
  bottomLeft: { x: 400, y: 180 },
  bottomRight: { x: 120, y: 820 },
};

export interface PhaserTextureDefinition {
  key: string;
  asset: string;
}

export interface BattlefieldSceneRuntime {
  textures: readonly PhaserTextureDefinition[];
  frame: PhaserBattlefieldFrame;
  presented: PresentedWorld;
  intelligenceOverlay: IntelligenceOverlayModel;
}

function textureKeyFromAsset(
  asset: string,
): string {
  const name = asset
    .split('/')
    .pop()
    ?.replace(/\.[^.]+$/, '');

  return `asset.${name ?? 'unknown'}`;
}

// Immutable simulation snapshots are shared by the board, fog, HUD and sprites.
// Retain only the most recent projection so old campaigns can be collected.
let last: {world:WorldState;selected:string|null;faction:Faction;view:string;runtime:BattlefieldSceneRuntime}|undefined;
export function createBattlefieldSceneRuntime(
  world: WorldState, selected: string|null, projection=BATTLEFIELD_PROJECTION, faction:Faction='victoria',
):BattlefieldSceneRuntime {
  const view=JSON.stringify(projection);
  if(last?.world===world && last.selected===selected && last.view===view && last.faction===faction) return last.runtime;
  const runtime=buildRuntime(world,selected,projection,faction);
  last={world,selected,view,faction,runtime};
  return runtime;
}

// Camera movement changes screen coordinates only. Keep visibility and
// redacted simulation data tied to the immutable world and observing side.
function snapshot(world: WorldState, faction: Faction) {
  const presented = createPresentedWorld(world, faction);
  return {
    world, faction, presented,
    presentationWorld: createPresentedWorldState(world, presented),
    intelligenceOverlay: createIntelligenceOverlayModel(presented),
  };
}
let latest: ReturnType<typeof snapshot> | undefined;

function buildRuntime(
  world: WorldState,
  selectedUnitId: string | null,
  projection: BattlefieldRenderProjection = BATTLEFIELD_PROJECTION,
  faction: Faction = 'victoria',
): BattlefieldSceneRuntime {
  if (latest?.world !== world || latest.faction !== faction) latest = snapshot(world, faction);
  const {presented, presentationWorld, intelligenceOverlay} = latest;
  const frame = createPhaserBattlefieldFrame(
    presentationWorld,
    projection,
    selectedUnitId,
  );

  const textures = new Map<string, PhaserTextureDefinition>();

  textures.set(
    frame.board.asset,
    {
      key: frame.board.textureKey,
      asset: frame.board.asset,
    },
  );

  for (const unit of frame.units) {
    if (!textures.has(unit.asset)) {
      textures.set(
        unit.asset,
        {
          key: textureKeyFromAsset(unit.asset),
          asset: unit.asset,
        },
      );
    }
  }

  return {
    textures: [...textures.values()],
    frame,
    presented,
    intelligenceOverlay,
  };
}
