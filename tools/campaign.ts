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
import type { Coord } from '../src/sim/types';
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
// Standard playthrough. Each string is a round, with zero-based board
// coordinates. Bare squares annex, D places a depot, Q and R move the
// queen and rook, and ! targets an observed enemy. The siege targets
// the first two standing gate forts before tactical orders are issued.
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
    '13,24 Q15,29 R!12,21',
    '13,25 R!12,21',
    '13,26 R!12,21',
    '13,27 R!12,21',
    '13,28 R!12,21',
    '13,29 D13,27 R!12,20',
    '13,30 R!12,20',
    '14,30 R!12,20',
    '15,30',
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
    '13,22 Q16,29 R!9,18',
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
    'Q12,20 R!9,18',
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
const stats = {
  attacks: 0,
  depots: 0,
  blockades: 0,
  pursuits: 0,
  raids: 0,
  contestedDusks: 0,
  shots: 0,
};
const base = beginChapter();
const world = { ...base.world, difficulty: 'standard' as const };
let run: Campaign = { ...base, world, start: world };
for (const [i, id] of routeIds.entries()) {
  if (id) run = march(run, id, options(run, id)[0]!)!;
  run = depart(run);
  while (run.road) run = advance(run, run.road.step, 0)!;
  for (const turn of rounds[i]!) {
    if (wonChapter(id, run.world) || run.world.difficulty !== 'standard')
      throw Error('unexpected campaign state');
    if (!setCampaign(run)) throw Error('save');
    let w = run.world;
    if (w.match.status !== 'active' || w.turn.round > 35)
      throw Error(JSON.stringify(w.match));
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
      .slice(0, war.required)
      .find((g) => fortificationsFor(w)[g]);
    const shot = gate && siegeOrder(w, 'bombard', gate);
    if (shot) {
      stats.shots++;
      runtime.world = w = refreshAllIntelligence(shot);
    }
    const frontier = legalStrategicTargets(w, 'victoria', 'annex_tile');
    const orders = runtime.commands;
    const queen = 'victoria-queen';
    const commands = turn.split(' ');
    for (const command of commands) {
      const unitId = command.startsWith('R') ? 'victoria-rook-a' : queen;
      if (command[1] === '!') {
        const target = w.occupancy[command.slice(2)];
        if (
          !target ||
          !targetIsObserved(w, 'victoria', target) ||
          !canUnitAttackTarget(w, unitId, target)
        )
          throw Error(
            'Illegal attack ' + command + ' at round ' + w.turn.round,
          );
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
    if (orders.peekTactical().length !== commands.length)
      throw Error('Order budget exceeded');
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
    run = next;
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
    throw Error('Beacon objective failed');
  const held = Object.values(run.world.territory.nodes).filter(
    (n) => n.owner === 'victoria' && !n.contested,
  );
  console.log(
    chapters[id]!.title,
    run.world.turn.round - 1,
    'rounds',
    held.map((n) => n.id),
  );
}
if (!setCampaign(crown(run, 'queen')!) || !readCampaign()?.crown)
  throw Error('succession');
console.log(readCampaign()?.crown?.ruler, stats);
if (
  !stats.blockades ||
  !stats.raids ||
  !stats.pursuits ||
  !stats.contestedDusks
)
  throw Error('Shadow counterplay missing');
