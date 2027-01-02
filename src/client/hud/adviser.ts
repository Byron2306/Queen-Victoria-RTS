import { rules } from '../../sim/difficulty';
import type { Coord, RecruitableUnitKind, WorldState } from '../../sim/types';
import { targetIsObserved } from '../../sim/knowledge-legality';
import { deriveFactionSupply, supplyStatusForUnit } from '../../sim/supply';
import { claimFactionTile, topologyForWorld } from '../../sim/territory';
import { legalStrategicTargets } from '../input/strategic-targeting';

export function visibleThreat(w: WorldState) {
  const friends = Object.values(w.units).filter(
    (u) => u.faction === 'victoria',
  );
  return Object.values(w.units).some(
    (u) =>
      u.faction === 'obsidian' &&
      targetIsObserved(w, 'victoria', u.id) &&
      friends.some(
        (f) =>
          Math.max(
            Math.abs(f.position.x - u.position.x),
            Math.abs(f.position.y - u.position.y),
          ) <= 5,
      ),
  );
}

// Simulate only frontier squares touching the live supply network. No
// suggestion is made unless a single legal annexation reconnects a soldier.
export function lifeline(w: WorldState) {
  const exposure = w.supply.exposureRoundsByUnit;
  const isolated = Object.values(w.units)
    .filter((u) => u.faction === 'victoria' && (exposure[u.id] ?? 0) > 0)
    .sort((a, b) => exposure[b.id]! - exposure[a.id]!);
  if (!isolated.length) return;
  const supply = deriveFactionSupply(w, 'victoria');
  const atRisk = isolated.filter(
    (u) => supplyStatusForUnit(w, u.id, supply) !== 'supplied',
  );
  if (!atRisk.length) return;
  const network = new Set<string>(supply.suppliedTileIds);
  const topology = topologyForWorld(w);
  for (const cell of legalStrategicTargets(w, 'victoria', 'annex_tile')) {
    if (
      !topology
        .orthogonalNeighbors(cell.x, cell.y)
        .some((p) => network.has(p.x + ',' + p.y))
    )
      continue;
    const trial = claimFactionTile(w, 'victoria', cell, 'annex_command');
    if (!trial.accepted) continue;
    const after = deriveFactionSupply(trial.state, 'victoria');
    const unit = atRisk.find(
      (u) => supplyStatusForUnit(trial.state, u.id, after) === 'supplied',
    );
    if (unit) return { unit, cell };
  }
}

// Only suggest an uncontested enemy beacon. Victoria need not capture
// it to interrupt a streak, but a king cannot contest a beacon.
export function counterMarch(w: WorldState) {
  const streak = w.council?.war?.streak ?? 0;
  const limit = rules(w).threshold;
  if (!streak || !limit || w.match.status !== 'active') return;
  const held = Object.values(w.territory.nodes).filter(
    n => n.owner === 'obsidian' && !n.contested,
  );
  const needed = held.length - limit + 1;
  if (needed < 1) return;
  const troops = Object.values(w.units).filter(
    u => u.faction === 'victoria' && u.kind !== 'king' && w.combat[u.id]?.health,
  );
  const distance = (p: Coord, q: Coord) => Math.max(Math.abs(p.x-q.x), Math.abs(p.y-q.y));
  const nearest = (p: Coord) => Math.min(...troops.map(u => distance(u.position,p)));
  const node = held.sort((a,b) => nearest(a.center)-nearest(b.center))[0]!;
  return { node, needed, streak };
}

export function musterAdvice(w: WorldState) {
  const counts = (kind: string) => Object.values(w.units).filter(
    u => u.faction === 'victoria' && u.kind === kind,
  ).length;
  const priorities: RecruitableUnitKind[] = [];
  if (counts('pawn')<2) priorities.push('pawn');
  if (!counts('knight')) priorities.push('knight');
  if (!counts('bishop')) priorities.push('bishop');
  if (w.council?.chapter===2) priorities.push('rook');
  if (w.council?.chapter===4) priorities.push('pawn');
  return [...new Set<RecruitableUnitKind>([...priorities,'knight','bishop','pawn','rook'])];
}
