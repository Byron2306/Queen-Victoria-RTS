import { supplyStatusForUnit } from '../../sim/supply';
import { deployReadyUnit, legalDeploymentCells } from '../../sim/deployment';
import { getFortificationAt, fortificationsFor } from '../../sim/fortifications';
import { STRATEGIC_COMMAND_BUTTONS } from '../input/strategic-controls';
import { legalStrategicTargets, stageStrategicTarget, type StrategicTargetMode } from '../input/strategic-targeting';
import { tileCenter } from '../board/projection';
import { inPromotionZone } from '../../sim/promotion';
import { applyBattlefieldHudLayout } from '../hud/responsive-layout';
import { topologyForWorld } from '../../sim/territory';
import { createBattlefieldSceneClass } from './phaser-scene';
import { createRoyalBattlefieldGuidance } from './royal-battlefield-guidance';
import { findVictoriaUnitAtPoint } from '../input/unit-tap-target';
import { assetUrl } from '../assets/base-url';
import { canUnitAttackTarget } from '../../sim/combat';
import { isRecruitUnlocked } from '../../sim/economy';
import {
  queueRecruitment,
  type ProductionReceipt,
} from '../../sim/production';
import { queuePromotionRequest } from '../../sim/promotion';
import { createBattlefieldSceneRuntime } from './scene-rendering';
import { createResponsiveBattlefieldLayout } from '../render/responsive-battlefield';
import {
  createTriptychOrderVisuals,
  createTriptychStrategicOverlay,
} from '../render/triptych-presentation';
import type {
  HeroAbilityId,
  PromotableUnitKind,
  RecruitableUnitKind,
  WorldState,
} from '../../sim/types';

type PhaserSceneBase = new (config?: any) => object;
type Destroyable = Readonly<{ destroy?: () => void }>;
type Point = Readonly<{ x: number; y: number }>;

const ABILITIES: readonly HeroAbilityId[] = [
  'royal_decree',
  'hold_the_crown',
  'sovereign_line',
  'imperial_gambit',
];

const DEPLOY_KINDS: readonly RecruitableUnitKind[] = [
  'pawn',
  'knight',
  'bishop',
  'rook',
];

const ORDER_COLOURS: Readonly<Record<string, number>> = {
  move: 0xffd34f,
  attack: 0xff493d,
  assault: 0xff8a2d,
  reinforce: 0x66d7ff,
  guard: 0xd8b1ff,
  ability: 0xffe584,
  recruit: 0xd6ad4a,
};

const ORDER_BADGES: Readonly<Record<string, string>> = {
  move: 'M',
  attack: 'A',
  assault: '⚔',
  reinforce: 'R',
  guard: 'G',
  ability: '✦',
  recruit: '+',
};

function polygonPath(graphics: any, polygon: readonly Point[]): void {
  if (!graphics || polygon.length === 0) return;
  graphics.beginPath?.();
  graphics.moveTo?.(polygon[0]!.x, polygon[0]!.y);
  for (let i = 1; i < polygon.length; i += 1) {
    graphics.lineTo?.(polygon[i]!.x, polygon[i]!.y);
  }
  graphics.closePath?.();
}

