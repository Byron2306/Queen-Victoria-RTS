import type { WorldState, SimEvent } from '../../sim/types';
import type { TacticalOrder } from '../../sim/orders';
import { createPresentedWorld } from '../intelligence/presented-world';

export interface Cue {
  before: WorldState;
  after: WorldState;
  actor?: string | undefined;
  target?: string | undefined;
  damage?: number | undefined;
  label: string;
  duration: number;
  impact: number;
}

// Record immutable snapshots without splitting an order batch (support links
// and the AI still resolve exactly once). Never reveal a hidden attack origin.
export class OrderPlayback {
  private queue: Cue[] = [];
  elapsed = 0;
  get cue(): Cue | undefined { return this.queue[0]; }
  get world() {
    const cue = this.cue;
    if (!cue) return undefined;
    if (this.elapsed < cue.impact) return cue.before;
    // Retain a casualty for the collapse, while displaying zero HP.
    if (cue.target && !cue.after.units[cue.target]) {
      const old = cue.before.combat[cue.target];
      if (old) return { ...cue.before, combat: { ...cue.before.combat,
        [cue.target]: { ...old, health: 0 } } };
    }
    return cue.after;
  }

  record = (before: WorldState, after: WorldState, order: TacticalOrder, events: readonly SimEvent[]) => {
    const visible = new Set(createPresentedWorld(before, 'victoria').units.map(u => u.id));
    const hit = events.find(event => event.type === 'unit.damaged');
    const actor = 'unitId' in order && visible.has(order.unitId) ? order.unitId : undefined;
    const target = hit && visible.has(hit.unitId) ? hit.unitId : undefined;
    if (!actor && !target && order.faction === 'obsidian') return;
    if (actor && order.kind === 'move' && order.faction === 'obsidian' &&
        !createPresentedWorld(after, 'victoria').units.some(u => u.id === actor)) return;
    if (order.kind === 'reinforce') return;
    const moving = order.kind === 'move';
    const side = order.faction === 'victoria' ? 'Royal' : 'Shadow';
    this.queue.push({ before, after, actor, target, damage: target ? hit?.damage : undefined,
      label: side + ' · ' + order.kind.replaceAll('_', ' '),
      duration: hit ? 1550 : moving ? 770 : 600, impact: hit ? 820 : moving ? 720 : 300 });
  };

  shadow(world: WorldState) {
    this.queue.push({before: world, after: world, label: 'Shadow turn', duration: 850, impact: 0});
  }

  advance(delta: number) {
    if (!this.cue || !Number.isFinite(delta)) return;
    // Do not skip the entire reply after tab suspension.
    this.elapsed += Math.max(0, Math.min(100, delta));
    if (this.elapsed >= this.cue.duration) {
      this.queue.shift();
      this.elapsed = 0;
    }
  }
}
