import { queueRecruitment } from '../src/sim/production';
import { legalDeploymentCells, deployReadyUnit } from '../src/sim/deployment';
import { seal } from '../src/sim/council';
import { powerCard, recruitCard } from '../src/client/hud/field-guide';
import { canUnitAttackTarget } from '../src/sim/combat';
import { targetIsObserved } from '../src/sim/knowledge-legality';
import { legalDestinationsForUnit } from '../src/client/input/legal-destinations';
import {
  beginChapter,
  chapters,
  wonChapter,
  type Campaign,
} from '../src/client/session/campaign';
import { advance, depart } from '../src/client/session/roads';
import { march, options } from '../src/client/session/overworld';
import { crown } from '../src/client/session/coronation';
import { siegeOrder } from '../src/sim/war';
import { fortificationsFor } from '../src/sim/fortifications';
import { legalStrategicTargets } from '../src/client/input/strategic-targeting';

import { readCampaign, setCampaign } from '../src/client/session/campaign';
import { createRoyalBattlefieldSceneClass } from '../src/client/phaser/royal-battlefield-scene';
import { refreshAllIntelligence } from '../src/sim/intelligence';
import type { Coord, RecruitableUnitKind } from '../src/sim/types';
const data = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => data.set(k, v),
  },
});
const Scene = createRoyalBattlefieldSceneClass(
  class {
    scale = { width: 915, height: 412 };
    constructor(_?: unknown) {}
  },
);
const key = (p: Coord) => p.x + ',' + p.y;
// Scripted campaign. Each string is a round, with zero-based board
// coordinates. Bare squares annex, D places a depot, Q and R move the
// queen and rook, and ! targets an observed enemy. The siege targets
// four forts for the alternative Crown objective in Obsidian.
const routeIds = [0, 1, 3, 4, 2];
const rounds = [
  ['8,15 Q10,12', '9,15 Q12,14', '10,15', '11,15', '12,15'],
  [
    '8,19 Q10,20 R4,18',
    '9,19 Q10,18 R6,18',
    '10,19 Q12,20 R6,19',
    '11,19 R6,20',
    '12,19 R10,20',
    '12,21 D12,19',
    '12,22 Q13,21 R!9,18',
    '13,22 Q13,24 R!9,18',
    '13,23 Q13,27 R!13,21',
    '13,24 R!12,21',
    '13,25 R!12,21',
    '13,26 R!12,21',
    'D13,25 R!12,21',
    'R!12,21',
    'R!12,20',
    'R!12,20',
    'R!12,20',
    'R!12,20',
    'R!12,20',
    'R!12,20',
  ],
  [
    '8,19 Q7,16 R4,18',
    '9,19 Q10,19 R6,18',
    '11,19 Q11,20 R6,19',
    '12,20 R6,20',
    '12,21 Q15,24 R9,20',
    '13,21 Q13,26 D12,20 R!13,20',
    '13,22 Q15,28 R!9,18',
    '13,23 R!9,18',
    '13,24 R!9,18',
    '13,25 R!9,18',
    '13,26 R!11,19',
    '13,27 R!12,21',
    '13,28 R!12,21',
    '13,29',
    '13,30 R!12,21',
    '14,30 R!12,21',
    '15,30',
    'D13,28 R!13,20',
    'R!11,20',
  ],
  [
    '8,15 8,12 8,19 Q9,13',
    '9,15 9,12 9,19 Q11,15',
    '10,15 10,12 10,19 Q12,14',
    '11,15 11,12 11,19',
    '12,15 12,12 12,19',
    '12,11 12,20 Q12,11',
    'Q12,20 R8,13',
    'Q12,17',
    'R!9,18',
    'R!9,18',
    'R!9,18',
  ],
  [
    '8,15 8,13 8,19 Q9,16',
    '9,15 9,13 9,19 Q9,19',
    '10,15 9,12 10,19 Q12,16',
    '11,15 10,12 11,19',
    '12,15 11,12 11,20',
    '11,11 12,20 Q11,15',
    '12,11 12,21 Q11,11 R!9,18',
    '12,22 D12,11 R!9,18',
    '12,23 Q11,20 D12,20 R!9,18',
    '12,24 Q!12,21 R!9,17',
    '12,25 Q!12,21 R9,13',
    '12,26 Q!12,21 R9,15',
    '12,27 Q!12,21 R11,15',
    '12,28 Q12,21 D12,22 R!10,19',
    '12,29 Q!13,21',
    '12,30 Q!13,21 R!15,15',
    '13,30 Q!13,20 Q!13,20 R!13,20',
    '14,30 Q15,24 R11,16',
    '15,30 Q15,26 R!12,21 R!12,21',
    'Q15,28 R!12,21 R!12,21 R!12,21',
    'Q15,29 R!16,18',
    'R!14,19',
    'R!12,20',
    'R!12,20',
    'R!13,20',
  ],
];
// ARMY=original keeps the Queen/rook control. ROUTE uses campaign IDs.
const army = process.env.ARMY ?? 'bishop';
const rosters: Record<string, readonly RecruitableUnitKind[]> = {
  original: [], pawn: ['pawn'], bishop: ['bishop'], knight: ['knight'],
  rook: ['rook'], mixed: ['pawn','bishop','knight'],
};
if (!Object.hasOwn(rosters,army)) throw Error('Unknown army');
const roster = rosters[army]!;
const wing = process.env.WING !== '0';
const combined = army !== 'original';
const profile = process.env.PROFILE === '1';
const samples: number[] = [];
let maxSaveBytes=0;
const stats = {
  escorts: 0,
  wingStrikes: 0,
  recruited: 0,
  deployed: 0,
  powers: 0,
  rulings: 0,
  attacks: 0,
  depots: 0,
  blockades: 0,
  pursuits: 0,
  raids: 0,
  contestedDusks: 0,
  shots: 0,
};
const base = beginChapter();
const difficulty = process.env.DIFFICULTY ?? 'standard';
if (difficulty !== 'standard' && difficulty !== 'story' && difficulty !== 'veteran')
  throw Error('Unknown difficulty');
