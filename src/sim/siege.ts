import { clearShot } from './terrain';
import { effectiveAttackRange } from './abilities';
import { chebyshevDistance } from './combat';
import { fortificationsFor, type FortificationState } from './fortifications';
import type { UnitState, WorldState } from './types';

export function siegeDamage(world:WorldState, unit:UnitState, target:FortificationState):number {
  if (!clearShot(world,unit.position,target.cell)) return 0;
  const distance = chebyshevDistance(unit.position,target.cell);
  if (distance<=6 && Object.values(fortificationsFor(world)).some(f=>
    f.kind==='battery' && f.faction===unit.faction && chebyshevDistance(unit.position,f.cell)===1)) return 2;
  if (distance>effectiveAttackRange(world,unit.id)) return 0;
  return world.council?.war && unit.faction==='victoria' && unit.kind==='rook' && distance<=2 ? 2 : 1;
}
