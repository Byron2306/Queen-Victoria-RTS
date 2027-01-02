import {frameCompany} from '../camera/company-view';
import {practising} from '../hud/first-command';
import {installGestures} from '../input/gestures';
import { showGuide } from '../hud/field-guide';
import { campaign, chapters } from '../session/campaign';
import { panorama } from '../render/chapter-opening';
import { boardPadding, RoyalBoard } from '../render/royal-board';
import { isTileObserved } from '../../sim/intelligence';
import { topologyForWorld } from '../../sim/territory';
import { createRoyalBattlefieldSceneClass } from './royal-battlefield-scene';
import { removeStaleUnitSprites } from './unit-sprite-lifecycle';
import {
  dragPanDelta,
  keyboardPanDelta,
  wheelZoomTarget,
  type CameraDirectionState,
  type CameraPoint,
} from '../camera/camera-input';
import {
  getBattlefieldCameraState,
  panStoredBattlefieldCamera,
  zoomStoredBattlefieldCamera,
} from '../camera/battlefield-camera-store';
import {
  tilePolygon,
} from '../board/projection';
import {
  createResponsiveBattlefieldLayout,
} from '../render/responsive-battlefield';
import {
  createBattlefieldSceneRuntime,
} from './scene-rendering';
import {
  createIntelligenceTileVisuals,
} from '../render/intelligence-visuals';
import {
  createGhostContactVisuals,
} from '../render/ghost-contacts';
import {
  nodeArtPresentation,
} from '../render/node-art-layout';
import {
  bannerArtPresentation, bannerFrame,
} from '../render/banner-art-layout';
import {
  createTriptychStrategicOverlay,
} from '../render/triptych-presentation';
import {
  UNIT_SPRITE_ORIGIN,
} from '../render/unit-grounding';
import {
  unitVisualHeightForRank,
  unitDisplaySize,
} from '../render/unit-visual-footprint';
import {
  assetUrl,
} from '../assets/base-url';
import {
  publishLiveDebug,
} from '../debug/live-debug-overlay';

type PhaserSceneBase = new (config?: any) => object;

function cameraDirectionForKey(
  key: string,
): keyof CameraDirectionState | null {
  switch (key.toLowerCase()) {
    case 'arrowleft':
    case 'a':
      return 'left';
    case 'arrowright':
    case 'd':
      return 'right';
    case 'arrowup':
    case 'w':
      return 'up';
    case 'arrowdown':
    case 's':
      return 'down';
    default:
      return null;
  }
}

export function createTriptychBattlefieldSceneClass<
  TBase extends PhaserSceneBase,