export function createRoyalBattlefieldSceneClass<TBase extends PhaserSceneBase>(
  BaseScene: TBase,
) {
  const BattlefieldBase = createBattlefieldSceneClass(BaseScene) as any;

  return class RoyalBattlefieldScene extends BattlefieldBase {
    private royalGuideHeadline: any = null;
    private royalGuideInstruction: any = null;
    private royalGuideDetail: any = null;
    private royalMoveMarkers: Destroyable[] = [];
    private royalNodeSprites: Destroyable[] = [];
    private royalStrategicMarkers: Destroyable[] = [];
    private royalNodeSignature = '';
    private royalStrategicSignature = '';
    private lastProductionFeedback: ProductionReceipt | null = null;

    preload(): void {
      super.preload();
      const self = this as any;
      const images: ReadonlyArray<readonly [string, string]> = [
        ['royal-tile-neutral', 'assets/highlights/tile-neutral.png'],
        ['royal-tile-victoria', 'assets/highlights/tile-victoria.png'],
        ['royal-tile-shadow', 'assets/highlights/tile-shadow.png'],
        ['royal-tile-contested', 'assets/highlights/tile-contested.png'],
        ['royal-node-major-neutral', 'assets/nodes/node-major-neutral.png'],
        ['royal-node-major-victoria', 'assets/nodes/node-major-victoria.png'],
        ['royal-node-major-shadow', 'assets/nodes/node-major-shadow.png'],
        ['royal-node-minor-neutral', 'assets/nodes/node-minor-neutral.png'],
        ['royal-node-minor-victoria', 'assets/nodes/node-minor-victoria.png'],
        ['royal-node-minor-shadow', 'assets/nodes/node-minor-shadow.png'],
        ['royal-node-minor-contested', 'assets/nodes/node-minor-contested.png'],
      ];
      for (const [key, path] of images) self.load.image(key, assetUrl(path));
    }

    create(): void {
      super.create();
      const self = this as any;
      const width = Number(self.scale?.width) || 1600;
      const height = Number(self.scale?.height) || 1200;

      this.royalGuideHeadline = self.add.text(width / 2, height * 0.735, '', {
        fontFamily: "Georgia, 'Palatino Linotype', Palatino, serif",
        fontSize: '22px', fontStyle: 'bold', color: '#ffe7a0',
        stroke: '#2b0d09', strokeThickness: 5, align: 'center',
      }).setOrigin?.(0.5)?.setDepth?.(5200);

      this.royalGuideInstruction = self.add.text(width / 2, height * 0.765, '', {
        fontFamily: "Georgia, 'Palatino Linotype', Palatino, serif",
        fontSize: '18px', fontStyle: 'bold', color: '#fff8dc',
        stroke: '#2b0d09', strokeThickness: 4, align: 'center',
        backgroundColor: 'rgba(39, 15, 12, 0.76)',
        padding: { x: 16, y: 6 },
      }).setOrigin?.(0.5)?.setDepth?.(5200);

      this.royalGuideDetail = self.add.text(width / 2, height * 0.795, '', {
        fontFamily: "Georgia, 'Palatino Linotype', Palatino, serif",
        fontSize: '12px', color: '#f0d9a0', stroke: '#1a0907',
        strokeThickness: 3, align: 'center',
      }).setOrigin?.(0.5)?.setDepth?.(5200);

      this.wireStrategicControls();
      this.tuneHudReadability();
      this.updatePlayback();
      this.redrawRoyalNodes(true);
      this.redrawStrategicOverlay(true);
      this.refreshRoyalGuidance();
      this.redrawRoyalMoveMarkers();
      this.refreshStrategicControls();
    }

    update(time: number, delta: number): void {
      super.update(time, delta);
      this.updatePlayback();
      this.redrawRoyalNodes();
      this.redrawStrategicOverlay();
      this.refreshStrategicControls();
    }

    selectUnit(unitId: string | null): void {
      super.selectUnit(unitId);
      this.lastProductionFeedback = null;
      this.refreshRoyalGuidance();
      this.redrawRoyalMoveMarkers();
      this.refreshStrategicControls();
    }

    handleBoardPointer(point: Point): void {
      if (this.controller.playback.cue || this.menuOpen || this.ignoreTap) return;
      const self = this as any;
      const layout = createResponsiveBattlefieldLayout(
        Number(self.scale?.width) || 1600, Number(self.scale?.height) || 900,
      );
      if (point.y < layout.board.y || point.y >= layout.hud.y) return;
      // Empty legal cells win over oversized unit touch targets. Otherwise
      // tapping an adjacent move simply reselects the same nearby sprite.
      const cell = this.resolvePointerCell(point, layout.projection);
      if (this.mode) {
        if (cell) this.targetAction(cell);
        return;
      }
      const exact = cell && self.controller.displayWorld.occupancy[`${cell.x},${cell.y}`];
      if (exact && self.unitSprites.has(exact) && self.selectedUnitId &&
          self.controller.displayWorld.units[exact]?.faction === 'obsidian' &&
          canUnitAttackTarget(self.controller.displayWorld, self.selectedUnitId, exact)) {
        self.controller.runtime.commands.attack(self.controller.displayWorld, self.selectedUnitId, exact);
        this.refreshRoyalGuidance();
        this.redrawRoyalMoveMarkers();
        return;
      }
      if (self.selectedUnitId && cell &&
          !self.controller.displayWorld.occupancy[`${cell.x},${cell.y}`] &&
          self.currentSelectionOverlay.destinations.some((destination: any) =>
            destination.cell.x === cell.x && destination.cell.y === cell.y)) {
        super.handleBoardPointer(point);
        this.lastProductionFeedback = null;
        self.refreshHudText?.();
        this.refreshRoyalGuidance();
        this.redrawRoyalMoveMarkers();
        return;
      }
      const candidates = Array.from(self.unitSprites?.entries?.() ?? []).map((entry: any) => {
        const [id, sprite] = entry;
        return {
          id,
          faction: self.controller.displayWorld.units[id]?.faction ?? 'obsidian',
          x: Number(sprite.x) || 0,
          y: Number(sprite.y) || 0,
        };
      });

      const touchRadius = Math.max(
        42,
        Math.min(Number(self.scale?.width) || 1600, Number(self.scale?.height) || 1200) * 0.055,
      );

      const tappedUnitId = findVictoriaUnitAtPoint(point, candidates, touchRadius);
      if (tappedUnitId) {
        this.selectUnit(tappedUnitId);
        return;
      }

      const selectedUnitId = self.selectedUnitId as string | null;
      if (selectedUnitId) {
        let attackTargetId: string | null = null;
        let bestDistance = Number.POSITIVE_INFINITY;
        for (const candidate of candidates) {
          if (candidate.faction !== 'obsidian') continue;
          if (!canUnitAttackTarget(self.controller.displayWorld, selectedUnitId, candidate.id)) continue;
          const distance = Math.hypot(candidate.x - point.x, candidate.y - point.y);
          if (distance <= touchRadius && distance < bestDistance) {
            bestDistance = distance;
            attackTargetId = candidate.id;
          }
        }

        if (attackTargetId) {
          self.controller.runtime.commands.attack(
            self.controller.displayWorld,
            selectedUnitId,
            attackTargetId,
          );
          this.lastProductionFeedback = null;
          self.refreshHudText?.();
          this.refreshRoyalGuidance();
          this.redrawRoyalMoveMarkers();
          return;
        }
      }

      const before = self.controller.runtime.commands.peekTactical().length;
      super.handleBoardPointer(point);
      const after = self.controller.runtime.commands.peekTactical().length;
      if (after !== before) {
        this.lastProductionFeedback = null;
        self.refreshHudText?.();
      }
      this.refreshRoyalGuidance();
      this.redrawRoyalMoveMarkers();
    }

    private wireStrategicControls(): void {
      const self = this as any;
      const abilityArt = [
        self.hudArtwork?.royalDecree,
        self.hudArtwork?.holdTheCrown,
        self.hudArtwork?.sovereignLine,
        self.hudArtwork?.imperialGambit,
      ];
      abilityArt.forEach((artwork: any, index: number) => {
        artwork?.setInteractive?.({ useHandCursor: true })?.on?.('pointerdown', () => {
          this.queueVictoriaAbility(ABILITIES[index]!);
        });
      });

      const deployArt = [
        self.hudArtwork?.pawn,
        self.hudArtwork?.knight,
        self.hudArtwork?.bishop,
        self.hudArtwork?.rook,
      ];
      deployArt.forEach((artwork: any, index: number) => {
        artwork?.setInteractive?.({ useHandCursor: true })?.on?.('pointerdown', () => {
          this.recruitOrPromote(DEPLOY_KINDS[index]!);
        });
      });

      // Touch targets share the responsive footer geometry with their icons.
      self.recruitTouchZones = DEPLOY_KINDS.map((kind) =>
        self.add?.zone?.(0, 0, 1, 1)?.setDepth?.(200030)
          ?.setInteractive?.({ useHandCursor: true })?.on?.('pointerdown',
            () => this.recruitOrPromote(kind)));
      applyBattlefieldHudLayout(this);
    }

    private queueVictoriaAbility(ability: HeroAbilityId): void {
      const self = this as any;
      if (self.controller.playback.cue) return;
      const world = self.controller.displayWorld;
      if (world.match.status !== 'active' || world.turn.phase !== 'victoria_command') return;
      const hero = world.heroes.victoria;
      if (!hero?.heroUnitId || hero.status !== 'alive') return;
      const abilityState = hero.abilities[ability];
      if (!abilityState || abilityState.cooldownTicksRemaining > 0) return;
      self.controller.runtime.commands.heroAbility(
        world, 'victoria', hero.heroUnitId, ability,
      );
      this.lastProductionFeedback = null;
      self.refreshHudText?.();
      this.refreshRoyalGuidance();
      this.redrawRoyalMoveMarkers();
    }

    private recruitOrPromote(kind: RecruitableUnitKind): void {
      const self = this as any;
      if (self.controller.playback.cue) return;
      const world = self.controller.displayWorld;
      if (world.match.status !== 'active' || world.turn.phase !== 'victoria_command') return;

      const selectedId = self.selectedUnitId as string | null;
      const selected = selectedId ? world.units[selectedId] : undefined;
      if (
        selected && selected.faction === 'victoria' && selected.kind === 'pawn' &&
        inPromotionZone(world, selected.id) && kind !== 'pawn'
      ) {
        const result = queuePromotionRequest(world, {
          type: 'promote', sequence: world.tick, issuedTick: world.tick,
          faction: 'victoria', pawnId: selected.id,
          targetKind: kind as PromotableUnitKind,
        });
        self.controller.runtime.world = result.state;
        this.lastProductionFeedback = null;
      } else {
        const result = queueRecruitment(world, {
          type: 'recruit', sequence: world.tick, issuedTick: world.tick,
          faction: 'victoria', unitKind: kind,
        });
        self.controller.runtime.world = result.state;
        this.lastProductionFeedback = result.receipt;
      }

      self.refreshHudText?.();
      this.refreshStrategicControls();
      this.refreshRoyalGuidance();
      this.redrawStrategicOverlay(true);
    }

    private refreshStrategicControls(): void {
      const self = this as any;
      const world = self.controller.displayWorld;
      const hero = world.heroes.victoria;
      const abilityArt = [
        self.hudArtwork?.royalDecree,
        self.hudArtwork?.holdTheCrown,
        self.hudArtwork?.sovereignLine,
        self.hudArtwork?.imperialGambit,
      ];
      abilityArt.forEach((artwork: any, index: number) => {
        const ability = ABILITIES[index]!;
        const unlockLevel = [1, 2, 3, 5][index]!;
        const available = Boolean(
          hero && hero.status === 'alive' && hero.level >= unlockLevel &&
          hero.abilities[ability]?.cooldownTicksRemaining === 0 &&
          world.turn.phase === 'victoria_command',
        );
        artwork?.setAlpha?.(available ? 1 : 0.42);
      });

      const deployArt = [
        self.hudArtwork?.pawn,
        self.hudArtwork?.knight,
        self.hudArtwork?.bishop,
        self.hudArtwork?.rook,
      ];
      deployArt.forEach((artwork: any, index: number) => {
        const kind = DEPLOY_KINDS[index]!;
        const available = isRecruitUnlocked(world, 'victoria', kind) &&
          world.turn.phase === 'victoria_command';
        artwork?.setAlpha?.(available ? 1 : 0.35);
      });
    }

    private tuneHudReadability(): void {
      applyBattlefieldHudLayout(this);
    }

    private attackableTargetIds(): string[] {
      const self = this as any;
      const selectedId = self.selectedUnitId as string | null;
      if (!selectedId) return [];
      return Object.values(self.controller.displayWorld.units)
        .filter((unit: any) => unit.faction === 'obsidian' &&
          canUnitAttackTarget(self.controller.displayWorld, selectedId, unit.id))
        .map((unit: any) => unit.id)
        .sort();
    }

    private refreshRoyalGuidance(): void {
      if (!this.royalGuideInstruction) return;
      const self = this as any;
      const stagedOrders = self.controller.runtime.commands.peekTactical()
        .filter((order: any) => order.faction === 'victoria');
      const stagedCost = stagedOrders.reduce(
        (total: number, order: any) => total + order.commandCost, 0,
      );
      const remaining = Math.max(
        0,
        self.controller.displayWorld.turn.royalCommandsRemaining.victoria - stagedCost,
      );
      const guidance = createRoyalBattlefieldGuidance({
        selectedUnitId: self.selectedUnitId,
        stagedOrders: stagedOrders.length,
        royalCommandsRemaining: remaining,
        phase: self.controller.displayWorld.turn.phase,
        attackableTargets: this.attackableTargetIds().length,
        productionFeedback: this.lastProductionFeedback,
      });
      this.royalGuideHeadline?.setText?.(guidance.headline);
      this.royalGuideInstruction?.setText?.(guidance.instruction);
      this.royalGuideDetail?.setText?.(guidance.detail);
      applyBattlefieldHudLayout(this);
    }

    private clearRoyalMoveMarkers(): void {
      for (const marker of this.royalMoveMarkers) marker.destroy?.();
      this.royalMoveMarkers = [];
    }

    private drawTilePolygon(
      polygon: readonly Point[] | null | undefined,
      fill: number,
      alpha: number,
      stroke: number,
      strokeWidth = 3,
      depth = 875,
    ): any {
      if (!polygon || polygon.length < 3) return null;
      const self = this as any;
      const graphics = self.add.graphics?.();
      if (!graphics) return null;
      graphics.fillStyle?.(fill, alpha);
      const tileWidth = Math.max(...polygon.map(p => p.x))-Math.min(...polygon.map(p => p.x));
      graphics.lineStyle?.(Math.min(strokeWidth, Math.max(1,tileWidth*.045)), stroke, Math.min(1, alpha + 0.18));
      polygonPath(graphics, polygon);
      graphics.fillPath?.();
      graphics.strokePath?.();
      graphics.setDepth?.(depth);
      return graphics;
    }

    private drawOrderLine(from: Point, to: Point, style: string, index: number): void {
      const self = this as any;
      const colour = ORDER_COLOURS[style] ?? 0xffd34f;
      const graphics = self.add.graphics?.();
      if (!graphics) return;
      const width = style === 'assault' ? 8 : style === 'reinforce' ? 4 : 5;
      graphics.lineStyle?.(width, colour, style === 'reinforce' ? 0.82 : 0.96);
      graphics.lineBetween?.(from.x, from.y, to.x, to.y);

      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const length = Math.max(1, Math.hypot(dx, dy));
      const ux = dx / length;
      const uy = dy / length;
      const px = -uy;
      const py = ux;
      const arrowLength = style === 'assault' ? 24 : 18;
      const arrowWidth = style === 'assault' ? 12 : 9;
      graphics.fillStyle?.(colour, 0.98);
      graphics.fillTriangle?.(
        to.x, to.y,
        to.x - ux * arrowLength + px * arrowWidth,
        to.y - uy * arrowLength + py * arrowWidth,
        to.x - ux * arrowLength - px * arrowWidth,
        to.y - uy * arrowLength - py * arrowWidth,
      );
      graphics.setDepth?.(2101);
      this.royalMoveMarkers.push(graphics);

      const badge = self.add.text?.(
        (from.x + to.x) / 2,
        (from.y + to.y) / 2 - 18,
        `${index + 1}${ORDER_BADGES[style] ?? ''}`,
        {
          fontFamily: 'Georgia, serif', fontSize: '14px', fontStyle: 'bold',
          color: '#160907', backgroundColor: '#f4d77c',
          padding: { x: 6, y: 3 },
        },
      );
      badge?.setOrigin?.(0.5)?.setDepth?.(2102);
      if (badge) this.royalMoveMarkers.push(badge);
    }

    private redrawRoyalMoveMarkers(): void {
      this.clearRoyalMoveMarkers();
      const self = this as any;
      const overlay = self.currentSelectionOverlay;
      for (const legacy of self.legalDestinationMarkers ?? []) legacy.setVisible?.(false);

      if (self.controller.playback.cue) return;
      if (this.mode) {
        const world = self.controller.world as WorldState;
        const ready = world.production.ready.victoria[0];
        const cells = this.mode === 'ready' ? ready ? legalDeploymentCells(world, 'victoria', ready.id) : []
          : this.mode === 'repair' ? Object.values(fortificationsFor(world)).filter(f => f.faction === 'victoria').map(f => f.cell)
          : legalStrategicTargets(world, 'victoria', this.mode);
        const projection = createResponsiveBattlefieldLayout(self.scale.width, self.scale.height).projection;
        for (const cell of cells) {
          const marker = this.drawTilePolygon(awaitlessTilePolygon(cell, projection, topologyForWorld(world).id),
            0x2cbf8c, .36, 0xffdf79);
          if (marker) this.royalMoveMarkers.push(marker);
        }
        this.royalGuideInstruction?.setText(cells.length ? 'Choose a highlighted tile' : 'No legal tiles · tap Cancel');
        return;
      }

      if (self.selectedUnitId && overlay?.selectedAnchor) {
        const selected = this.drawTilePolygon(
          overlay.selectedPolygon,
          0xb61f2b,
          0.34,
          0xffd86a,
          5,
          873,
        );
        if (selected) this.royalMoveMarkers.push(selected);

        for (const destination of overlay.destinations ?? []) {
          const marker = this.drawTilePolygon(
            destination.polygon,
            0xc62432,
            0.46,
            0xffcb55,
            3,
            875,
          );
          if (marker) this.royalMoveMarkers.push(marker);
        }

        for (const targetId of this.attackableTargetIds()) {
          const target = self.controller.displayWorld.units[targetId];
          if (!target) continue;
          const layout = createResponsiveBattlefieldLayout(
            Number(self.scale?.width) || 1600,
            Number(self.scale?.height) || 1200,
          );
          const runtime = createBattlefieldSceneRuntime(
            self.controller.displayWorld,
            self.selectedUnitId,
            layout.projection,
          );
          const targetRender = runtime.frame.units.find((unit: any) => unit.id === targetId);
          const targetPolygon = targetRender
            ? (awaitlessTilePolygon(target.position, layout.projection, topologyForWorld(self.controller.displayWorld).id))
            : null;
          const marker = this.drawTilePolygon(
            targetPolygon,
            0x8d1010,
            0.48,
            0xff5148,
            5,
            872,
          );
          if (marker) this.royalMoveMarkers.push(marker);
        }
      }

      const width = Number(self.scale?.width) || 1600;
      const height = Number(self.scale?.height) || 1200;
      const layout = createResponsiveBattlefieldLayout(width, height);
      const staged = self.controller.runtime.commands.peekTactical()
        .filter((order: any) => order.faction === 'victoria');
      for (const order of staged) {
        if (!order.cell) continue;
        const anchor = tileCenter(order.cell, layout.projection, topologyForWorld(self.controller.world).id);
        const icon = order.kind === 'deploy_banner' ? self.add.image(anchor.x,anchor.y,'royal-banner-victoria')
          : self.add.image(anchor.x,anchor.y,'features',order.kind === 'annex_tile' ? 8 : Number(order.fortificationKind === 'redoubt'));
        icon.setDisplaySize(24,24).setAlpha(.8).setDepth(20000);
        this.royalMoveMarkers.push(icon);
      }
      const visuals = createTriptychOrderVisuals(
        self.controller.displayWorld,
        staged,
        layout.projection,
      );
      visuals.forEach((visual: any, index: number) => {
        if (visual.from && visual.to) this.drawOrderLine(visual.from, visual.to, visual.style, index);
      });
    }

    private clearStrategicOverlay(): void {
      for (const marker of this.royalStrategicMarkers) marker.destroy?.();
      this.royalStrategicMarkers = [];
    }

    private redrawStrategicOverlay(force = false): void {
      const self = this as any;
      const world = self.controller.displayWorld as WorldState;
      const width = Number(self.scale?.width) || 1600;
      const height = Number(self.scale?.height) || 1200;
      const signature = JSON.stringify({
        width, height,
        territory: (world.territory as any).tiles,
        banners: (world.territory as any).banners,
        fortifications: (world.territory as any).fortifications,
        military: world.military,
        visible: Array.from(self.unitSprites.keys()),
        units: world.units,
      });
      if (!force && signature === this.royalStrategicSignature) return;
      this.royalStrategicSignature = signature;
      this.clearStrategicOverlay();

      const layout = createResponsiveBattlefieldLayout(width, height);
      const overlay = createTriptychStrategicOverlay(world, layout.projection);

      for (const territory of overlay.territory) {
        const colour = territory.faction === 'victoria' ? 0xb2232d : 0x5a2388;
        const marker = this.drawTilePolygon(territory.polygon, colour, 0.13, colour, 1, 40);
        if (marker) this.royalStrategicMarkers.push(marker);
      }

      for (const fortification of overlay.fortifications) {
        const colour = fortification.faction === 'victoria' ? 0xe1b956 : 0x8b5ac9;
        const marker = this.drawTilePolygon(
          fortification.polygon, colour, 0.26, colour, 4, 1600,
        );
        if (marker) this.royalStrategicMarkers.push(marker);
        const size = layout.boardRender.height / world.height * 1.18;
        const art = self.add.image(fortification.anchor.x, fortification.anchor.y, 'features',
          (fortification.faction === 'obsidian' ? 2 : 0) + Number(fortification.kind === 'redoubt'));
        art.setDisplaySize(size, size).setOrigin(.5,.78).setDepth(1601);
        this.royalStrategicMarkers.push(art);
        const label = self.add.text?.(
          fortification.anchor.x,
          fortification.anchor.y,
          String(fortification.durability),
          { fontFamily: 'Georgia, serif', fontSize: '13px', fontStyle: 'bold', color: '#fff0b5', stroke: '#1b0c08', strokeThickness: 3 },
        );
        label?.setOrigin?.(0.5)?.setDepth?.(1602);
        if (label) this.royalStrategicMarkers.push(label);
      }

      for (const banner of overlay.banners) {
        const label = self.add.text?.(
          banner.anchor.x,
          banner.anchor.y - 20,
          `⚑ ${banner.contestedBy ? 'CONTESTED' : `${banner.roundsHeld}/2`}`,
          { fontFamily: 'Georgia, serif', fontSize: '12px', fontStyle: 'bold', color: banner.faction === 'victoria' ? '#ffd46a' : '#c99cff', stroke: '#160907', strokeThickness: 3 },
        );
        label?.setOrigin?.(0.5)?.setDepth?.(1750);
        if (label) this.royalStrategicMarkers.push(label);
      }

      const rankPips: Readonly<Record<string, number>> = {
        recruit: 0, proven: 1, veteran: 2, elite: 3, guard: 4,
      };
      for (const rank of overlay.ranks) {
        const pips = rankPips[rank.rank] ?? 0;
        if (pips <= 0 || !self.unitSprites.has(rank.unitId)) continue;
        const award = self.add.image(rank.anchor.x - 15, rank.anchor.y - 32, 'features', 9);
        award.setDisplaySize(16,16).setDepth(21000);
        this.royalStrategicMarkers.push(award);
        const label = self.add.text?.(
          rank.anchor.x,
          rank.anchor.y - 32,
          `${'◆'.repeat(pips)} ${rank.kills}`,
          { fontFamily: 'Georgia, serif', fontSize: '10px', color: '#ffe49a', stroke: '#1b0b08', strokeThickness: 3 },
        );
        label?.setOrigin?.(0.5)?.setDepth?.(21001);
        if (label) this.royalStrategicMarkers.push(label);
      }
    }

    private mode: StrategicTargetMode | 'ready' | 'repair' | null = null;
    private menuOpen = false;
    private ignoreTap = false;
    private menu: any[] = [];
    private toolButton: any;
    private supplyIcon: any;
    private previousCue: any;
    private feedback: any;
    private bolt: any;
    private toolSignature = '';

    private targetAction(cell: Point): void {
      const {world, runtime} = this.controller;
      const count = runtime.commands.peekTactical().length;
      if (this.mode === 'ready') {
        const ready = world.production.ready.victoria[0];
        if (!ready) return;
        const result = deployReadyUnit(world, 'victoria', ready.id, cell);
        if (result.state === world) return;
        runtime.world = result.state;
      } else {
        if (this.mode === 'repair') {
          const fort = getFortificationAt(world, cell);
          if (fort?.faction !== 'victoria') return;
          runtime.commands.repairFortification(world, 'victoria', fort.id);
        } else if (this.mode) {
          stageStrategicTarget(runtime.commands, world, 'victoria', this.mode, cell);
        }
        if (runtime.commands.peekTactical().length === count) {
          this.royalGuideInstruction.setText('Invalid target or no orders left');
          return;
        }
      }
      this.mode = null;
      this.refreshRoyalGuidance();
      this.redrawRoyalMoveMarkers();
    }

    private updateTools(): void {
      const self = this as any;
      if (!self.add?.text || !self.add?.image) return;
      const world = self.controller.displayWorld as WorldState;
      const selected = world.units[self.selectedUnitId];
      const ready = world.production.ready.victoria;
      const {width, height} = self.scale;
      const signature = [width,height,world.turn.round,selected?.id,selected?.kind,ready.length,
        this.menuOpen,this.mode,!!this.controller.playback.cue].join('/');
      if (this.toolSignature === signature) return;
      this.toolSignature = signature;
      const {board} = createResponsiveBattlefieldLayout(width,height);
      const style = {fontSize:'13px',fontFamily:'Georgia',color:'#ffe2a0',backgroundColor:'#241825',
        padding:{x:10,y:11}};
      const click = (fn: () => void) => {
        this.ignoreTap = true;
        self.input.once('pointerup', () => { this.ignoreTap = false; });
        fn();
        this.updateTools();
      };
      this.toolButton ??= self.add.text(0,0,'',style).setDepth(190001).setInteractive().on('pointerdown', () => click(() => {
        if (this.mode) this.mode = null;
        else this.menuOpen = !this.menuOpen;
        this.refreshRoyalGuidance();
        this.redrawRoyalMoveMarkers();
      }));
      this.toolButton.setPosition(6,board.y+5).setVisible(!this.controller.playback.cue)
        .setText(this.mode ? 'Cancel · ' + this.mode.replaceAll('_',' ') : this.menuOpen ? 'Close' : 'Orders' + (ready.length ? ' · ' + ready.length + ' ready' : ''));
      this.supplyIcon ??= self.add.image(0,0,'features',4).setDepth(190001).setDisplaySize(30,30);
      this.supplyIcon.setVisible(!!selected && !this.controller.playback.cue).setPosition(width-22,board.y+22);
      if (selected) {
        const status = supplyStatusForUnit(world, selected.id);
        this.supplyIcon.setFrame(selected.kind === 'pawn' && inPromotionZone(world,selected.id) ? 10 : status === 'supplied' ? 4 : 5);
        this.supplyIcon.setInteractive().removeAllListeners('pointerdown').on('pointerdown', () => click(() => {
          this.royalGuideInstruction.setText('Supply · ' + status + ' · ' + (world.supply.exposureRoundsByUnit[selected.id] ?? 0) + ' rounds exposed');
        }));
      }
      this.menu.forEach(item => item.destroy());
      this.menu = [];
      if (!this.menuOpen) return;
      const options = [...STRATEGIC_COMMAND_BUTTONS, {label:'REPAIR', mode:'repair'} as const,
        {label:ready.length ? 'DEPLOY ' + ready[0]!.unitKind.toUpperCase() : 'NONE READY', mode:'ready'} as const];
      options.forEach(({label,mode},i) => {
        const columns = width >= 640 ? 3 : 2;
        const x = 6 + (i%columns)*151, y = board.y + 44 + Math.floor(i/columns)*38;
        const button = self.add.text(x,y,'      '+label,style).setFixedSize(150,37).setDepth(190002);
        const icon = i === 0 ? self.add.image(x+17,y+18,'royal-banner-victoria')
          : self.add.image(x+17,y+18,'features',[0,0,1,8,0,6][i]);
        icon.setDisplaySize(28,28).setDepth(190003);
        this.menu.push(button,icon);
        if (mode === 'ready' && !ready.length) { button.setAlpha(.6); return; }
        button.setInteractive().on('pointerdown', () => click(() => {
          this.menuOpen = false;
          this.mode = mode;
          this.redrawRoyalMoveMarkers();
        }));
      });
    }

    private updatePlayback(): void {
      const self = this as any;
      const {cue,elapsed} = self.controller.playback;
      this.updateTools();
      if (cue !== this.previousCue) {
        this.previousCue = cue;
        this.feedback?.destroy();
        this.bolt?.destroy();
        this.feedback = this.bolt = null;
        if (!cue) {
          self.refreshLegalDestinationMarkers();
          this.refreshRoyalGuidance();
          this.redrawRoyalMoveMarkers();
        } else {
          self.royalGuideInstruction?.setText(cue.label);
          applyBattlefieldHudLayout(this);
        }
      }
      if (cue?.target && elapsed >= cue.impact) {
        const damage = cue.after.units[cue.target] ? '−' + cue.damage + ' HP' : 'Defeated';
        this.royalGuideInstruction.setText(cue.label + ' · ' + cue.before.units[cue.target].kind + ' ' + damage);
      }
      const target = cue?.target && self.unitSprites.get(cue.target);
      if (!target) return;
      const actor = cue.actor && self.unitSprites.get(cue.actor);
      const t = (elapsed - 420) / (cue.impact - 420);
      if (actor && t >= 0 && t < 1) {
        this.bolt ??= self.add.image(0,0,'features',11).setDepth(30000).setDisplaySize(28,28);
        this.bolt.setPosition(actor.x+(target.x-actor.x)*t,actor.y+(target.y-actor.y)*t-12)
          .setRotation(Math.atan2(target.y-actor.y,target.x-actor.x)+Math.PI/4);
      }
      if (t >= 1) {
        this.bolt?.setVisible(false);
        const result = cue.after.units[cue.target] ? '−' + cue.damage + ' HP' : 'DEFEATED';
        this.feedback ??= self.add.text(0,0,result,{fontSize:'17px',color:'#ffdfad',stroke:'#440609',
          strokeThickness:4}).setDepth(30001).setOrigin(.5);
        this.feedback.setPosition(target.x,target.y-30-(elapsed-cue.impact)*.035);
      }
    }

    private commitOrders(): void {
      const self = this as any;
      if (self.controller.playback.cue || self.controller.world.turn.phase !== 'victoria_command') return;
      this.menuOpen = false;
      this.mode = null;
      self.controller.endTurn();
      self.refreshHudText?.();
      this.lastProductionFeedback = null;
      this.refreshRoyalGuidance();
      this.redrawRoyalMoveMarkers();
      this.redrawRoyalNodes(true);
      this.redrawStrategicOverlay(true);
    }

    private clearRoyalNodes(): void {
      for (const sprite of this.royalNodeSprites) sprite.destroy?.();
      this.royalNodeSprites = [];
    }

    private redrawRoyalNodes(force = false): void {
      const self = this as any;
      const width = Number(self.scale?.width) || 1600;
      const height = Number(self.scale?.height) || 1200;
      const layout = createResponsiveBattlefieldLayout(width, height);
      const runtime = createBattlefieldSceneRuntime(
        self.controller.displayWorld, self.selectedUnitId, layout.projection,
      );
      const signature = [
        width, height,
        ...runtime.frame.nodes.map((node: any) =>
          `${node.id}:${node.owner ?? 'neutral'}:${node.contested ? 1 : 0}`,
        ),
      ].join('|');
      if (!force && signature === this.royalNodeSignature) return;
      this.royalNodeSignature = signature;
      this.clearRoyalNodes();

      const cellWidth = layout.board.width / 16;
      const majorWidth = Math.max(78, cellWidth * 1.7);
      const majorHeight = majorWidth * 0.92;
      const minorWidth = Math.max(48, cellWidth * 1.05);
      const minorHeight = minorWidth * 0.62;

      for (const node of runtime.frame.nodes) {
        let textureKey: string;
        if (node.kind === 'crown') {
          textureKey = node.owner === 'victoria'
            ? 'royal-node-major-victoria'
            : node.owner === 'obsidian'
              ? 'royal-node-major-shadow'
              : 'royal-node-major-neutral';
        } else {
          textureKey = node.contested
            ? 'royal-node-minor-contested'
            : node.owner === 'victoria'
              ? 'royal-node-minor-victoria'
              : node.owner === 'obsidian'
                ? 'royal-node-minor-shadow'
                : 'royal-node-minor-neutral';
        }

        if (node.contested && node.kind === 'crown') {
          const contestedFloor = self.add.image(node.x, node.y, 'royal-tile-contested');
          contestedFloor?.setDisplaySize?.(majorWidth * 1.15, majorHeight * 0.48)?.setAlpha?.(0.84)?.setDepth?.(42);
          this.royalNodeSprites.push(contestedFloor);
        }

        const sprite = self.add.image(node.x, node.y, textureKey);
        sprite?.setOrigin?.(0.5, node.kind === 'crown' ? 0.78 : 0.66)?.setDisplaySize?.(
          node.kind === 'crown' ? majorWidth : minorWidth,
          node.kind === 'crown' ? majorHeight : minorHeight,
        )?.setDepth?.(45);
        this.royalNodeSprites.push(sprite);
      }
    }

  };
}
// Small local projection helper kept outside the scene class so the marker
// renderer never falls back to image dimensions. It mirrors tilePolygon's
// public contract without making Phaser own simulation geometry.
import { tilePolygon as awaitlessTilePolygon } from '../board/projection';
