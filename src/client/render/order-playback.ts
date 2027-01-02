import { encounter, tempo, type Encounter } from "./theatre";
import { fireLoss, groundReport } from '../../sim/wildfire';
import { waterLabel, highWater } from '../../sim/rivers';
import { member } from '../session/company';
import { fortificationsFor } from '../../sim/fortifications';
import { projectedIncome } from '../../sim/economy';
import { strategicTiles } from '../../sim/territory';
import type { WorldState, SimEvent } from '../../sim/types';
import type { TacticalOrder } from '../../sim/orders';
import { createPresentedWorld } from '../intelligence/presented-world';

export interface Cue {
  before: WorldState;
  after: WorldState;
  actor?: string | undefined;
  target?: string | undefined;
  damage?: number | undefined;
  highlight?: readonly {x:number;y:number}[] | undefined;
  action?: TacticalOrder['kind'];
  faction?: TacticalOrder['faction'];
  banners?: readonly {x:number;y:number}[];
  summary?: boolean;
  celebration?: WorldState['match']['victor'];
  label: string;
  duration: number;
  impact: number;
}

// Record immutable snapshots without splitting an order batch (support links
// and the AI still resolve exactly once). Never reveal a hidden attack origin.
export class OrderPlayback {
  private queue: Cue[] = [];
  get resolvedCues():readonly Cue[] { return this.queue; }
  private lastRound: Cue[] = [];
  speed: 0.5 | 1 | 2 = 1;
  replaying = false;
  get canReplay() { return !this.cue && this.lastRound.length > 0; }

  replay() {
    if (!this.canReplay) return;
    this.queue = this.lastRound.slice();
    this.replaying = true;
    this.elapsed = 0;
  }

  cycleSpeed() {
    this.speed = this.speed === 1 ? 2 : this.speed === 2 ? 0.5 : 1;
  }

