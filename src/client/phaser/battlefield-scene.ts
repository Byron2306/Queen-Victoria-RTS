import {debrief,type Proposal} from '../../sim/strategy';
import {deed,settleGrudges,type Deed} from '../../sim/grudge';
import {studyTurn,witness,type Tactic} from '../../sim/thinking';
import { OrderPlayback } from '../render/order-playback';
import {
  executeShadowReadyDeployments,
  executeShadowStrategicEconomy,
  planShadowTurn,
} from '../../sim/ai';

import {
  cancelTacticalOrder,
  clearPendingOrders,
  enqueueTacticalOrder,
  pendingOrdersForFaction,
} from '../../sim/orders';

import {
  resolveCommittedOrders,
} from '../../sim/resolve-orders';

import {
  resolveReinforcementPhase,
  transitionTurnPhase,
} from '../../sim/turns';

import type {
  WorldState,
} from '../../sim/types';

import {
  FixedTickRuntime,
  type RuntimeAdvanceResult,
} from '../runtime/fixed-tick-runtime';

export class BattlefieldSceneController {
  public readonly runtime:
    FixedTickRuntime;

  constructor(
    runtime:
      FixedTickRuntime =
        new FixedTickRuntime(),
  ) {
    this.runtime = runtime;
  }

  readonly playback = new OrderPlayback();
  get displayWorld(): WorldState { return this.playback.world ?? this.world; }

  get world(): WorldState {
    return this.runtime.world;
  }

  update(
    deltaMs: number,
  ): RuntimeAdvanceResult {
    this.playback.advance(deltaMs);
    return this.runtime.advance(
      deltaMs,
    );
  }

  cancelPendingOrder(
    orderId: string,
  ): void {
    const result =
      cancelTacticalOrder(
        this.runtime.world,
        orderId,
      );

    if (
      result.status ===
      'ACCEPTED'
    ) {
      this.runtime.world =
        result.world;
    }
  }

  endTurn(): void {
    if (this.playback.cue) return;
    this.playback.beginRound(this.world);
    let world =
      this.runtime.world;

    for (
      const order of
      this.runtime.commands
        .drainTactical()
    ) {
      const queued =
        enqueueTacticalOrder(
          world,
          order,
        );

      world =
        queued.world;
    }

    if (
      world.match.status !==
        'active' ||
      world.turn.phase !==
        'victoria_command'
    ) {
      return;
    }

    world = {
      ...world,
      turn:
        transitionTurnPhase(
          world.turn,
          'victoria_resolve',
        ),
    };

    const round=world.turn.round;
    const deeds:Deed[]=[];
    const sightings=new Set<Tactic>();
    const victoria =
      resolveCommittedOrders(
        world,
        pendingOrdersForFaction(
          world,
          'victoria',
        ),
        (before,after,order,events)=>{
          witness(sightings,before,after,order);
          const act=deed(before,after,order);
          if(act) deeds.push(act);
          this.playback.record(before,after,order,events);
        },
      );

    victoria.outcomes.forEach((outcome,index)=>{
      if (outcome.status!=='RESOLVED') this.playback.report.push(
        'Order '+(index+1)+' · '+(outcome.reason??outcome.status).replaceAll('_',' '));
    });

    world =
      clearPendingOrders(
        victoria.world,
      );
    world=studyTurn(world,sightings);

    if (
      world.match.status !==
      'active'
    ) {
      this.runtime.world = settleGrudges(world,round,deeds);
      return;
    }

    world = {
      ...world,
      turn:
        transitionTurnPhase(
          world.turn,
          'shadow_command',
        ),
    };

    this.playback.shadow(world);
    const shadowReady =
      executeShadowReadyDeployments(
        world,
      );

    world =
      shadowReady.state;

    const shadowEconomy =
      executeShadowStrategicEconomy(
        world,
      );

    world =
      shadowEconomy.state;

    const mission:{plan?:Proposal;start:number}={start:0};
    const shadowOrders=planShadowTurn(world,(plan,start)=>{
      mission.plan=plan;
      mission.start=start;
    });

    for (
      const order of
      shadowOrders
    ) {
      const queued =
        enqueueTacticalOrder(
          world,
          order,
        );

      world =
        queued.world;
    }

    world = {
      ...world,
      turn:
        transitionTurnPhase(
          world.turn,
          'shadow_resolve',
        ),
    };

    const shadow =
      resolveCommittedOrders(
        world,
        pendingOrdersForFaction(
          world,
          'obsidian',
        ),
        (before,after,order,events)=>{
          const act=deed(before,after,order);
          if(act) deeds.push(act);
          this.playback.record(before,after,order,events);
        },
      );

    world =
      clearPendingOrders(
        shadow.world,
      );
    if(mission.plan) {
      const outcomes=shadow.outcomes.slice(mission.start,mission.start+mission.plan.steps.length);
      world=debrief(world,mission.plan,outcomes.filter(o=>o.status==='RESOLVED').length);
    } else if(world.ai.obsidian.operations?.pending) {
      const operations={...world.ai.obsidian.operations,pending:null};
      world={...world,ai:{...world.ai,obsidian:{...world.ai.obsidian,operations}}};
    }

    if (
      world.match.status !==
      'active'
    ) {
      this.runtime.world = settleGrudges(world,round,deeds);
      return;
    }

    world = {
      ...world,
      turn:
        transitionTurnPhase(
          world.turn,
          'reinforcement',
        ),
    };

    this.runtime.world =
      settleGrudges(resolveReinforcementPhase(world),round,deeds);
    this.playback.boundary(world, this.runtime.world);
  }
}
