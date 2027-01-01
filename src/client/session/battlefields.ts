import { buildFortification, type FortificationKind } from '../../sim/fortifications';
import type { WorldState } from '../../sim/types';

// Each row describes one shore. Mirror the works across the centre so
// neither army gains a shorter opening route to the Crown.
type Work = readonly [number, FortificationKind];
const shores: readonly (readonly Work[])[] = [
  [[12,'barracks'],[18,'barracks']],
  [[12,'bastion'],[13,'redoubt'],[14,'barracks'],[18,'redoubt'],[19,'bastion']],
  [[11,'redoubt'],[19,'bastion'],[12,'battery'],[14,'bastion'],[15,'redoubt'],[17,'redoubt'],[18,'bastion'],[20,'battery']],
  [[11,'battery'],[13,'barracks'],[15,'redoubt'],[19,'battery']],
  [[12,'redoubt'],[14,'bastion'],[17,'barracks'],[20,'bastion']],
];

export function fortifyChapter(world:WorldState, chapter:number):WorldState {

  let result:WorldState = chapter===0?world:{...world,territory:{...world.territory,fortifications:{}} as WorldState['territory']};
  for (const [row,kind] of shores[chapter]!) {
    for (const faction of ['victoria','obsidian'] as const) {
      const depth=chapter===0?(row===12?2:6):chapter===2 && (row===11||row===19) ? 5 : chapter===3 && kind==='battery' ? 5 : 7;
      const cell = faction==='victoria' ? {x:depth,y:row} : {x:31-depth,y:31-row};
      const id = faction+'-'+kind+'-'+row;
      const built = buildFortification(result,{id,kind,faction,cell});
      if (!built.accepted) throw new Error('Invalid chapter fort '+id);
      result = built.state;
    }
  }
  return result;
}
