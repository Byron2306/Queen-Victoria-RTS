import { buildFortification, type FortificationKind } from '../../sim/fortifications';
import type { WorldState } from '../../sim/types';

// Each row describes one shore. Mirror the works across the centre so
// neither army gains a shorter opening route to the Crown.
type Work = readonly [number, FortificationKind];
const shores: readonly (readonly Work[])[] = [
  [], // The March uses the original Triptych opening.
  [[12,'bastion'],[13,'redoubt'],[14,'barracks'],[18,'redoubt'],[19,'bastion']],
  [[12,'battery'],[14,'bastion'],[15,'redoubt'],[17,'redoubt'],[18,'bastion'],[20,'battery']],
  [[11,'battery'],[13,'barracks'],[15,'redoubt'],[19,'battery']],
  [[12,'redoubt'],[14,'bastion'],[17,'barracks'],[20,'bastion']],
];

export function fortifyChapter(world:WorldState, chapter:number):WorldState {
  if (chapter===0) return world;
  let result:WorldState = {...world,territory:{...world.territory,fortifications:{}} as WorldState['territory']};
  for (const [row,kind] of shores[chapter]!) {
    for (const faction of ['victoria','obsidian'] as const) {
      const cell = faction==='victoria' ? {x:7,y:row} : {x:24,y:31-row};
      const id = faction+'-'+kind+'-'+row;
      const built = buildFortification(result,{id,kind,faction,cell});
      if (!built.accepted) throw new Error('Invalid chapter fort '+id);
      result = built.state;
    }
  }
  return result;
}