>(BaseScene: TBase) {
  const RoyalScene = createRoyalBattlefieldSceneClass(BaseScene) as any;

  return class TriptychBattlefieldScene extends RoyalScene {
    private readonly cameraDirections: CameraDirectionState = {
      left: false,
      right: false,
      up: false,
      down: false,
    };

    private layersWorld:unknown;
    private layersView='';
    private cameraDragPoint: CameraPoint | null = null;
    private dragLayoutPending = false;
    private fogTexture: any;
    private fogImage: any;
    private fogOrigin = {x:0,y:0};
    private fogModel: unknown;
    private fogKey = '';
    private intelligenceMarkers: any[] = [];
    private intelligenceVisualFingerprint = '';
    private ghostMarkers: any[] = [];
    private ghostVisualFingerprint = '';
    private bannerSprites: any[] = [];
    private bannerVisualFingerprint = '';
    private triptychPresentationReady = false;

    private cameraBounds(): {
      minX: number;
      maxX: number;
      minY: number;
      maxY: number;
    } {
      const scene = this as any;
      const width = Number(scene.scale?.width) || 1600;
      const height = Number(scene.scale?.height) || 900;

      return {
        minX: -width * 1.4,
        maxX: width * 1.4,
        minY: -height * 1.2,
        maxY: height * 1.2,
      };
    }

    private currentPresentationRuntime(): {
      layout: ReturnType<typeof createResponsiveBattlefieldLayout>;
      runtime: ReturnType<typeof createBattlefieldSceneRuntime>;
    } {
      const scene = this as any;
      const width = Number(scene.scale?.width) || 1600;
      const height = Number(scene.scale?.height) || 900;
      const layout = createResponsiveBattlefieldLayout(width, height);
      const runtime = createBattlefieldSceneRuntime(
        this.controller.displayWorld,
        this.selectedUnitId,
        layout.projection,
      );

      return { layout, runtime };
    }

    /**
     * Final Triptych presentation authority. The generic scene still contains
     * legacy sizing assumptions, so every visible Triptych frame is normalized
     * against the selected battlefield dimensions. Position comes from the
     * render model's exact tile centre; this method changes only sprite origin,
     * size, and facing, preserving movement interpolation.
     */
    private enforceTriptychUnitPresentation() {
      const { layout, runtime } = this.currentPresentationRuntime();
      const boardHeight = this.controller.displayWorld.height;
      const cellHeight = layout.boardRender.height / boardHeight;

      for (const unit of runtime.frame.units) {
        const sprite = (this.unitSprites as Map<string, any>).get(unit.id);
        const worldUnit = this.controller.displayWorld.units[unit.id];
        if (!sprite || !worldUnit) continue;

        const visualHeight = unitVisualHeightForRank({
          boardY: worldUnit.position.y,
          cellHeight,
          boardHeight,
        });
        const rawWidth = Number(sprite.width) || visualHeight;
        const rawHeight = Number(sprite.height) || visualHeight;
        const footprint = unitDisplaySize(rawWidth, rawHeight, visualHeight,
          tilePolygon(worldUnit.position, layout.projection, topologyForWorld(this.controller.displayWorld).id));

        sprite
          .setOrigin?.(UNIT_SPRITE_ORIGIN.x, UNIT_SPRITE_ORIGIN.y)
          ?.setDisplaySize?.(footprint.width, footprint.height);

        const scaleX = Math.abs(Number(sprite.scaleX) || 1);
        const scaleY = Math.abs(Number(sprite.scaleY) || 1);
        sprite.setScale?.(scaleX * (sprite.poseFacing ?? unit.scaleX), scaleY);
      }
      return runtime.frame.units;
    }

    private refreshIntelligenceFrontier(force = false): void {
      const scene = this as any;
      const { layout, runtime } = this.currentPresentationRuntime();
      // Fog has a single depth. Keep a padded surface and translate it with
      // the painted board instead of rebuilding hundreds of Phaser polygons.
      const projection = layout.projection;
      const {width,height} = scene.scale ?? {};
      const pad = boardPadding(width);
      const {x,y} = projection.topLeft;
      const dx = x-this.fogOrigin.x, dy = y-this.fogOrigin.y;
      const view = [width,height,getBattlefieldCameraState().zoom].join('/');
      if (this.fogImage && this.fogKey === view && this.fogModel === runtime.intelligenceOverlay
          && Math.max(Math.abs(dx),Math.abs(dy)) < pad-2) {
        this.fogImage.setPosition(dx-pad,dy-pad);
        return;
      }
      const visuals = createIntelligenceTileVisuals(
        runtime.intelligenceOverlay,
      ).filter(visual => visual.alpha > 0);
      if (scene.textures?.createCanvas && scene.add?.image) {
        const scale = Math.min(1,2048/(Math.max(width,height)+2*pad));
        const w = Math.ceil((width+2*pad)*scale), h = Math.ceil((height+2*pad)*scale);
        const texture = this.fogTexture ??= scene.textures.createCanvas('royal-fog',w,h);
        if (texture) {
          if (texture.width!==w || texture.height!==h) texture.setSize(w,h);
          const ctx: CanvasRenderingContext2D = texture.getContext();
          ctx.save();
          ctx.clearRect(0,0,w,h);
          ctx.scale(scale,scale);
          ctx.translate(pad,pad);
          const topology = topologyForWorld(this.controller.displayWorld).id;
          const colour = (rgb:number) => '#'+rgb.toString(16).padStart(6,'0');
          for (const v of visuals) {
            const points = tilePolygon(v.cell,projection,topology);
            if (points[0]!.y>height+pad || points[1]!.y< -pad) continue;
            ctx.beginPath();
            for (const p of points) ctx.lineTo(p.x,p.y);
            ctx.closePath();
            ctx.fillStyle = colour(v.fill);
            ctx.globalAlpha = v.alpha;
            ctx.fill();
            ctx.strokeStyle = colour(v.stroke);
            ctx.globalAlpha = v.strokeAlpha;
            ctx.stroke();
          }
          ctx.restore();
          texture.refresh();
          this.fogImage ??= scene.add.image(0,0,texture).setOrigin(0).setDepth(620);
          this.fogImage.setPosition(-pad,-pad).setDisplaySize(w/scale,h/scale);
          this.fogOrigin = {x,y};
          this.fogKey = view;
          this.fogModel = runtime.intelligenceOverlay;
          return;
        }
      }
      const camera = getBattlefieldCameraState();
      const fingerprint = [
        camera.panX.toFixed(2),
        camera.panY.toFixed(2),
        camera.zoom.toFixed(3),
        ...visuals.map(visual => `${visual.id}:${visual.treatment}`),
      ].join('|');

      if (!force && fingerprint === this.intelligenceVisualFingerprint) {
        return;
      }

      this.intelligenceVisualFingerprint = fingerprint;

      for (const marker of this.intelligenceMarkers) {
        marker?.destroy?.();
      }
      this.intelligenceMarkers = [];

      if (!scene.add?.polygon) {
        return;
      }

      for (const visual of visuals) {
        const points = tilePolygon(visual.cell, layout.projection, topologyForWorld(this.controller.displayWorld).id);
        const center = points.reduce(
          (sum, point) => ({
            x: sum.x + point.x / points.length,
            y: sum.y + point.y / points.length,
          }),
          { x: 0, y: 0 },
        );
        const localPoints = points.flatMap(point => [
          point.x - center.x,
          point.y - center.y,
        ]);
        const marker = scene.add.polygon(
          center.x,
          center.y,
          localPoints,
          visual.fill,
          visual.alpha,
        );

        marker?.setOrigin?.(0, 0);
        marker
          ?.setStrokeStyle?.(
            1,
            visual.stroke,
            visual.strokeAlpha,
          )
          ?.setDepth?.(visual.depth);

        this.intelligenceMarkers.push(marker);
      }
    }

    private refreshGhostContacts(force = false): void {
      const scene = this as any;
      const { layout, runtime } = this.currentPresentationRuntime();
      const ghosts = createGhostContactVisuals(
        runtime.presented,
        layout.projection,
        topologyForWorld(this.controller.displayWorld).id,
      );
      const camera = getBattlefieldCameraState();
      const fingerprint = [
        camera.panX.toFixed(2),
        camera.panY.toFixed(2),
        camera.zoom.toFixed(3),
        ...ghosts.map(ghost =>
          `${ghost.unitId}:${ghost.cell.x},${ghost.cell.y}:r${ghost.lastSeenRound}`,
        ),
      ].join('|');

      if (!force && fingerprint === this.ghostVisualFingerprint) {
        return;
      }

      this.ghostVisualFingerprint = fingerprint;

      for (const marker of this.ghostMarkers) {
        marker?.destroy?.();
      }
      this.ghostMarkers = [];

      if (!scene.add?.ellipse) {
        return;
      }

      for (const ghost of ghosts) {
        const marker = scene.add.ellipse(
          ghost.anchor.x,
          ghost.anchor.y,
          30,
          30,
          0xc3b8d8,
          ghost.opacity,
        );

        marker?.setOrigin?.(0.5);
        marker
          ?.setStrokeStyle?.(2, 0xd8ccef, 0.7)
          ?.setDepth?.(ghost.depth);

        this.ghostMarkers.push(marker);

        if (scene.add?.text) {
          const label = scene.add.text(
            ghost.anchor.x,
            ghost.anchor.y - 24,
            `LAST SEEN R${ghost.lastSeenRound}`,
            {
              fontFamily: 'serif',
              fontSize: '10px',
              color: '#d8ccef',
            },
          );
          label?.setOrigin?.(0.5, 1);
          label?.setAlpha?.(0.72);
          label?.setDepth?.(ghost.depth + 1);
          this.ghostMarkers.push(label);
        }
      }
    }

    private refreshBattlefieldIntelligence(force = false): void {
      this.refreshIntelligenceFrontier(force);
      this.refreshGhostContacts(force);
    }

    private refreshBannerSprites(force = false): void {
      const scene = this as any;
      const width = Number(scene.scale?.width) || 1600;
      const height = Number(scene.scale?.height) || 900;
      const layout = createResponsiveBattlefieldLayout(width, height);
      const overlay = createTriptychStrategicOverlay(
        scene.controller.displayWorld,
        layout.projection,
      );
      const world: import('../../sim/types').WorldState = this.controller.displayWorld;
      const banners = overlay.banners.filter(b => b.faction==='victoria' || isTileObserved(world,'victoria',b.cell));
      const occupied = new Set<string>();
      if (banners.length) {
        for (const u of Object.values(world.units)) {
          if (u.faction==='victoria' || isTileObserved(world,'victoria',u.position)) occupied.add(u.position.x+','+u.position.y);
        }
        for (const f of overlay.fortifications) {
          if (f.faction==='victoria' || isTileObserved(world,'victoria',f.cell)) occupied.add(f.cell.x+','+f.cell.y);
        }
      }
      const camera = getBattlefieldCameraState();
      const fingerprint = [
        width,
        height,
        camera.panX.toFixed(2),
        camera.panY.toFixed(2),
        camera.zoom.toFixed(3),
        scene.controller.displayWorld.turn.round,
        ...occupied,
        ...banners.map(banner =>
          `${banner.id}:${banner.faction}:${banner.anchor.x.toFixed(2)}:${banner.anchor.y.toFixed(2)}:${banner.roundsHeld}:${banner.contestedBy ?? 'clear'}`,
        ),
      ].join('|');

      if (!force && fingerprint === this.bannerVisualFingerprint) return;
      this.bannerVisualFingerprint = fingerprint;

      for (const sprite of this.bannerSprites) sprite?.destroy?.();
      this.bannerSprites = [];

      if (!scene.add?.image) return;
      for (const banner of banners) {
        const corners = tilePolygon(banner.cell,layout.projection,topologyForWorld(world).id);
        const tileWidth = Math.abs(corners[2]!.x-corners[1]!.x);
        const shared = occupied.has(banner.cell.x+','+banner.cell.y);
        const art = bannerArtPresentation(banner.faction, tileWidth*(shared ? .62 : 1));
        const x = banner.anchor.x+(shared ? tileWidth*.32 : 0);
        const y = banner.anchor.y-(shared ? tileWidth*.25 : 0);
        const sprite = scene.add.image(
          x,
          y,
          art.textureKey,
        );
        sprite
          ?.setOrigin?.(art.origin.x, art.origin.y)
          ?.setDisplaySize?.(art.displayWidth, art.displayHeight)
          ?.setDepth?.(1748);
        this.bannerSprites.push(sprite);

        if (scene.add?.text) {
          const status = banner.contestedBy
            ? 'CONTESTED'
            : `${banner.roundsHeld}/2`;
          const label = scene.add.text(
            x,
            y - art.displayHeight * art.origin.y - 2,
            status,
            {
              fontFamily: 'Georgia, serif',
              fontSize: '10px',
              fontStyle: 'bold',
              color: banner.faction === 'victoria' ? '#ffd46a' : '#c99cff',
              stroke: '#160907',
              strokeThickness: 3,
            },
          );
          label?.setOrigin?.(0.5, 1)?.setDepth?.(1750);
          this.bannerSprites.push(label);
        }
      }
    }

    /**
     * Camera-bound overlays must be regenerated from the same current
     * projection as the board and units. Keeping this as one refresh boundary
     * prevents selection, movement, strategic/watchtower, nodes, banners, and
     * intelligence layers from retaining pre-pan screen coordinates.
     */
    refreshCameraBoundPresentation(force = false): void {
      const scene = this as any;
      scene.redrawRoyalMoveMarkers?.();
      scene.redrawStrategicOverlay?.(force);
      this.redrawRoyalNodes(force);
      this.refreshBannerSprites(force);
      this.refreshBattlefieldIntelligence(force);
    }

    private redrawRoyalNodes(force = false): void {
      const scene = this as any;
      const width = Number(scene.scale?.width) || 1600;
      const height = Number(scene.scale?.height) || 900;
      const layout = createResponsiveBattlefieldLayout(width, height);
      const runtime = createBattlefieldSceneRuntime(
        scene.controller.displayWorld,
        scene.selectedUnitId,
        layout.projection,
      );
      const camera = getBattlefieldCameraState();
      const signature = [
        width,
        height,
        camera.panX.toFixed(2),
        camera.panY.toFixed(2),
        camera.zoom.toFixed(3),
        ...runtime.frame.nodes.map((node: any) =>
          `${node.id}:${node.owner ?? 'neutral'}:${node.contested ? 1 : 0}`,
        ),
      ].join('|');

      if (!force && signature === scene.royalNodeSignature) return;
      scene.royalNodeSignature = signature;

      for (const sprite of scene.royalNodeSprites ?? []) {
        sprite?.destroy?.();
      }
      scene.royalNodeSprites = [];

      const tileWidth = layout.boardRender.width / scene.controller.displayWorld.width;

      for (const node of runtime.frame.nodes) {
        const art = nodeArtPresentation(
          node.kind,
          node.owner,
          node.contested,
          tileWidth,
        );
        const size = Math.min(art.displayWidth, tileWidth * (node.kind === 'crown' ? .72 : .48));
        const groundY = node.y + size * 0.18;

        if (node.contested && node.kind === 'crown') {
          const contestedFloor = scene.add.image(
            node.x,
            groundY,
            'royal-tile-contested',
          );
          contestedFloor
            ?.setOrigin?.(0.5, 0.5)
            ?.setDisplaySize?.(size * 1.15, size * 0.38)
            ?.setAlpha?.(0.84)
            ?.setDepth?.(42);
          scene.royalNodeSprites.push(contestedFloor);
        }

        const sprite = scene.add.image(node.x, groundY, art.textureKey);
        sprite?.setCrop?.(
          art.crop.x,
          art.crop.y,
          art.crop.width,
          art.crop.height,
        );
        sprite
          ?.setOrigin?.(art.origin.x, art.origin.y)
          ?.setDisplaySize?.(size * sprite.width / art.crop.width, size * sprite.height / art.crop.width)
          ?.setOrigin?.((art.crop.x + art.crop.width / 2) / sprite.width, (art.crop.y + art.crop.height) / sprite.height)
          ?.setDepth?.(45);
        scene.royalNodeSprites.push(sprite);
      }
    }

    private failedAssets=0;
    preload(): void {
      const loader=(this as any).load;
      const status=typeof document==='undefined'?null:document.querySelector?.('.royal-loading');
      if(status){
        const progress=(value:number)=>{status.textContent='Mustering the royal company… '+Math.floor(value*100)+'%';};
        const missing=()=>{this.failedAssets++;};
        loader.on('progress',progress);
        loader.on('loaderror',missing);
        loader.once('complete',()=>{
          loader.off('progress',progress);
          loader.off('loaderror',missing);
        });
      }
      super.preload();
      const scene = this as any;
      (campaign ? chapters : chapters.slice(0,1)).forEach((_,i)=>scene.load?.image?.('chapter-'+i,panorama(i)));
      for (const key of ['relief','causeway','water','aftermath']) scene.load?.image?.(key,assetUrl('assets/battlefield/'+key+'.webp'));
      scene.load?.image?.('royal-marble',assetUrl('assets/battlefield/marble.webp'));
      scene.load?.image?.('royal-lion',assetUrl('assets/battlefield/lion.webp'));
      for (const side of ['victoria','shadow']) {
        scene.load.spritesheet?.('royal-banner-'+side,assetUrl('assets/banners/'+side+'.webp'),{frameWidth:160,frameHeight:160});
      }
    }

    private readonly royalBoard = new RoyalBoard();
    private floor: any;
    private floorField: unknown;
    private floorWater: unknown;
    private floorRound?: number;
    private floorMemory: unknown;
    private drawFloor(): void {
      const scene = this as any;
      if (!scene.add?.graphics) return;
      const {layout, runtime} = this.currentPresentationRuntime();
      this.floorField = scene.controller.displayWorld.field;
      this.floorWater = scene.controller.displayWorld.rivers;
      this.floorRound = scene.controller.displayWorld.turn.round;
      this.floorMemory = scene.controller.displayWorld.intelligence.byFaction.victoria;
      const topology = topologyForWorld(scene.controller.displayWorld);
      const key = 'chapter-'+campaign?.chapter;
      if (campaign && scene.textures?.exists?.(key)) {
        const area = layout.board;
        scene.boardSprite?.setTexture(key).setPosition(scene.scale.width/2,area.y+area.height/2)
          .setDisplaySize(scene.scale.width,area.height).setAlpha(.81);
      } else scene.boardSprite?.setPosition(scene.scale.width / 2, scene.scale.height / 2)
        .setDisplaySize(scene.scale.width, scene.scale.height).setAlpha(.73);
      if (this.royalBoard.render(scene,runtime.presented.tiles,layout.projection,topology,campaign?.chapter)) return;
      const floor = this.floor ??= scene.add.graphics().setDepth(1);
      floor.clear();
      for (const {cell,polarity} of runtime.presented.tiles) {
        const points = tilePolygon(cell, layout.projection, topology.id);
        const dark = polarity ? polarity === 'black' : (cell.x + cell.y) % 2;
        floor.fillStyle(dark ? 0x504657 : 0xc5af88, 1);
        floor.fillPoints(points, true);
        floor.lineStyle(1, 0x241c26, .9);
        floor.strokePoints(points, true);
        floor.lineStyle(1, 0xffdc92, .52);
        floor.lineBetween(points[0]!.x, points[0]!.y, points[3]!.x, points[3]!.y);
      }
    }

    private framed?: {width:number;height:number};
    layoutBattlefield(): void {
      const {width,height}=(this as any).scale ?? {};
      if (!practising && width>=height && height>0 &&
          (this.framed?.width!==width || this.framed?.height!==height)) {
        const view={width,height};
        frameCompany(view,this.framed,this.controller.displayWorld.units['victoria-queen']?.position ?? {x:6,y:16});
        this.framed=view;
      }
      this.dragLayoutPending = false;
      super.layoutBattlefield();
      this.drawFloor();

      if (this.triptychPresentationReady) {
        this.enforceTriptychUnitPresentation();
        this.refreshCameraBoundPresentation(true);
      }
    }

    create(): void {
      if(this.failedAssets){
        document.querySelector('.royal-loading')?.remove();
        showGuide({title:'Battlefield download interrupted',required:true,
          lines:['Some of the battlefield artwork failed to load. Check your connection and try again.'],
          actions:[{label:'Reload game',run:()=>location.reload()}]});
        (this as any).scene.pause();
        return;
      }
      super.create();

      this.triptychPresentationReady = true;

      this.enforceTriptychUnitPresentation();
      this.refreshCameraBoundPresentation(true);

      const scene = this as any;
      const keyboard = scene.input?.keyboard;
      const canvas:HTMLCanvasElement|undefined=scene.game?.canvas;
      if(canvas?.addEventListener) {
        const stop=installGestures(canvas,scene,()=>this.cameraBounds(),()=>{this.cameraDragPoint=null;});
        scene.events?.once('shutdown',stop);
      }
      const input = scene.input;

      keyboard?.on?.(
        'keydown',
        (event: { key?: string }) => {
          if(typeof document!=='undefined'&&document.querySelector('dialog[open]')) return;
          const direction = cameraDirectionForKey(event.key ?? '');
          if (direction) this.cameraDirections[direction] = true;
        },
      );

      keyboard?.on?.(
        'keyup',
        (event: { key?: string }) => {
          const direction = cameraDirectionForKey(event.key ?? '');
          if (direction) this.cameraDirections[direction] = false;
        },
      );

      input?.on?.(
        'pointerdown',
        (pointer: { x?: number; y?: number }) => {
          const x = Number(pointer.x);
          const y = Number(pointer.y);
          if (Number.isFinite(x) && Number.isFinite(y)) {
            const { layout } = this.currentPresentationRuntime();
            if (y < layout.board.y || y >= layout.hud.y) return;
            if (scene.pinching || (this as any).ignoreTap || (typeof document !== 'undefined' && document.querySelector('dialog[open]'))) return;
            this.cameraDragPoint = { x, y };

            publishLiveDebug(
              'pointerdown',
              {
                x,
                y,
                dragAnchor:
                  this.cameraDragPoint,
                camera:
                  getBattlefieldCameraState(),
              },
            );
          }
        },
      );

      input?.on?.(
        'pointermove',
        (pointer: { x?: number; y?: number }) => {
          if (!this.cameraDragPoint || scene.pinching) return;

          const x = Number(pointer.x);
          const y = Number(pointer.y);
          if (!Number.isFinite(x) || !Number.isFinite(y)) return;

          const next = { x, y };
          const delta = dragPanDelta(this.cameraDragPoint, next);
          this.cameraDragPoint = next;

          const camera =
            panStoredBattlefieldCamera(
              delta,
              this.cameraBounds(),
            );

          publishLiveDebug(
            'pointermove',
            {
              x,
              y,
              delta,
              dragAnchor:
                this.cameraDragPoint,
              camera,
            },
          );

          // Apply every input delta, but project the board once per game frame.
          if (scene.game?.canvas) this.dragLayoutPending = true;
          else this.layoutBattlefield();
        },
      );

      const endDrag = () => {
        publishLiveDebug(
          'pointerup',
          {
            dragAnchor:
              this.cameraDragPoint,
            camera:
              getBattlefieldCameraState(),
          },
        );

        this.cameraDragPoint = null;
      };

      input?.on?.('pointerup', endDrag);
      input?.on?.('pointerupoutside', endDrag);

      input?.on?.(
        'wheel',
        (
          _pointer: unknown,
          _currentlyOver: unknown,
          _deltaX: number,
          deltaY: number,
        ) => {
          if(typeof document!=='undefined'&&document.querySelector('dialog[open]')) return;
          const current = getBattlefieldCameraState();
          zoomStoredBattlefieldCamera(
            wheelZoomTarget(current.zoom, deltaY),
          );
          this.layoutBattlefield();
        },
      );
    }

    update(time: number, delta: number): void {
      if(this.failedAssets)return;
      const keyboardDelta = keyboardPanDelta(
        this.cameraDirections,
        delta,
        520,
      );

      if(typeof document!=='undefined'&&document.querySelector('dialog[open]')) {
        Object.assign(this.cameraDirections,{left:false,right:false,up:false,down:false});
      } else if (keyboardDelta.x !== 0 || keyboardDelta.y !== 0) {
        panStoredBattlefieldCamera(
          keyboardDelta,
          this.cameraBounds(),
        );
        this.layoutBattlefield();
      }

      if (this.dragLayoutPending) this.layoutBattlefield();
      super.update(time, delta);
      if (this.floorField !== this.controller.displayWorld.field ||
          this.floorWater !== this.controller.displayWorld.rivers ||
          this.floorRound !== this.controller.displayWorld.turn.round || this.floorMemory !== this.controller.displayWorld.intelligence.byFaction.victoria) this.drawFloor();
      const visible = this.enforceTriptychUnitPresentation();
      const camera=getBattlefieldCameraState();
      const view=[this.scale?.width,this.scale?.height,camera.panX,camera.panY,camera.zoom].join('/');
      if(this.layersWorld!==this.controller.displayWorld||this.layersView!==view){
        this.layersWorld=this.controller.displayWorld;
        this.layersView=view;
        this.refreshBattlefieldIntelligence();
        this.refreshBannerSprites();
      }
      const still = (this as any).reducedMotion;
      for (const sprite of this.bannerSprites) {
        if (sprite.type !== 'Image') continue;
        const beat = Math.floor(time/145) + Math.abs(Math.floor(sprite.x/19));
        const frame = still ? 0 : bannerFrame(beat);
        if (sprite.frame?.name !== frame) sprite.setFrame(frame);
      }

      const liveUnitIds = new Set<string>(
        visible.map(unit => unit.id),
      );

      removeStaleUnitSprites(
        this.unitSprites,
        liveUnitIds,
      );
    }
  } as unknown as {
    new (): InstanceType<TBase> & {
      create(): void;
      update(time: number, delta: number): void;
    };
  };
}
