import { expect, it, vi } from 'vitest';
import { beginChapter, wonChapter } from '../../src/client/session/campaign';
import {
  arm,
  warDusk,
  volleyDamage,
  breaches,
  siegeOrder,
} from '../../src/sim/war';
import { applyCrownIncome, projectedIncome } from '../../src/sim/economy';
import { recruitCard } from '../../src/client/hud/field-guide';
import { queueRecruitment } from '../../src/sim/production';
import { seal } from '../../src/sim/council';
import { lifeline } from '../../src/client/hud/adviser';
import { claimFactionTile, strategicTiles } from '../../src/sim/territory';
import { score } from '../../src/client/render/score';
import { BattleStory } from '../../src/client/render/royal-dialogue';
import { companyDamage } from '../../src/sim/brotherhood';
import { damageFortification } from '../../src/sim/fortifications';
import { visibleCellsForUnit } from '../../src/sim/vision';
import { placeUnit } from '../../src/sim/world';
const field = (id: number) => arm(beginChapter(id).world, false);
it('quotes the actual bishop price at a single beacon and protects the reserve', () => {
  const w = field(1);
  Object.assign(w.territory.nodes['minor-sw']!, { owner: 'victoria' });
  const rich = {
    ...w,
    turn: { ...w.turn, round: 6 },
    economy: { crownPower: { victoria: 118, obsidian: 10 } },
  };
  expect(projectedIncome(rich, 'victoria')).toBe(-18);
  expect(
    projectedIncome(
      seal(rich, { edict: 'nominate', claim: 'Brother' })!,
      'victoria',
    ),
  ).toBe(-17);
  expect(projectedIncome({ ...rich, difficulty: 'story' }, 'victoria')).toBe(2);
  expect(recruitCard(rich, 'bishop', []).reason).toBe('');
  expect(recruitCard(rich, 'rook', []).reason).toContain('2 nodes');
  const paid = queueRecruitment(rich, {
    type: 'recruit',
    unitKind: 'bishop',
    issuedTick: 0,
    sequence: 0,
    faction: 'victoria',
  });
  expect(paid.state.economy.crownPower.victoria).toBe(102);
  let world = paid.state;
  for (let i = 0; i < 60; i++) world = applyCrownIncome(world).state;
  expect(world.economy.crownPower.victoria).toBe(30);
});
it('offers one annexation only if it can close the gap', () => {
  const w = field(0);
  const unit = {
    id: 'patrol',
    kind: 'pawn',
    faction: 'victoria',
    position: { x: 9, y: 15 },
  } as const;
  const island = placeUnit(
    { ...w, supply: { ...w.supply, exposureRoundsByUnit: { patrol: 2 } } },
    unit,
  );
  expect(lifeline(island)).toBeUndefined();
  const linked = claimFactionTile(
    island,
    'victoria',
    { x: 8, y: 15 },
    'annex_command',
  ).state;
  const cut = claimFactionTile(
    linked,
    'victoria',
    unit.position,
    'settlement',
  ).state;
  Object.assign(strategicTiles(cut)['8,15']!, { factionControl: 'neutral' });
  expect(lifeline(cut)?.cell).toEqual({ x: 8, y: 15 });
});
it('a nearby escort or royal power restores isolated artillery', () => {
  const w = field(1);
  const gun = {
    id: 'gun',
    kind: 'rook',
    faction: 'victoria',
    position: { x: 13, y: 23 },
  } as const;
  const alone = placeUnit(w, gun);
  const escort = placeUnit(alone, {
    ...gun,
    id: 'escort',
    kind: 'knight',
    position: { x: 13, y: 24 },
  });
  const hit = (world: typeof w) =>
    companyDamage(world, 'gun', 'obsidian-pawn-a', 20);
  expect(hit(escort) - hit(alone)).toBe(4);
  expect(
    hit({
      ...alone,
      heroes: {
        ...alone.heroes,
        victoria: { ...alone.heroes.victoria, activeAbility: 'royal_decree' },
      },
    }),
  ).toBe(hit(escort));
});
it('screens a woodland approach from the valley, leaving hill lookouts useful', () => {
  const w = field(4),
    u = w.units['victoria-queen']!;
  const valley = {
    ...w,
    terrain: { ...w.terrain, '6,16': 'road', '7,16': 'forest' } as const,
  };
  const sees = (world: typeof w) =>
    visibleCellsForUnit(world, u).some((p) => p.x === 8 && p.y === 16);
  // Use the open northern ray instead of looking through a fort.
  const open = {
    ...valley,
    terrain: { ...valley.terrain, '6,15': 'forest' } as const,
  };
  const north = (world: typeof w) =>
    visibleCellsForUnit(world, u).some((p) => p.x === 6 && p.y === 14);
  expect(sees(open)).toBe(false);
  expect(north(open)).toBe(false);
  expect(north({ ...open, terrain: { ...open.terrain, '6,16': 'hill' } })).toBe(
    true,
  );
});
it('retains evacuation progress, counts each dusk once and pauses below two', () => {
  let w = field(4);
  const hold = (n: number) =>
    Object.values(w.territory.nodes)
      .filter((b) => b.kind === 'minor')
      .forEach((b, i) =>
        Object.assign(b, { owner: i < n ? 'victoria' : null }),
      );
  hold(3);
  w = warDusk(w, 1);
  w = warDusk(w, 1);
  hold(1);
  w = warDusk(w, 2);
  expect(w.council!.war!.evacuated).toBe(1);
  hold(2);
  for (let n = 3; n <= 6; n++) w = warDusk(w, n);
  expect(wonChapter(4, w)).toBe(true);
});
it('requires a Crown beacon to win a three-beacon siege', () => {
  let w = field(2);
  for (const gate of w.council!.war!.gates.slice(0, 4))
    w = damageFortification(w, gate, 3);
  for (const k of ['minor-sw', 'minor-nw', 'minor-w'])
    Object.assign(w.territory.nodes[k]!, { owner: 'victoria' });
  expect(wonChapter(2, w)).toBe(false);
  Object.assign(w.territory.nodes['minor-sw']!, { owner: null });
  Object.assign(w.territory.nodes.crown!, { owner: 'victoria' });
  expect(wonChapter(2, w)).toBe(true);
});
it('resumes the latest field cue after diplomacy and ignores replayed attacks', async () => {
  const w = field(1),
    story = new BattleStory(1);
  const cue = {
    before: w,
    after: w,
    faction: 'obsidian',
    target: 'victoria-queen',
    damage: 1,
    label: '',
    duration: 1,
    impact: 0,
  } as const;
  expect(story.react(cue, true)).toEqual([]);
  expect(story.react(cue, false)).toEqual(['ice', 'winter']);
  expect(story.react(cue, false)).toEqual([]);
  vi.useFakeTimers();
  const player = {
    src: '',
    paused: false,
    currentTime: 0,
    play: async () => {},
    pause: () => {},
  };
  vi.stubGlobal(
    'Audio',
    class {
      constructor() {
        return player;
      }
    },
  );
  try {
    await score.play();
    const panel = new EventTarget() as HTMLDialogElement;
    score.accompany(panel, 'privy-garden');
    vi.advanceTimersByTime(500);
    expect(player.src).toContain('privy-garden.mp3');
    score.cue('assault');
    score.cue('last-watch');
    panel.dispatchEvent(new Event('close'));
    vi.advanceTimersByTime(500);
    expect(player.src).toContain('last-watch.mp3');
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
it('needs five supplied soldiers to break a gate in one volley', () => {
  const w = field(2);
  const gate = w.council!.war!.gates[0]!;
  const crew = placeUnit(w, {
    id: 'reserve',
    kind: 'bishop',
    faction: 'victoria',
    position: { x: 1, y: 13 },
  });
  expect(volleyDamage(w)).toBe(2);
  expect(volleyDamage(crew)).toBe(3);
  expect(breaches(siegeOrder(crew, 'bombard', gate)!)).toBe(1);
  const stray = placeUnit(w, {
    id: 'reserve',
    kind: 'bishop',
    faction: 'victoria',
    position: { x: 15, y: 20 },
  });
  expect(volleyDamage(stray)).toBe(2);
});
