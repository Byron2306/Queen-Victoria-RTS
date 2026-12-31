import type { FortificationKind } from '../../sim/fortifications';
import type { Faction } from '../../sim/types';

export const fortKinds = ['bastion','redoubt','barracks','depot','battery'] as const satisfies readonly FortificationKind[];

// Each pair of atlas rows contains the Crown, then the Shadow.
export function fortFrame(kind: FortificationKind, faction: Faction, durability = 3) {
  return fortKinds.indexOf(kind) + (faction === 'obsidian' ? 5 : 0) + (durability === 1 ? 10 : 0);
}
