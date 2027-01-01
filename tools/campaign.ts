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
// coordinates for annexation and Q for a queen move. The siege targets
// the first two standing gate forts before tactical orders are issued.
const routeIds = [0, 1, 3, 4, 2];
const rounds = [
  ['8,15 Q10,12', '9,15 Q12,14', '10,15', '11,15', '12,15'],
  [
    '8,19 Q10,20',
    '9,19 Q10,18',
    '10,19 Q12,20',
    '11,19',
    '12,19',
    '12,21 Q13,20',
    '12,22 Q13,24',
    '13,22 Q13,27',
    '13,23 Q15,29',
    '13,24',
    '13,25',
    '13,26',
    '13,27',
    '13,28',
    '13,29',
    '13,30',
    '14,30',
    '15,30',
  ],
  [
    '8,19 Q7,16',
    '9,19 Q10,19',
    '11,19 Q11,20',
    '12,20',
    '12,21 Q15,24',
    '13,21 Q13,26',
    '13,22 Q16,29',
    '13,23',
    '13,24',
    '13,25',
    '13,26',
    '13,27',
    '13,28',
    '13,29',
    '13,30',
    '14,30',
    '15,30',
  ],
  [
    '8,15 8,12 8,19 Q9,13',
    '9,15 9,12 9,19 Q11,15',
    '10,15 10,12 10,19 Q12,14',
    '11,15 11,12 11,19',
    '12,15 12,12 12,19',
    '12,11 12,20 Q12,11',
    'Q12,20',
  ],
  [
    '8,15 8,13 8,19 Q9,16',
    '9,15 9,13 9,19 Q9,19',
    '10,15 9,12 10,19 Q12,16',
    '11,15 10,12 11,19',
    '12,15 11,12 11,20',
    '11,11 12,20 Q11,15',
    '12,11 12,21 Q11,11',
    '12,22 Q11,20',
    '12,23 Q15,24',
    '12,24 Q15,27',
    '12,25 Q15,29',
    '12,26',
    '12,27',
    '12,28',
    '12,29',
    '12,30',
    '13,30',
    '14,30',
    '15,30',
  ],
];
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
    if (shot) runtime.world = w = refreshAllIntelligence(shot);
    const frontier = legalStrategicTargets(w, 'victoria', 'annex_tile');
    const orders = runtime.commands;
    const queen = 'victoria-queen';
    const commands = turn.split(' ');
    for (const command of commands) {
      const move = command.startsWith('Q');
      const choices = move ? legalDestinationsForUnit(w, queen) : frontier;
      const p = choices.find((a) => key(a) === command.replace('Q', ''));
      if (!p)
        throw Error(
          'Illegal order ' +
            command +
            ' in chapter ' +
            id +
            ' round ' +
            w.turn.round,
        );
      if (move) orders.move(w, queen, p);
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
console.log(readCampaign()?.crown?.ruler);