const world: Campaign['world'] = { ...base.world, difficulty };
let run: Campaign = { ...base, world, start: world };
const itinerary = process.env.ROUTE?.split(',').map(Number) ?? routeIds;
if(itinerary[0]!==0 || itinerary.at(-1)!==2 || new Set(itinerary).size!==itinerary.length)
  throw Error('Route must start at home and end at Obsidian without repeats');
for (const id of itinerary) {
  const i = routeIds.indexOf(id);
  if (i < 0 || (id && !options(run,id).length)) throw Error('Invalid campaign route');
  if (id) run = march(run, id, options(run, id)[0]!)!;
  run = depart(run);
  while (run.road) run = advance(run, run.road.step, 0)!;
  for (const turn of [...rounds[i]!, ...Array(17).fill('R!9,18')]) {
    if (wonChapter(id, run.world)) break;
    if (run.world.difficulty !== difficulty)
      throw Error('unexpected campaign state');
    if (!setCampaign(run)) throw Error('save');
    let w = run.world;
    if (w.match.status !== 'active' || w.turn.round > 35)
      throw Error(chapters[id]!.title+' round '+(w.turn.round-1)+' '+w.match.status+' · enemy control '+(w.council?.war?.streak??0)+'/3');
    const scene = new Scene() as any;
    scene.company = run.company;
    for (const name of [
      'refreshHudText',
      'refreshRoyalGuidance',
      'redrawRoyalMoveMarkers',
      'redrawRoyalNodes',
      'redrawStrategicOverlay',
    ])
      scene[name] = () => {};
    const runtime = scene.controller.runtime;
    const war = w.council!.war!;
    const gate = war.gates
      .slice(0, id === 2 ? 4 : war.required)
      .find((g) => fortificationsFor(w)[g]);
    const shot = gate && siegeOrder(w, 'bombard', gate);
    if (shot) {
      stats.shots++;
      runtime.world = w = refreshAllIntelligence(shot);
    }
    if (combined) {
      if (!w.council?.dynasty?.heir) {
        const named = seal(w, { edict: 'nominate', claim: 'Brother' });
        if (named) {
          w = named;
          stats.rulings++;
        }
      }
      const ready = w.production.ready.victoria[0];
      const site =
        ready &&
        legalDeploymentCells(w, 'victoria', ready.id).find((p) => p.x <= 2);
      if (ready && site) {
        w = deployReadyUnit(w, 'victoria', ready.id, site).state;
        stats.deployed++;
      }
      // Keep slots open on the march, then muster the mixed reserves at the siege.
      const kind = roster[stats.recruited];
      if (kind && (stats.recruited===0 || id===2) && !recruitCard(w, kind, []).reason) {
        const result = queueRecruitment(w, {
          type: 'recruit',
          sequence: w.tick,
          issuedTick: w.tick,
          faction: 'victoria',
          unitKind: kind,
        });
        if (!result.receipt.accepted) throw Error('recruit failed');
        w = result.state;
        stats.recruited++;
      }
      runtime.world = w = refreshAllIntelligence(w);
    }
    const frontier = legalStrategicTargets(w, 'victoria', 'annex_tile');
    const orders = runtime.commands;
    const queen = 'victoria-queen';
    const plan =
      !combined && id === 2
        ? turn.replace('R9,13', 'R8,13').replace('R9,15', 'R8,15')
        : turn;
    const commands = plan.split(' ').filter(Boolean);
    let skipped = 0;
    if (
      combined &&
      commands.length < w.turn.royalCommandsRemaining.victoria &&
      turn.includes('!') &&
      !powerCard(w, 'royal_decree', []).reason
    ) {
      orders.heroAbility(w, 'victoria', queen, 'royal_decree');
      stats.powers++;
      skipped--;
    }
    for (const command of commands) {
      const unitId = command.startsWith('R') ? 'victoria-rook-a' : queen;
      if (command[1] === '!') {
        let target = w.occupancy[command.slice(2)];
        if (
          !target ||
          !targetIsObserved(w, 'victoria', target) ||
          !canUnitAttackTarget(w, unitId, target)
        ) {
          target = Object.keys(w.units).find(
            (t) =>
              w.units[t]!.faction === 'obsidian' &&
              targetIsObserved(w, 'victoria', t) &&
              canUnitAttackTarget(w, unitId, t),
          );
          if (!target) {
            skipped++;
            continue;
          }
        }
        if (
          orders.peekTactical().filter((o: any) => o.targetUnitId === target)
            .length >= Math.max(1, Math.floor(w.combat[target]!.health / 23))
        ) {
          skipped++;
          continue;
        }
        orders.attack(w, unitId, target);
        stats.attacks++;
        continue;
      }
      if (command.startsWith('D')) {
        const p = legalStrategicTargets(w, 'victoria', 'build_depot').find(
          (p) => key(p) === command.slice(1) && !w.occupancy[key(p)],
        );
        if (!p) throw Error('Illegal depot ' + command);
        orders.buildFortification(w, 'victoria', 'depot', p);
        stats.depots++;
        continue;
      }
      const move = /^[QR]/.test(command);
      const choices = move ? legalDestinationsForUnit(w, unitId) : frontier;
      const p = choices.find((a) => key(a) === command.replace(/^[QR]/, ''));
      if (!p)
        throw Error(
          'Illegal order ' +
            command +
            ' in chapter ' +
            id +
            ' round ' +
            w.turn.round,
        );
      if (move) orders.move(w, unitId, p);
      else orders.annexTile(w, 'victoria', p);
    }
    if (
      (id === 2 && w.turn.round >= (wing ? 11 : 21) || (id === 4 && w.turn.round >= 8)) &&
      process.env.PASSIVE !== '1'
    ) {
      const available = () =>
        orders.peekTactical().length < w.turn.royalCommandsRemaining.victoria;
      const recruits = Object.values(w.units).filter(u => u.id.includes('victoria-recruit'));
      const friend = recruits.find(u => u.kind==='bishop') ?? recruits[0];
      // In the siege, spend spare commands protecting the central beacon.
      // Keep the queen's road and planned gun positions clear.
      const activeWing=wing && id===2 && w.turn.round>=11;
      const guard=activeWing && friend;
      if(guard && available()){
        if(process.env.TRACE)console.log("Wing",guard.kind,w.turn.round,guard.position);
        const target=Object.values(w.units).filter(u=>u.faction==='obsidian' &&
          targetIsObserved(w,'victoria',u.id) && canUnitAttackTarget(w,guard.id,u.id) &&
          !orders.peekTactical().some((o:any)=>o.targetUnitId===u.id))
          .sort((a,b)=>w.combat[a.id]!.health-w.combat[b.id]!.health)[0];
        if(target){
          orders.attack(w,guard.id,target.id);
          stats.wingStrikes++;stats.attacks++;skipped--;
        }else{
          const goal=w.territory.nodes['minor-w']!.center;
          const reserved=new Set(rounds[i]!.slice(w.turn.round-1).flatMap(r=>r.split(" ").filter(c=>/^[QRD][0-9]/.test(c)).map(c=>c.slice(1))));
          const dist=(p:Coord)=>Math.abs(p.x-goal.x)*2+Math.abs(p.y-goal.y);
          const dest=legalDestinationsForUnit(w,guard.id)
            .filter(p=>p.y>=10 && p.y<=17 && !reserved.has(key(p)) && !(w.turn.round<=13 && p.y===15 && p.x<=11))
            .sort((a,b)=>dist(a)-dist(b))[0];
          if(dest && dist(dest)<dist(guard.position)){
            orders.move(w,guard.id,dest);stats.escorts++;skipped--;
          }
        }
      }
      if ((id!==2 || !wing) && friend && available() && friend.position.x < 9) {
        const goal = { x: 10, y: 16 };
        const dist = (p: Coord) =>
          Math.abs(goal.x - p.x) + Math.abs(goal.y - p.y);
        const dest = [...legalDestinationsForUnit(w, friend.id)].sort(
          (a, b) => dist(a) - dist(b),
        )[0];
        if (dest && dist(dest) < dist(friend.position)) {
          orders.move(w, friend.id, dest);
          skipped--;
          stats.escorts++;
        }
      }
      const freeFire=id!==2 || w.turn.round>=21;
      for (const actor of freeFire ? [guard?undefined:friend?.id, 'victoria-rook-a', queen] : []) {
        if (
          !actor ||
          !available() ||
          !w.units[actor] ||
          orders
            .peekTactical()
            .some((o: any) => o.unitId === actor && o.kind === 'move')
        )
          continue;
        const target = Object.values(w.units)
          .filter(
            (u) =>
              u.faction === 'obsidian' &&
              targetIsObserved(w, 'victoria', u.id) &&
              canUnitAttackTarget(w, actor, u.id),
          )
          .sort((a, b) => w.combat[a.id]!.health - w.combat[b.id]!.health)[0];
        if (target) {
          const hits = Math.max(
            0,
            Math.max(1, Math.floor(w.combat[target.id]!.health / 22)) -
              orders
                .peekTactical()
                .filter((o: any) => o.targetUnitId === target.id).length,
          );
          for (let i = 0; i < hits && available(); i++) {
            orders.attack(w, actor, target.id);
            skipped--;
            stats.attacks++;
          }
        }
      }
    }
    if (orders.peekTactical().length !== commands.length - skipped)
      throw Error('Order budget exceeded');
    const started=performance.now();
    scene.commitOrders();
    const playback = scene.controller.playback;
    for (let n = 0; playback.cue && n < 1500; n++) playback.advance(100);
    if (
      playback.cue ||
      playback.report.some((line: string) => /^Order [0-9]/.test(line))
    )
      throw Error(playback.report.join(' / '));
    const next = readCampaign();
    if (
      !next ||
      (next.world.turn.round === w.turn.round &&
        next.world.match.status === 'active')
    )
      throw Error('reload');
    if(profile){
      samples.push(performance.now()-started);
      maxSaveBytes=Math.max(maxSaveBytes,Buffer.byteLength(data.get('victoria.campaign.v1')!));
    }
    run = next;
    if (process.env.TRACE)
      console.log(
        id,
        w.units['victoria-queen']?.position,
        w.units['victoria-rook-a']?.position,
        w.turn.round,
        run.world.council?.war?.evacuated,
        run.world.council?.war?.streak,
        Object.values(run.world.territory.nodes)
          .filter((n) => n.owner === 'victoria')
          .map((n) => n.id + (n.contested ? '*' : '')),
        Object.values(run.world.units)
          .filter(
            (u) =>
              u.faction === 'obsidian' &&
              targetIsObserved(run.world, 'victoria', u.id),
          )
          .map((u) => key(u.position)),
      );
    const op = run.world.ai.obsidian.operations?.history[0];
    if (op?.round === w.turn.round && op.resolved === op.total) {
      if (op.kind === 'blockade') stats.blockades++;
      if (op.kind === 'pursuit') stats.pursuits++;
      if (op.kind === 'raid') stats.raids++;
    }
    if (Object.values(run.world.territory.nodes).some((n) => n.contested))
      stats.contestedDusks++;
  }
  if (!wonChapter(id, run.world) || run.world.match.status !== 'active')
    throw Error(
      'Beacon objective failed ' +
        JSON.stringify([
          run.world.council?.war,
          Object.values(run.world.territory.nodes).map((n) => [
            n.id,
            n.owner,
            n.contested,
          ]),
        ]),
    );
  if(profile){
    globalThis.gc?.();
    const sorted=samples.splice(0).sort((a,b)=>a-b);
    const ms=(p:number)=>Math.round(sorted[Math.ceil(sorted.length*p)-1]!);
    console.log('Profile',chapters[id]!.title,{rounds:sorted.length,medianMs:ms(.5),p95Ms:ms(.95),
      maxMs:ms(1),heapMiB:Math.round(process.memoryUsage().heapUsed/1048576),maxSaveBytes});
  }
  const held = Object.values(run.world.territory.nodes).filter(
    (n) => n.owner === 'victoria' && !n.contested,
  );
  console.log(
    chapters[id]!.title,
    run.world.turn.round - 1,
    'rounds',
    run.world.economy.crownPower.victoria,
    'Crown',
    held.map((n) => n.id),
  );
}
if (!setCampaign(crown(run, 'queen')!) || !readCampaign()?.crown)
  throw Error('succession');
console.log(readCampaign()?.crown?.ruler, stats);
if (
  combined &&
  (stats.recruited !== roster.length ||
    stats.deployed !== roster.length ||
    !stats.escorts ||
    !stats.powers ||
    !stats.rulings)
)
  throw Error('Missing combined-arms orders');
if (
  difficulty!=='story' && (!stats.blockades ||
  !stats.raids ||
  !stats.pursuits ||
  !stats.contestedDusks)
)
  throw Error('Shadow counterplay missing');