  readonly casualties = new Map<string,WorldState>();
  readonly ledger: string[] = [];
  beginRound(world:WorldState) {
    this.lastRound = [];
    this.casualties.clear();
    this.report.length = 0;
    this.ledger.length = 0;
    for (const q of world.production.queues.victoria) {
      if (q.queuedRound === world.turn.round) this.ledger.push(q.unitKind+' −'+q.cost);
    }
  }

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
    if (target && before.units[target]?.faction === 'victoria' && hit) {
      if (!after.units[target]) this.casualties.set(target,before);
      const source = actor ? 'Shadow ' + before.units[actor]!.kind : 'unseen attacker';
      const victim = (member(before.units[target])?.name??'Victoria')+' · '+before.units[target]!.kind;
      const entry = victim + ' −' + hit.damage + ' HP · ' + source + ' · ' + hit.healthAfter + ' HP left';
      if (hit.healthAfter === 0) this.report.unshift(victim + ' defeated by ' + source +
        (after.brotherhood?.down[target]?' · Rescue within two turns':''));
      this.report.push(entry);
    }
    if (order.faction === 'victoria') {
      const gold = after.economy.crownPower.victoria - before.economy.crownPower.victoria;
      const xp = after.heroes.victoria.xp - before.heroes.victoria.xp;
      if (gold) this.ledger.push((gold > 0 ? 'Kill +' : order.kind==='ransom'?'Ransom −':order.kind==='treat'?'Care −':'Power −') + Math.abs(gold));
      if (gold > 0 || xp > 0) this.report.push('Kill · +' + gold + ' Crown · +' + xp + ' XP');
      if (order.kind === 'annex_tile') this.report.push('Frontier extended');
      if (order.kind === 'build_fortification') this.report.push(order.fortificationKind + ' built');
      if (order.kind === 'siege') {
        const hp = (world:WorldState)=>fortificationsFor(world)[order.fortificationId]?.durability ?? 0;
        this.report.push('Enemy fort · −'+(hp(before)-hp(after))+' durability');
      }
    }
    if(order.kind==='ignite'||order.kind==='douse'||order.kind==='fell'||order.kind==='restore')
      this.report.push(groundReport(after,order.cell)||'Land restored');
    if(order.kind==='demolish' || order.kind==='rebuild') this.report.push(waterLabel(after,order.cell));
    if('patient' in order) {
      const who=member(before.units[order.unitId])?.name??'Victoria';
      const patient=member(after.units[order.patient]??before.brotherhood?.down[order.patient]?.unit)?.name;
      this.report.unshift(who+' · '+order.kind+' · '+patient);
    }
    if(order.kind==='specialise') this.report.push(member(after.units[order.unitId])?.name+' · '+order.path);
    const moving = order.kind === 'move';
    const strike = hit || order.kind==='siege';
    const side = order.faction === 'victoria' ? 'Royal' : 'Shadow';
    const cell = 'patient' in order ? after.units[order.patient]?.position??before.brotherhood?.down[order.patient]?.camp?.cell :
      'cell' in order ? order.cell :
      'fortificationId' in order ? fortificationsFor(before)[order.fortificationId]?.cell : undefined;
    this.queue.push({ before, after, actor, target, action:order.kind, faction:order.faction, damage: target ? hit?.damage : undefined,
      highlight: order.faction==='victoria' && cell ? [cell] : undefined,
      label: side + ' · ' + (order.kind === 'ability' ? order.abilityId : order.kind).replaceAll('_', ' '),
      duration: strike ? 1550 : moving ? 770 : cell ? 980 : 600, impact: strike ? 820 : moving ? 720 : 300 });
  };

  readonly report: string[] = [];

  boundary(before: WorldState, after: WorldState) {
    if(after.rivers && highWater(before)!==highWater(after)) {
      this.report.unshift(highWater(after)?'Flood · low fords closed for two rounds':'Water recedes · low fords reopened');
    }
    if(after.field) {
      for(const fort of Object.values(fortificationsFor(before))) {
        if(fort.faction==='victoria' && fireLoss(before,fort.cell)) {
          this.report.push(fort.kind+(fortificationsFor(after)[fort.id]?' · fire −1 durability':' destroyed by fire'));
        }
      }
      const active=Object.keys(after.field.patches).filter(k=>after.field!.patches[k]!.kind==='fire');
      const fresh=active.filter(k=>before.field?.patches[k]?.kind!=='fire');
      if(fresh.length) this.report.unshift('Wildfire · '+fresh.length+(fresh.length===1?' new fire':' new fires')+' · Tap weather to locate');
      else if(!active.length && Object.values(before.field?.patches??{}).some(p=>p.kind==='fire')) this.report.push('Last flames extinguished');
    }
    for(const [id,d] of Object.entries(after.brotherhood?.down??{})) {
      this.report.unshift(member(d.unit)?.name+(d.camp?' · Captive at '+d.camp.title:' · Rescue by round '+d.until)+' · Open Army');
    }
    const income = projectedIncome({...after,turn:before.turn,economy:before.economy}, 'victoria');
    const spent = before.economy.crownPower.victoria + income - after.economy.crownPower.victoria;
    if (income) this.ledger.push('Net income ' + income);
    if (spent > 0) this.ledger.push('Promotion −' + spent);
    const previous = strategicTiles(before);
    for (const node of Object.values(after.territory.nodes)) {
      if (node.owner === 'victoria' && before.territory.nodes[node.id]?.owner !== 'victoria')
        this.report.push('Beacon captured · +' + (node.kind === 'crown' ? 2 : 1) + ' Crown per round');
    }
    const changes = Object.values(strategicTiles(after));
    const claimed = changes.filter(t => t.factionControl === 'victoria' && previous[t.id]?.factionControl !== 'victoria');
    const flipped = changes.filter(t => t.factionControl === 'victoria' && previous[t.id]?.polarity !== t.polarity);
    if (claimed.length) this.report.push('Claimed ' + claimed.length + (claimed.length === 1 ? ' tile' : ' tiles'));
    if (flipped.length) this.report.push('Banner flipped ' + flipped.length + (flipped.length === 1 ? ' tile' : ' tiles'));
    const ready = after.production.ready.victoria[0];
    if (ready) this.report.push('Deploy ' + ready.unitKind + ' at home');
    let snapshot = before;
    for (const u of Object.values(before.units)) {
      if (u.faction !== 'victoria') continue;
      const hp = before.combat[u.id]?.health ?? 0;
      const remaining = after.combat[u.id]?.health ?? 0;
      if (hp <= remaining) continue;
      if (!remaining) this.casualties.set(u.id,before);
      const fire=fireLoss(before,u.position);
      const cause=fire?(hp-remaining>fire?'fire and supply loss':'wildfire'):'out of supply';
      const label=u.kind+' · '+cause;
      const damage = hp-remaining;
      this.report.unshift(u.kind + (remaining ? ' −' + damage + ' HP' : after.brotherhood?.down[u.id]?' down':' lost') + ' · '+cause);
      const units = {...snapshot.units}, combat = {...snapshot.combat};
      if (remaining) combat[u.id] = after.combat[u.id]!;
      else { delete units[u.id]; delete combat[u.id]; }
      const next = {...snapshot, units, combat,...(after.brotherhood?{brotherhood:after.brotherhood}:{})};
      this.queue.push({before:snapshot,after:next,target:u.id,damage,label,duration:1250,impact:420});
      snapshot = next;
    }
    const messages = [];
    if (income) messages.push('+' + income + ' Crown');
    if (flipped.length) messages.push('Banner flipped ×' + flipped.length);
    if (claimed.length) messages.push('+' + claimed.length + ' land');
    if (ready && after.production.ready.victoria.length > before.production.ready.victoria.length)
      messages.push(after.production.ready.victoria.at(-1)!.unitKind + ' ready');
    if (this.queue[0] && after.heroes.victoria.level > this.queue[0].before.heroes.victoria.level)
      messages.push('Victoria L' + after.heroes.victoria.level);
    if (messages.length) this.queue.push({summary:true, banners:flipped, highlight:[...claimed,...flipped.filter(t=>!claimed.includes(t))], before:snapshot, after, duration:1100, impact:0,
      label:messages.join(' · ')});
    if (this.ledger.length) this.report.push(this.ledger.join(' · '));
  }

  celebrate(world:WorldState,winner:NonNullable<WorldState['match']['victor']>) {
    this.queue.push({before:world,after:world,celebration:winner,duration:1440,impact:0,
      label:winner==='victoria'?'For the Crown!':'The Shadow host triumphs'});
  }

  shadow(world: WorldState) {
    this.queue.push({before: world, after: world, label: 'Shadow turn', duration: 850, impact: 0});
  }

  cinematic=false;
  private tracked:Cue|undefined;
  private shot:Encounter|undefined;
  advance(delta: number) {
    if (!this.cue || !Number.isFinite(delta)) return;
    // Do not skip the entire reply after tab suspension.
    if(this.tracked!==this.cue){
      this.tracked=this.cue;
      this.shot=encounter(this.cue);
    }
    const rate=this.cinematic && this.shot && this.speed===1 ? tempo(this.shot,this.elapsed-this.cue.impact):1;
    this.elapsed += Math.max(0, Math.min(100, delta)) * this.speed * rate;
    if (this.elapsed >= this.cue.duration) {
      if (!this.replaying) this.lastRound.push(this.cue);
      this.queue.shift();
      if (!this.queue.length) this.replaying = false;
      this.elapsed = 0;
    }
  }
}
