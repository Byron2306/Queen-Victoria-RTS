import {colours,collapse,danger,impactLabel,insignia,runningLights,strikePreview} from '../render/art-of-war';
import {counterMarch,musterAdvice,lifeline,visibleThreat} from '../hud/adviser';
import {recruitCost} from '../../sim/production';
import {score as music} from '../render/score';
import {campaignTip} from '../hud/briefing';
import {practising,coach,counsel} from '../hud/first-command';
import {beginChapter} from '../session/campaign';
import {exportBackup,returnToTitle,recoveryActions} from '../hud/archive';
import {checkpoints} from '../session/campaign';
import {preferences,standard,savePreference,confirmTurn} from '../hud/standard';
import {strategist,operationName} from '../hud/strategist';
import {warrants,outcomes} from '../hud/grudge';
import {buyWard,blades} from '../../sim/grudge';
import {intelligenceReport} from '../hud/thinking';
import {counters} from '../../sim/thinking';
import {pressureReport} from '../../sim/difficulty';
import {captain,warDusk,siegeOrder,warReport} from '../../sim/war';
import {warRoom,coronation} from '../hud/crowns';
import {questText,resolveQuest,roadEpilogue} from '../session/roads';
import {atlas} from '../hud/atlas';
import {ending,route} from '../session/overworld';
import {resolveSuccession} from '../../sim/dynasty';
import {nightfall,web} from '../../sim/intrigue';
import {openCourt} from '../hud/audience';
import {audience,seal} from '../../sim/council';
import {hall,rememberFallen} from '../hud/vigil';
import {settleSpirit} from '../../sim/spirit';
import { eligible, service, care } from '../../sim/brotherhood';
import { groundReport, patchAt, forecastSky } from '../../sim/wildfire';
import {fireWatch, forestOrders} from '../hud/fire-watch';
import {FireFront} from '../render/fire-front';
import type { TacticalOrder } from "../../sim/orders";
import { waterAt, waterLabel, highWater, submerged, contested } from '../../sim/rivers';
import { terrainAt } from '../../sim/terrain';
import { survey, benefits } from '../hud/terrain-map';
import { Duel, weapon } from '../render/duel';
import { court } from '../hud/court';
import { scarArt } from '../render/field-scars';
import { freshLegacy, remember, honours, friendshipNews } from '../session/legacy';
import { plannedCompany, warCouncil } from '../hud/war-council';
import { showRoll } from '../hud/company-roll';
import { withCompany, chronicle, member, identity, muster, type Company } from '../session/company';
import { setClimate, showOpening, sky } from '../render/chapter-opening';
import { BattleStory } from '../render/royal-dialogue';
import { fieldAudio } from '../render/field-audio';
import { CueSounds, drawEffects } from '../render/battle-effects';
import { campaign, chapters, checkpoint, setCampaign, saveFailed, wonChapter, type Campaign } from '../session/campaign';
import { siegeDamage } from '../../sim/siege';
import { treasury, powerCard, recruitCard, showGuide, supplyText } from '../hud/field-guide';
import { refreshAllIntelligence, isTileObserved } from '../../sim/intelligence';
import { supplyRoute } from '../render/supply-route';
import { incomingHeroDamageBps, outgoingHeroDamageBps } from '../../sim/abilities';
import { UNIT_COMBAT_PROFILES } from '../../sim/combat';
import { zoomStoredBattlefieldCamera, panStoredBattlefieldCamera } from '../camera/battlefield-camera-store';
import { isInsideCaptureZone } from '../../sim/nodes';
import { tileId } from '../../sim/board-topology';
import { deriveFactionSupply, supplyStatusForUnit } from '../../sim/supply';
import { deployReadyUnit, legalDeploymentCells } from '../../sim/deployment';
import { getFortificationAt, fortificationsFor } from '../../sim/fortifications';
import { STRATEGIC_COMMAND_BUTTONS } from '../input/strategic-controls';
import { legalStrategicTargets, stageStrategicTarget, type StrategicTargetMode } from '../input/strategic-targeting';
import { tileCenter } from '../board/projection';
import { inPromotionZone } from '../../sim/promotion';
import { applyBattlefieldHudLayout, hudSideWidth } from '../hud/responsive-layout';
import { topologyForWorld } from '../../sim/territory';
import { createBattlefieldSceneClass } from './phaser-scene';
import { createRoyalBattlefieldGuidance } from './royal-battlefield-guidance';
import { findVictoriaUnitAtPoint } from '../input/unit-tap-target';
import { assetUrl } from '../assets/base-url';
import { canUnitAttackTarget } from '../../sim/combat';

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

import { fortFrame, fortKinds } from '../render/fort-art';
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
    private nodeWorld?:WorldState;
    private nodeLayout?:ReturnType<typeof createResponsiveBattlefieldLayout>;
    private royalNodeSignature = '';
    private royalStrategicSignature = '';
    private overlaySnapshot?:WorldState;
    private overlayKey='';
    private lastProductionFeedback: ProductionReceipt | null = null;

    preload(): void {
      super.preload();
      const self = this as any;
      self.load.spritesheet?.('forts',assetUrl('assets/battlefield/forts.webp'),{frameWidth:192,frameHeight:192});
      self.load.spritesheet?.('campaign-art',assetUrl('assets/units/campaign.webp'),{frameWidth:144,frameHeight:144});
      const images: ReadonlyArray<readonly [string, string]> = [
        ['prison-camp','assets/battlefield/gaol.webp'],
        ['royal-tile-contested', 'assets/compact/tile-contested.webp'],
        ['royal-node-major-neutral', 'assets/nodes/node-major-neutral.png'],
        ['royal-node-major-victoria', 'assets/nodes/node-major-victoria.png'],
        ['royal-node-major-shadow', 'assets/nodes/node-major-shadow.png'],
        ['royal-node-minor-neutral', 'assets/compact/node-minor-neutral.webp'],
        ['royal-node-minor-victoria', 'assets/compact/node-minor-victoria.webp'],
        ['royal-node-minor-shadow', 'assets/compact/node-minor-shadow.webp'],
        ['royal-node-minor-contested', 'assets/compact/node-minor-contested.webp'],
      ];
      for (const [key, path] of images) self.load.image(key, assetUrl(path));
    }

    private legacy=campaign?.legacy??freshLegacy();
    private priorScars=this.legacy.scars;
    private dispatch:(()=>void)|null=null;
    private climateRound=0;
    private company:Company = {};
    private recalled = new Set<string>();
    private memorialPlayed = false;
    private narrative = new BattleStory(campaign?.chapter);

    private lessonUpdate?:()=>void;
    create(): void {
      if(practising){
        this.controller.runtime.world=beginChapter().world;
        this.controller.playback.speed=2;
        zoomStoredBattlefieldCamera(2.1);
        // Phaser listens at window level even when a native dialog covers the canvas.
        (this as any).input.enabled=false;
        (this as any).game.input.enabled=false;
      }
      super.create();
      if (typeof window!=='undefined') {
        (this as any).reducedMotion=preferences.still;
        this.duel.enabled=!(this as any).reducedMotion;
        try { this.duel.enabled=(localStorage.getItem('victoria.duels')??String(this.duel.enabled))==='true'&&!preferences.still; } catch {}
      }
      this.company = campaign?.company ?? muster(this.controller.world);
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

      if(campaign)music.cue(campaign.chapter===2?'shadow-king':'first-command');
      this.climateRound=this.controller.world.turn.round;
      setClimate(campaign?.chapter??0,this.climateRound);
      if (campaign) {
        if (campaign.world===campaign.start) showOpening(campaign.chapter);
      } else if(!practising) fieldAudio.scene(this.narrative.intro(),true);
      this.wireStrategicControls();
      if(!practising)this.installOrders();
      if(typeof document!=='undefined')document.querySelector?.('.royal-loading')?.remove();
      this.tuneHudReadability();
      this.updatePlayback();
      this.redrawRoyalNodes(true);
      this.redrawStrategicOverlay(true);
      this.refreshRoyalGuidance();
      this.redrawRoyalMoveMarkers();
      this.refreshStrategicControls();
    }

    update(time: number, delta: number): void {
      const view=(this as any).scale;
      this.controller.playback.cinematic=this.duel.enabled && !practising && !preferences.light &&
        !preferences.still && view?.height>=320 && view.width>=view.height;
      super.update(time, delta);
      if(practising){
        const self=this as any;
        this.lessonUpdate??=coach(this.controller,{
          select:id=>this.selectUnit(id),
          recruit:()=>this.recruitOrPromote('pawn'),
          deploy:p=>{this.mode='ready';this.targetAction(p)},
          power:()=>this.queueVictoriaAbility('royal_decree'),
          commit:()=>this.resolveRound(),
        },p=>this.centre(p),p=>tileCenter(p,createResponsiveBattlefieldLayout(self.scale.width,self.scale.height).projection,topologyForWorld(this.controller.world).id));
        this.lessonUpdate();
      }
      this.updatePlayback();
      this.redrawRoyalNodes();
      this.redrawStrategicOverlay();
      const scene=this as any;
      const key=[this.selectedUnitId,this.controller.runtime.commands.peekTactical().length].join('/');
      if(scene.controlsWorld!==this.controller.displayWorld||scene.controlsKey!==key){
        this.refreshStrategicControls();
        scene.controlsWorld=this.controller.displayWorld;
        scene.controlsKey=key;
      }
    }

    selectUnit(unitId: string | null): void {
      super.selectUnit(unitId);
      const soldier = unitId && member(this.controller.world.units[unitId]);
      if (soldier && !this.controller.playback.cue) {
        const record=this.company[soldier.id];
        const remember=campaign && record?.battles.some(b=>b!==chapters[campaign!.chapter]!.title) && !this.recalled.has(soldier.id);
        if (remember) this.recalled.add(soldier.id);
        fieldAudio.troop({soldier,take:remember?3:0});
      }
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
      if(cell && !this.mode && typeof document!=='undefined') {
        const down=Object.values(this.controller.world.brotherhood?.down??{}) as import('../../sim/brotherhood').Casualty[];
        const patient=down.find(d=>(d.camp?.cell??d.unit.position).x===cell.x && (d.camp?.cell??d.unit.position).y===cell.y);
        if(patient && !this.controller.world.occupancy[cell.x+','+cell.y] && !self.selectedUnitId) {
          this.openCompany(patient.unit.id);
          return;
        }
      }
      if (this.mode) {
        if (cell) this.targetAction(cell);
        return;
      }
      if (cell && terrainAt(self.controller.displayWorld,cell)==='mountain') {
        this.royalGuideInstruction.setText(benefits.mountain);
        applyBattlefieldHudLayout(this);
        return;
      }
      const fort = cell && getFortificationAt(self.controller.world,cell);
      if (fort && fort.faction !== 'victoria' && isTileObserved(self.controller.world,'victoria',fort.cell)) {
        const actor = self.controller.world.units[self.selectedUnitId];
        const inRange = actor && siegeDamage(self.controller.world,actor,fort);
        showGuide({title:'Enemy '+fort.kind, lines:[fort.durability+' durability · One order per strike · '+(inRange||1)+' damage. Adjacent batteries boost siege attacks.'],
          reason:!inRange ? 'Select a unit in attack range' : self.controller.runtime.commands.peekTactical().length >= 4 ? 'No orders left' : '',
          actions:[{label:'Attack fort',run:()=>{
            self.controller.runtime.commands.siege(self.controller.world,actor.id,fort.id);
            this.refreshRoyalGuidance();
            this.redrawRoyalMoveMarkers();
          }}]});
        return;
      }
      const exact = cell && self.controller.displayWorld.occupancy[`${cell.x},${cell.y}`];
      const fieldWorld:WorldState=this.controller.world;
      const soldier=fieldWorld.units[self.selectedUnitId];
      if(typeof document!=='undefined' && cell && fieldWorld.field && soldier?.faction==='victoria' &&
          (!exact || exact===soldier.id) && (!exact || patchAt(fieldWorld,cell)) &&
          (patchAt(fieldWorld,cell) || terrainAt(fieldWorld,cell)==='forest') &&
          Math.max(Math.abs(soldier.position.x-cell.x),Math.abs(soldier.position.y-cell.y))<=1) {
        const commands=this.controller.runtime.commands;
        const staged:readonly TacticalOrder[]=commands.peekTactical();
        const assigned=staged.some(o=>'cell' in o && o.cell.x===cell.x && o.cell.y===cell.y &&
          ['ignite','fell','restore','douse'].includes(o.kind));
        const refresh=()=>{self.refreshHudText();this.refreshRoyalGuidance();this.redrawRoyalMoveMarkers();};
        const march=self.currentSelectionOverlay.destinations.some((d:any)=>d.cell.x===cell.x && d.cell.y===cell.y);
        forestOrders(fieldWorld,cell,kind=>{commands.landscape(fieldWorld,soldier.id,cell,kind);refresh();},
          march?()=>{commands.move(fieldWorld,soldier.id,cell);refresh();}:null,
          assigned?'Already assigned · Edit in War Council':staged.length>=fieldWorld.turn.royalCommandsRemaining.victoria?'No orders left':'');
        return;
      }
      if (exact && self.controller.world.units[exact]?.faction === 'victoria') {
        this.selectUnit(exact);
        return;
      }
      if (exact && self.unitSprites.has(exact) && self.selectedUnitId &&
          self.controller.displayWorld.units[exact]?.faction === 'obsidian' &&
          canUnitAttackTarget(self.controller.displayWorld, self.selectedUnitId, exact)) {
        self.controller.runtime.commands.attack(self.controller.displayWorld, self.selectedUnitId, exact);
        self.refreshHudText();
        this.refreshRoyalGuidance();
        this.redrawRoyalMoveMarkers();
        return;
      }
      const game=this.controller.world;
      const water=cell && waterAt(game,cell);
      if(cell && water && !exact) {
        const id=self.selectedUnitId;
        const unit=game.units[id];
        const commands=this.controller.runtime.commands;
        const staged=commands.peekTactical();
        const nearby=unit?.faction==='victoria' &&
          Math.max(Math.abs(unit.position.x-cell.x),Math.abs(unit.position.y-cell.y))===1;
        if(water.kind==='bridge' && nearby) {
          const busy=water.worked===game.turn.round || staged.some((o:TacticalOrder)=>
            (o.kind==='demolish'||o.kind==='rebuild') && o.cell.x===cell.x && o.cell.y===cell.y);
          const locked=contested(game,cell,'victoria');
          const actions=[];
          const refresh=()=>{
            self.refreshHudText();
            this.refreshRoyalGuidance();
            this.redrawRoyalMoveMarkers();
          };
          if(self.currentSelectionOverlay.destinations.some((d:any)=>d.cell.x===cell.x && d.cell.y===cell.y))
            actions.push({label:'March onto bridge',run:()=>{commands.move(game,id,cell);refresh();}});
          for(const kind of ['demolish','rebuild'] as const) {
            if(locked || busy || (kind==='demolish'?water.hp===0:water.hp===2)) continue;
            actions.push({label:kind==='demolish'?'Demolish −1':'Rebuild +1',
              run:()=>{commands.bridge(game,id,cell,kind);refresh();}});
          }
          showGuide({title:waterLabel(game,cell),lines:[
            water.hp+'/2 integrity · One order per step, once per bridge each round. At zero, movement and supply stop.',
            locked?'Contested · Clear the enemy to resume work and supply.':busy?'Work already assigned this round.':'Leave the span empty while working.'],
            reason:staged.length>=game.turn.royalCommandsRemaining.victoria?'No orders left':'',actions});
          return;
        }
        if(submerged(game,cell) || !unit) {
          this.royalGuideInstruction.setText(waterLabel(game,cell)+(water.kind==='bridge'?' · Select an adjacent unit to work here.':''));
          applyBattlefieldHudLayout(this);
          return;
        }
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

    private ordersButton?:HTMLButtonElement;
    private installOrders(){
      if(typeof document==='undefined'||!document.createElement||!(this as any).game?.canvas) return;
      const self=this as any;
      const launch=this.ordersButton=document.createElement('button');
      launch.textContent='☰ Orders';
      launch.className='order-launch';
      launch.setAttribute('aria-label','Orders and settings');
      launch.setAttribute('aria-keyshortcuts','O');
      launch.onclick=()=>this.orders();
      document.body.append(launch);
      const status=document.createElement('div');
      status.className='order-status';
      status.role='status';
      document.body.append(status);
      self.announce=(text:string)=>{if(status.textContent!==text)status.textContent=text;};
      const key=(event:KeyboardEvent)=>{
        if(event.repeat||event.ctrlKey||event.metaKey||event.altKey||document.querySelector('dialog[open]')||
           this.controller.playback.cue||this.finished)return;
        switch(event.key.toLowerCase()){
          case 'o':this.orders();break;
          case 'u':self.cancelLastStagedOrder();break;
          case 'home':this.centre(this.controller.world.units['victoria-queen']?.position??{x:5,y:16});break;
          case '+':case '=':self.hudText.zoomIn.emit('pointerdown');break;
          case '-':self.hudText.zoomOut.emit('pointerdown');break;
          default:return;
        }
        event.preventDefault();
      };
      // Phaser also listens on window. Let menus handle their own gestures
      // and native scrolling without forwarding touches to underlying powers.
      const shield=(event:Event)=>{
        if(event.target instanceof Element && event.target.closest('dialog,.order-launch'))
          event.stopPropagation();
      };
      const inputs=['touchstart','touchmove','touchend','touchcancel','mousedown','mouseup','wheel'];
      for(const input of inputs) document.addEventListener(input,shield);
      window.addEventListener('keydown',key);
      self.events?.once('shutdown',()=>{
        document.body.classList.remove('theatre');
        for(const input of inputs) document.removeEventListener(input,shield);
        window.removeEventListener('keydown',key);
        launch.remove();status.remove();
      });
    }

    private orders(){
      const self=this as any;
      const {runtime,playback}=this.controller;
      const w:WorldState=this.controller.world;
      if(playback.cue||this.finished)return;
      const queued=runtime.commands.peekTactical().length;
      const coord=(p:Point)=>'column '+(p.x+1)+', row '+(p.y+1);
      const name=(id:string)=>id==='victoria-queen'?'Victoria':id==='victoria-king'?'King':identity(id).name;
      const refresh=()=>{
        self.refreshHudText();this.refreshRoyalGuidance();this.redrawRoyalMoveMarkers();
      };
      const choose=(id:string)=>{
        const u=w.units[id]!;
        this.mode=null;this.menuOpen=false;
        this.selectUnit(id);this.centre(u.position);
        const moves:Point[]=self.currentSelectionOverlay.destinations.map((d:{cell:Point})=>d.cell);
        const planned=plannedCompany(w,runtime.commands.peekTactical());
        const attacks=this.attackableTargetIds().filter(t=>strikePreview(planned,id,t));
        const status=colours(w,id);
        const threats=danger(w,id);
        const friend=status.friend;
        showGuide({title:name(id)+' · '+u.kind,lines:[
          w.combat[id]!.health+' HP · '+coord(u.position)+' · '+supplyStatusForUnit(w,id),
          status.rank+' · '+status.mood+' · '+status.spirit+' morale'+(service(w,id).wound?' · Wounded':''),
          ...(friend?[name(friend)+' protects you · −2 damage taken']:[]),
          ...(threats.length?['In range of '+threats.map(t=>t.kind).join(', ')+' · visible enemies only']:[]),
          moves.length+' moves · '+attacks.length+' targets · '+queued+' queued',
        ],actions:[
          {label:'View on board',run:()=>{}},
          {label:'Change unit',run:()=>this.orders()},
          ...attacks.map(target=>{
            const enemy=w.units[target]!;
            const hit=strikePreview(planned,id,target)!;
            return {label:'Attack '+enemy.kind+' · '+coord(enemy.position)+' · −'+hit.damage+' HP · '+(hit.left?hit.left+' left':'Lethal'),
              run:()=>{runtime.commands.attack(w,id,target);refresh();}};
          }),
          ...moves.map(cell=>({label:'Move · '+coord(cell)+' · '+(waterLabel(w,cell)||terrainAt(w,cell)||'plain'),
            run:()=>{runtime.commands.move(w,id,cell);refresh();}})),
        ]});
      };
      const build=()=>{
        const ready=w.production.ready.victoria[0];
        const choices=[...STRATEGIC_COMMAND_BUTTONS,{label:'REPAIR',mode:'repair'} as const,
          ...(ready?[{label:'DEPLOY '+ready.unitKind,mode:'ready'} as const]:[])];
        showGuide({title:'Build & deploy',lines:['Choose a command, then select its square.'],actions:choices.map(({label,mode})=>({
          label,run:()=>{
            const sites=mode==='ready'?legalDeploymentCells(w,'victoria',ready!.id):
              mode==='repair'?Object.values(fortificationsFor(w)).filter(f=>f.faction==='victoria'&&f.durability<3).map(f=>f.cell):
              legalStrategicTargets(w,'victoria',mode).filter(c=>!mode.startsWith('build')||!w.occupancy[c.x+','+c.y]);
            showGuide({title:label,lines:[sites.length+' available squares · '+queued+' orders queued'],actions:[
              {label:'Back to construction',run:build},
              ...sites.map(cell=>({label:coord(cell)+' · '+(terrainAt(w,cell)??'plain'),run:()=>{
                this.menuOpen=false;this.mode=mode;
                this.centre(cell);this.targetAction(cell);
                if(this.mode){this.mode=null;showGuide({title:'Order unavailable',lines:[this.royalGuideInstruction.text]});}
                refresh();
              }})),
            ]});
          }
        }))});
      };
      const settings=()=>standard(k=>{
        if(k==='mute'&&fieldAudio.enabled===preferences.mute)fieldAudio.toggle();
        self.reducedMotion=preferences.still;
        if(k==='still'){
          this.duel.enabled=!preferences.still;
          try{if(localStorage.getItem('victoria.duels')==='false')this.duel.enabled=false;}catch{}
        }
        this.toolSignature='';self.hudLayoutKey='';
        this.redrawStrategicOverlay(true);
        this.updateTools();refresh();
      });
      const advise=()=>{
        if(!w.council?.war)return;
        const staged=runtime.commands.peekTactical();
        const danger=counterMarch(w);
        if(danger){
          const {node,needed,streak}=danger;
          return {label:'Marshal · Enemy control '+streak+'/3 · Locate '+node.kind+' beacon',run:()=>{
            this.objective=node.center;
            this.centre(node.center);
            showGuide({title:streak===2?'Break their hold this round':'Break enemy control',lines:[
              'Contest '+needed+' enemy beacon'+(needed===1?'':'s')+' by dusk to reset the count, provided the enemy gains no others.',
              'Nearest enemy beacon · '+coord(node.center)+'. End the round in its 3×3 zone with any unit except the king. Capture also needs supply.',
            ],actions:[{label:'View on board',run:()=>{}}]} );
          }};
        }
        const rescue=!queued && w.turn.royalCommandsRemaining.victoria && lifeline(w);
        if(rescue){
          const {cell,unit}=rescue;
          return {label:'Marshal · Restore supply to '+name(unit.id)+' at '+coord(cell),run:()=>{
            this.objective=cell;this.centre(cell);
            showGuide({title:'Reopen the supply line',lines:['Annex '+coord(cell)+' to reconnect '+name(unit.id)+' if the route holds.'],actions:[
              {label:'Queue annexation',run:()=>{runtime.commands.annexTile(w,'victoria',cell);refresh();}},
            ]});
          }};
        }
        const ready=w.production.ready.victoria[0];
        if(ready){
          const sites=legalDeploymentCells(w,'victoria',ready.id);
          if(sites.length)return {label:'Marshal · Deploy your '+ready.unitKind+' for free',run:()=>showGuide({
            title:'Deploy '+ready.unitKind,lines:['Choose a supplied site. This spends no orders.'],
            actions:sites.map(cell=>({label:coord(cell),run:()=>{this.mode='ready';this.centre(cell);this.targetAction(cell);refresh();}}))
          })};
        }
        if(!queued && visibleThreat(w)){
          for(const id of ['hold_the_crown','royal_decree'] as const){
            const card=powerCard(w,id,staged);
            if(!card.reason)return {label:'Marshal · Enemy within five squares. Review '+card.title,run:()=>
              showGuide({...card,actions:[{label:'Queue '+card.title,run:()=>this.queueVictoriaAbility(id)}]})};
          }
        }
        const d=w.council.dynasty;
        if(!queued && d && !d.heir && !d.settled && !d.rebels && w.turn.round>=4 && w.difficulty!=='story')
          return {label:'Chancellor · Name an heir to avoid the levy from round six',run:()=>this.summonCourt(true)};
        if(!ready && !w.production.queues.victoria.length){
          const kind=musterAdvice(w).find(k=>!recruitCard(w,k,staged).reason);
          if(kind)return {label:'Victoria · '+w.economy.crownPower.victoria+' Crown. Recruit a '+kind+' for '+recruitCost(w,'victoria',kind)+'?',run:()=>{
            this.selectUnit(null);this.previewRecruit(kind);
          }};
        }
        if(w.council.war.required && !queued)return {label:'Marshal · Inspect the siege gates',run:()=>this.summonWar()};
      };
      const advice=advise();
      showGuide({title:'Field orders · Round '+w.turn.round,leadAction:!!advice,lines:[
        w.economy.crownPower.victoria+' Crown · '+queued+' of '+w.turn.royalCommandsRemaining.victoria+' orders queued',
        ...(campaign&&saveFailed?[checkpoints.notice]:[]),
        ...(advice?[]:[counsel(w,queued)]),
        ...[campaignTip(w,queued)].filter(Boolean),
      ],actions:[
        ...(advice?[advice]:[]),
        {label:'Settings',run:settings},
        ...(campaign?[{label:'Campaign saves',run:()=>{
          const run={...campaign!,world:w,company:this.company,legacy:this.legacy};
          showGuide({title:'Campaign saves',lines:[...(saveFailed?[checkpoints.notice]:[]),
            'Backups include your current campaign and chapter retry point. Queued tactical orders are temporary.',
            ...(queued?['Leaving will discard '+queued+' queued orders.']:[])],
            actions:[{label:'Export backup',run:()=>exportBackup(run)},
              ...(!queued && !saveFailed?recoveryActions():[]),
              {label:'Save & exit',run:()=>returnToTitle(run)}]});
        }}]:[]),
        {label:'How to play',run:()=>this.guideButton.emit('pointerdown')},
        {label:'Review orders',run:()=>self.hudText.pendingOrders.emit('pointerdown')},
        {label:'Undo last',run:()=>self.cancelLastStagedOrder()},
        {label:'Commit round',run:()=>this.commitOrders()},
        ...(w.council?[{label:'Royal Court',run:()=>this.summonCourt()},{label:'War',run:()=>this.missionButton.emit('pointerdown')},...(w.council.war?[{label:'Siege camp',run:()=>this.summonWar()}]:[])]:[]),
        {label:'Army',run:()=>this.openCompany()},
        {label:'Build & deploy',run:build},
        {label:'Treasury',run:()=>showGuide(treasury(w,playback.ledger,runtime.commands.peekTactical()))},
        {label:'Find Victoria',run:()=>this.centre(w.units['victoria-queen']?.position??{x:5,y:16})},
        ...Object.values(w.units).filter(u=>u.faction==='victoria').map(u=>({
          label:name(u.id)+' · '+u.kind+' · '+w.combat[u.id]!.health+' HP · '+coord(u.position),
          run:()=>choose(u.id),
        })),
        ...DEPLOY_KINDS.map(kind=>({label:'Recruit '+kind,run:()=>this.previewRecruit(kind)})),
        ...ABILITIES.map(id=>{
          const card=powerCard(w,id,runtime.commands.peekTactical());
          return {label:card.title,run:()=>showGuide({...card,actions:[{label:'Queue '+card.title,run:()=>this.queueVictoriaAbility(id)}]})};
        }),
      ]});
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
          if (self.controller.playback.cue) return;
          const id = ABILITIES[index]!;
          const card = powerCard(self.controller.world,id,self.controller.runtime.commands.peekTactical());
          showGuide({...card,actions:[{label:'Queue '+card.title, run:()=>this.queueVictoriaAbility(id)}]});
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
          this.previewRecruit(DEPLOY_KINDS[index]!);
        });
      });

      const openCouncil=()=>{
        const {world,runtime,playback}=this.controller;
        if (playback.cue || this.finished || document.querySelector('dialog[open]')) return;
        warCouncil(world,runtime.commands,playback.report,()=>{
          this.lastProductionFeedback=null;
          self.refreshHudText();
          this.refreshRoyalGuidance();
          this.redrawRoyalMoveMarkers();
        },id=>{
          this.mode=null;
          this.menuOpen=false;
          this.selectUnit(id);
          this.centre(world.units[id]!.position);
        },()=>this.commitOrders());
      };
      for (const item of [self.hudText?.royalCommands,self.hudText?.pendingOrders]) {
        item?.setColor?.('#ffda88');
        item?.setInteractive?.({useHandCursor:true})?.on?.('pointerdown',openCouncil);
      }

      self.hudText?.crown?.setColor?.('#ffd474');
      self.hudText?.crown?.setInteractive?.({useHandCursor:true})?.on?.('pointerdown',()=>{
        const {world,playback,runtime} = this.controller;
        if (!playback.cue) showGuide(treasury(world, playback.ledger, runtime.commands.peekTactical()));
      });
      // Touch targets share the responsive footer geometry with their icons.
      self.recruitTouchZones = DEPLOY_KINDS.map((kind) =>
        self.add?.zone?.(0, 0, 1, 1)?.setDepth?.(200030)
          ?.setInteractive?.({ useHandCursor: true })?.on?.('pointerdown',
            () => this.previewRecruit(kind)));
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

    private previewRecruit(kind: RecruitableUnitKind): void {
      const {world, runtime, playback} = this.controller;
      if (playback.cue) return;
      const unit = world.units[this.selectedUnitId];
      const pawn = unit?.kind === 'pawn' && inPromotionZone(world,unit.id) ? unit.id : undefined;
      const card = recruitCard(world,kind,runtime.commands.peekTactical(),pawn);
      showGuide({...card,actions:[{label:card.title,run:()=>this.recruitOrPromote(kind)}]});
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

      checkpoint(self.controller.runtime.world,this.company,this.legacy);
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
        const unlocked = !powerCard(world,ability,self.controller.runtime.commands.peekTactical()).reason;
        const available = Boolean(
          hero && hero.status === 'alive' && unlocked &&
          hero.abilities[ability]?.cooldownTicksRemaining === 0 &&
          world.turn.phase === 'victoria_command',
        );
        artwork?.setAlpha?.(available ? 1 : 0.58);
      });

      const deployArt = [
        self.hudArtwork?.pawn,
        self.hudArtwork?.knight,
        self.hudArtwork?.bishop,
        self.hudArtwork?.rook,
      ];
      deployArt.forEach((artwork: any, index: number) => {
        const kind = DEPLOY_KINDS[index]!;
        const pawn = world.units[self.selectedUnitId];
        const available = !recruitCard(world,kind,self.controller.runtime.commands.peekTactical(),
          pawn?.kind === 'pawn' && inPromotionZone(world,pawn.id) ? pawn.id : undefined).reason &&
          world.turn.phase === 'victoria_command';
        artwork?.setAlpha?.(available ? 1 : 0.62);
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
        .filter((unit: any) => unit.faction === 'obsidian' && isTileObserved(self.controller.displayWorld,'victoria',unit.position) &&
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
      // The simulation has already advanced during playback. Its next round
      // and the displayed order budget belong to different snapshots.
      const {world, playback} = this.controller;
      const won = campaign ? wonChapter(campaign.chapter,world) : world.match.victor==='victoria';
      let announcement=playback.cue ? (playback.replaying ? 'Replaying orders.' : 'Resolving orders.')
        : won ? 'Victory.' : world.match.status!=='active' ? 'Battle ended.'
        : 'Round '+world.turn.round+'. '+remaining+' orders left. '+guidance.instruction;
      this.royalGuideHeadline?.setText?.(guidance.headline);
      const unit=self.controller.displayWorld.units[self.selectedUnitId];
      const ground=unit && (groundReport(self.controller.displayWorld,unit.position) || terrainAt(self.controller.displayWorld,unit.position));
      this.royalGuideInstruction?.setText?.((ground ? ground.toUpperCase()+' · ' : '')+guidance.instruction);
      if(unit?.faction==='victoria' && !playback.cue && !practising){
        const state=colours(world,unit.id), foes=danger(world,unit.id);
        const detail=state.rank+' · '+state.spirit+' morale'+(foes.length?' · '+foes.length+' in range':'')+
          (state.friend?' · Bond −2':'');
        this.royalGuideDetail?.setText?.(detail);
        announcement+=' '+detail;
        if(foes.length && !this.mode && !won && world.match.status==='active')
          this.royalGuideInstruction?.setText?.(foes.length+' IN RANGE · '+state.spirit+' MORALE · '+guidance.instruction);
      }else this.royalGuideDetail?.setText?.(guidance.detail);
      self.announce?.(announcement);
      applyBattlefieldHudLayout(this);
    }

    private supplyPath:Point[]=[];
    private breach:{cell:Point;at:number}|null=null;
    private clearRoyalMoveMarkers(): void {
      this.supplyPath=[];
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
      layer?: any,
    ): any {
      if (!polygon || polygon.length < 3) return null;
      const self = this as any;
      const graphics = layer ?? self.add.graphics?.();
      if (!graphics) return null;
      if(preferences.contrast && depth>=870 && depth<900){
        if(fill===0xc62432){ fill=0x006baf;stroke=0x9afaff; }
        if(fill===0x8d1010){ fill=0xc13c00;stroke=0xffdf47; }
        alpha=Math.max(.66,alpha);
        strokeWidth+=2;
      }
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
          : legalStrategicTargets(world, 'victoria', this.mode).filter(cell =>
            !this.mode?.startsWith('build') || !world.occupancy[cell.x+','+cell.y]);
        const projection = createResponsiveBattlefieldLayout(self.scale.width, self.scale.height).projection;
        for (const cell of cells) {
          const marker = this.drawTilePolygon(awaitlessTilePolygon(cell, projection, topologyForWorld(world).id),
            0x2cbf8c, .36, 0xffdf79);
          if (marker) this.royalMoveMarkers.push(marker);
        }
        const hints = {annex_tile:'Claim green frontier · 1 order', deploy_banner:'Flip chess colour after 2 rounds',
          build_bastion:'Build on green land · blocks paths · sight 3',build_redoubt:'Build on green land · blocks paths · sight 4',
          build_barracks:'Deploy beside supplied barracks',build_depot:'Depot supplies connected land',build_battery:'Adjacent troops siege for 2 at range 6',
          ready:'Deploy on green · home or barracks',repair:'Repair a damaged fort · 1 order'};
        this.royalGuideInstruction?.setText(cells.length ? hints[this.mode] : 'No legal tiles · tap Cancel');
        return;
      }

      if (self.selectedUnitId && overlay?.selectedAnchor && this.controller.world.units[self.selectedUnitId]) {
        const game = this.controller.world;
        const route = supplyRoute(game,self.selectedUnitId);
        const projection = createResponsiveBattlefieldLayout(self.scale.width,self.scale.height).projection;
        const record=this.company[self.selectedUnitId];
        const friend=record?.friend && game.units[record.friend];
        if (friend && (record.bond??0)>=3) {
          const ring=this.drawTilePolygon(awaitlessTilePolygon(friend.position,projection,topologyForWorld(game).id),
            0x4fedd2,.28,0x83ffed,3,877);
          if (ring) this.royalMoveMarkers.push(ring);
        }
        const trail = self.add?.graphics?.();
        if (trail) {
          trail.setDepth?.(876);
          const centre=(p:Point)=>tileCenter(p,projection,topologyForWorld(game).id);
          const anchor=centre(game.units[self.selectedUnitId]!.position);
          if(friend && colours(game,self.selectedUnitId).friend){
            const ally=centre(friend.position);
            trail.lineStyle?.(2,0x83ffed,.9);
            trail.lineBetween?.(anchor.x,anchor.y,ally.x,ally.y);
          }
          trail.lineStyle?.(3,0xff6349,.95);
          for(const enemy of danger(game,self.selectedUnitId)){
            const p=centre(enemy.position);
            const dx=anchor.x-p.x,dy=anchor.y-p.y;
            const count=Math.ceil(Math.hypot(dx,dy)/9);
            for(let i=1;i<count-1;i++){
              trail.lineBetween?.(p.x+dx*i/count,p.y+dy*i/count,p.x+dx*(i+.55)/count,p.y+dy*(i+.55)/count);
            }
          }
          trail.lineStyle?.(3,0xffda83,.86);
          const points = route.map(cell=>tileCenter(cell,projection,topologyForWorld(game).id));
          this.supplyPath=points;
          points.forEach((p,i)=>{
            const prev = points[i-1];
            if (prev) trail.lineBetween?.(prev.x,prev.y,p.x,p.y);
            trail.fillStyle?.(0xfff2bf,1);
            trail.fillCircle?.(p.x,p.y,3);
          });
          this.royalMoveMarkers.push(trail);
        }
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

        const targets=this.attackableTargetIds();
        const plan=targets.length?plannedCompany(game,self.controller.runtime.commands.peekTactical()):null;
        for (const targetId of targets) {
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
          const strike=plan && strikePreview(plan,self.selectedUnitId,targetId);
          if(!strike)continue;
          if(targetPolygon && self.add?.text){
            const point=tileCenter(target.position,layout.projection,topologyForWorld(game).id);
            const span=Math.abs(targetPolygon[2]!.x-targetPolygon[1]!.x);
            const label=strike.left?'−'+strike.damage+(span>70?' → '+strike.left:''):'Lethal';
            const side=point.x>layout.board.x+layout.board.width*.5?-1:1;
            const badge=self.add.text(point.x+side*span*.44,point.y-span*.42,label,{fontFamily:'Georgia',fontSize:span<48?'12px':'14px',
              fontStyle:'bold',color:strike.left?'#fff1c3':'#ffdb74',backgroundColor:'#65182a',padding:{x:4,y:2}});
            badge?.setOrigin?.(side===1?0:1,.5);badge?.setDepth?.(29010);
            if(badge)this.royalMoveMarkers.push(badge);
          }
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
          : order.kind === 'build_fortification' ? self.add.image(anchor.x,anchor.y,'forts',fortFrame(order.fortificationKind ?? 'bastion','victoria'))
          : self.add.image(anchor.x,anchor.y,'features',8);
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
      const scars=self.controller.playback.cue?this.priorScars:this.legacy.scars;
      const key=[width,height,!!self.controller.playback.cue,...self.unitSprites.keys()].join('/');
      if(!force && world===this.overlaySnapshot && key===this.overlayKey) return;
      this.overlaySnapshot=world;
      this.overlayKey=key;
      const signature = JSON.stringify({
        width, height, scars, camps:world.brotherhood?.down,
        territory: (world.territory as any).tiles,
        banners: (world.territory as any).banners,
        fortifications: (world.territory as any).fortifications,
        observedForts: Object.values(fortificationsFor(world)).filter(f=>f.faction==='obsidian' && isTileObserved(world,'victoria',f.cell)).map(f=>f.id),
        military: world.military,
        visible: Array.from(self.unitSprites.keys()),
        units: world.units,
      });
      if (!force && signature === this.royalStrategicSignature) return;
      this.royalStrategicSignature = signature;
      this.clearStrategicOverlay();

      const layout = createResponsiveBattlefieldLayout(width, height);
      const overlay = createTriptychStrategicOverlay(world, layout.projection);

      const frontier = self.add?.graphics?.();
      if (frontier) {
        frontier.setDepth?.(41);
        this.royalStrategicMarkers.push(frontier);
      }
      if (scars.length) {
        const art=self.add.graphics();
        art.setDepth(43);
        this.royalStrategicMarkers.push(art);
        for (const scar of scars) {
          if(world.field && scar.kind==='ruin') continue;
          const point=tileCenter(scar.cell,layout.projection,topologyForWorld(world).id);
          scarArt(art,scar,point,layout.boardRender.height/world.height);
        }
      }
      let territoryLayer: any;
      const owned = new Set(overlay.territory.filter(t=>t.faction==='victoria').map(t=>t.cell.x+','+t.cell.y));
      for (const territory of overlay.territory) {
        const memory = world.intelligence.byFaction.victoria[`${territory.cell.x},${territory.cell.y}`];
        if (territory.faction !== 'victoria' && memory?.lastKnownControl !== 'obsidian') continue;
        if (frontier && territory.faction==='victoria') {
          const {x,y} = territory.cell;
          const edges = [[x,y-1],[x+1,y],[x,y+1],[x-1,y]] as const;
          edges.forEach(([nx,ny],i)=>{
            if (owned.has(nx+','+ny) || !topologyForWorld(world).isPlayableCell(nx,ny)) return;
            const a=territory.polygon[i]!, b=territory.polygon[(i+1)%4]!;
            frontier.lineStyle?.(5,0xff3b36,.55);
            frontier.lineBetween?.(a.x,a.y,b.x,b.y);
            frontier.lineStyle?.(1.6,0xffde9d,1);
            frontier.lineBetween?.(a.x,a.y,b.x,b.y);
          });
        }
        const colour = territory.faction === 'victoria' ? 0xbe2033 : 0x792fc6;
        const marker = this.drawTilePolygon(territory.polygon, colour, 0.25, territory.faction === 'victoria' ? 0xffac67 : 0xc998ff, 2, 40, territoryLayer);
        if (marker && !territoryLayer) {
          territoryLayer = marker;
          this.royalStrategicMarkers.push(marker);
        }
      }

      for(const {camp} of Object.values(world.brotherhood?.down??{})) {
        if(!camp) continue;
        const poly=awaitlessTilePolygon(camp.cell,layout.projection,topologyForWorld(world).id);
        const point=tileCenter(camp.cell,layout.projection,topologyForWorld(world).id);
        const span=Math.hypot(poly[2]!.x-poly[1]!.x,poly[2]!.y-poly[1]!.y);
        const art=self.add.image(point.x,point.y,'prison-camp');
        art.setDisplaySize(span*1.14,span*1.03).setOrigin(.5,.66).setDepth(1601);
        this.royalStrategicMarkers.push(art);
      }
      for (const fortification of overlay.fortifications) {
        if (fortification.faction !== 'victoria' && !isTileObserved(world,'victoria',fortification.cell)) continue;
        const colour = fortification.faction === 'victoria' ? 0xe1b956 : 0x8b5ac9;
        const marker = this.drawTilePolygon(
          fortification.polygon, colour, 0.26, colour, 4, 1600,
        );
        if (marker) this.royalStrategicMarkers.push(marker);
        const xs = fortification.polygon.map(p => p.x);
        const ys = fortification.polygon.map(p => p.y);
        const height = Math.max(...ys)-Math.min(...ys);
        const size = Math.min((Math.max(...xs)-Math.min(...xs))*.98, height*1.32);
        const frame = fortFrame(fortification.kind,fortification.faction,fortification.durability);
        const art = self.add.image(fortification.anchor.x,fortification.anchor.y,'forts',frame);
        art.setDisplaySize(size,size).setOrigin(.5,1-height*.43/size).setDepth(1601);
        this.royalStrategicMarkers.push(art);
        const label = self.add.text?.(
          fortification.anchor.x,
          fortification.anchor.y + height*.29,
          String(fortification.durability),
          { fontFamily: 'Georgia, serif', fontSize: '13px', fontStyle: 'bold', color: fortification.durability===1 ? '#ff9162' : '#fff0b5', stroke: '#1b0c08', strokeThickness: 3 },
        );
        label?.setOrigin?.(0.5)?.setDepth?.(1602);
        if (label) this.royalStrategicMarkers.push(label);
      }

      const rankPips: Readonly<Record<string, number>> = {
        recruit: 0, proven: 1, veteran: 2, elite: 3, guard: 4,
      };
      for (const rank of overlay.ranks) {
        const pips = rankPips[rank.rank] ?? 0;
        if (pips <= 0 || !self.unitSprites.has(rank.unitId)) continue;
        if (world.units[rank.unitId]?.faction==='obsidian' && !isTileObserved(world,'victoria',world.units[rank.unitId]!.position)) continue;
        const award = world.units[rank.unitId]?.faction==='victoria'
          ? self.add.image(rank.anchor.x-13,rank.anchor.y-35,'campaign-art',2+pips)
          : self.add.image(rank.anchor.x-13,rank.anchor.y-35,'features',9);
        award.setDisplaySize(21,21).setDepth(21000);
        this.royalStrategicMarkers.push(award);
        const label = self.add.text?.(
          rank.anchor.x+4,
          rank.anchor.y - 35,
          String(rank.kills),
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
    private terrainButton: any;
    private missionButton: any;
    private objective: Point | null = null;
    private objectivePin: any;
    private finished = false;

    private enterChapter(next:Campaign) {
      this.objective=null;
      setCampaign(next);
      this.company=next.company;
      this.legacy=next.legacy;
      this.priorScars=next.legacy.scars;
      this.climateRound=next.world.turn.round;
      this.recalled.clear();
      this.controller.runtime.world=next.world;
      this.controller.runtime.commands.drainTactical();
      this.controller.playback.beginRound(next.world);
      this.finished=false;
      this.toolSignature='';
      this.mode=null;
      this.menuOpen=false;
      this.selectUnit(null);
      this.centre({x:5,y:16});
      const mission = chapters[next.chapter]!;
      this.royalGuideInstruction.setText(mission.title);
      this.breach=null;
      this.narrative = new BattleStory(next.chapter);
      setClimate(next.chapter);
      music.cue(next.chapter===2?'shadow-king':'west-road');
      showOpening(next.chapter);
    }

    private courtButton:any;
    private showWarrant() {
      const runtime=this.controller.runtime;
      if(!campaign || this.controller.playback.cue) return;
      warrants(runtime.world,!!runtime.commands.peekTactical().length,()=>{
        if(runtime.commands.peekTactical().length) return;
        const next=buyWard(runtime.world);
        if(!next) return;
        runtime.world=next;
        checkpoint(next,this.company,this.legacy);
        (this as any).refreshHudText();
        this.showWarrant();
      },p=>{this.objective=null;this.centre(p);});
    }
    private summonWar() {
      const runtime=this.controller.runtime;
      if(!runtime.world.council?.war||this.controller.playback.cue) return;
      warRoom(()=>runtime.world,!!runtime.commands.peekTactical().length,(order,gate)=>{
        if(runtime.commands.peekTactical().length) return false;
        const fort=gate && fortificationsFor(runtime.world)[gate];
        const next=siegeOrder(runtime.world,order,gate);
        if(!next) return false;
        if(fort && !fortificationsFor(next)[fort.id]){
          this.breach={cell:fort.cell,at:-1};
        }
        const victory=!!campaign&&wonChapter(campaign.chapter,next);
        runtime.world=refreshAllIntelligence(victory?resolveQuest(next,true):next);
        checkpoint(runtime.world,this.company,this.legacy);
        (this as any).refreshHudText();
        this.redrawStrategicOverlay(true);
        this.refreshRoyalGuidance();
        this.updateTools();
        return true;
      },p=>{this.objective=p;this.centre(p);});
    }
    private summonCourt(succession=false) {
      const runtime=this.controller.runtime;
      if(!campaign || !runtime.world.council || this.controller.playback.cue) return;
      openCourt(()=>runtime.world,action=>{
        if(runtime.commands.peekTactical().length) return 'Resolve queued orders first.';
        const next=seal(runtime.world,action);
        if(!next) return 'This ruling is unavailable.';
        runtime.world=refreshAllIntelligence(next);
        checkpoint(runtime.world,this.company,this.legacy);
        const scene=this as any;
        scene.refreshHudText();
        this.refreshRoyalGuidance();
        this.redrawRoyalMoveMarkers();
        this.redrawStrategicOverlay(true);
        this.updateTools();
        return saveFailed?'Ruling applied. Browser storage unavailable.':'';
      },runtime.commands.peekTactical().length>0,succession);
    }

    private openCompany(focus?:string) {
      const current=this.controller.world as WorldState;
      const commands=this.controller.runtime.commands;
      const preview=plannedCompany(current,commands.peekTactical());
      showRoll(current,this.company,campaign?chapters[campaign.chapter]!.title:'Skirmish',this.controller.playback.report,id=>{
        this.selectUnit(current.units[id]?id:null);
        const pos=current.units[id]?.position??current.brotherhood?.down[id]?.camp?.cell??current.brotherhood?.down[id]?.unit.position;
        if(pos) this.centre(pos);
      },action=>{
        const pending:readonly TacticalOrder[]=commands.peekTactical();
        if(pending.some(o=>('patient' in o && 'patient' in action && o.patient===action.patient) ||
          (o.kind==='specialise' && action.kind==='specialise' && action.unitId===o.unitId))) return false;
        if(!care(preview,action) || !commands.care(current,action)) return false;
        (this as any).refreshHudText();
        this.redrawRoyalMoveMarkers();
        this.royalGuideInstruction.setText('Queued · '+action.kind+' · Commit orders to confirm');
        return true;
      },focus,preview);
    }

    private checkResult() {
      if (this.finished || this.controller.playback.cue || typeof document==='undefined' || document.querySelector('dialog[open]')) return;
      const world = this.controller.world as WorldState;
      const run = campaign;
      const won = run ? wonChapter(run.chapter,world) : world.match.victor==='victoria';
      if (!won && world.match.status==='active') return;
      this.finished=true;
      const last = run && run.chapter===2;
      const survivors = Object.values(world.units).filter(u=>u.faction==='victoria' && u.kind!=='queen' && u.kind!=='king');
      const actions = [{label:'Return to title',run:()=>run?returnToTitle(run):location.reload()}];
      if(run)actions.push({label:'Export backup',run:()=>exportBackup(run)});
      if(run&&won&&last) {
        actions.unshift({label:run.crown?'View coronation':'Decide the crown',run:()=>coronation({...run,world})});
      }
      if (run && won && !last) actions.unshift({label:'Choose your route',run:()=>atlas({...run,world,company:this.company,legacy:this.legacy},next=>this.enterChapter(next),()=>{this.finished=false;})});
      if (run && !won) actions.unshift({label:'Retry chapter',run:()=>this.enterChapter({...run,world:run.start,company:run.openingCompany,legacy:run.openingLegacy})});

      showGuide({story:true,required:true,leadAction:true,title:won ? last ? run?.crown?.ruler??'The throne is yours' : 'Victory' : world.match.status==='draw'?'Draw':'Defeat',
        lines:[run ? chapters[run.chapter]!.title : 'Skirmish',...(world.council?.war?.streak===3?[pressureReport(world)]:[]),...questText(world),...(run&&won&&last?[run.crown?.story??'Decide the crown to seal the succession.',ending(run),...roadEpilogue(world)]:[]),survivors.length+' troops survived · Victoria '+world.heroes.victoria.xp+' XP',
          ...Object.values(world.brotherhood?.down??{}).map(d=>identity(d.unit.id).name+(won?' · evacuated wounded':' · left on the field')),
          ...Object.values(this.company).filter(r=>r.lost).map(r=>'✦ '+identity(r.id).name+' · '+r.rank+' · fell at '+r.lost),
          ...Object.values(this.company).filter(r=>r.deserted).map(r=>identity(r.id).name+' · deserted at '+r.deserted),
          ...survivors.map(u=>identity(u.id).name+' · '+u.kind+' · '+world.military[u.id]?.rank+' · '+world.military[u.id]?.kills+' kills'),
          ...(saveFailed ? [checkpoints.notice] : [])],actions});
      if (run && (last || !won)) fieldAudio.scene(this.narrative.outcome(won),!won);
    }
    private guideButton: any;
    private rosterButton: any;
    private replayButton: any;
    private speedButton: any;
    private payout: any;
    private warning: any;
    private weatherButton:any;
    private fronts=new FireFront();
    private smoke:any;
    private currentFoam:any;
    private healthBars: any;
    private xpMeter: any;
    private aura: any;
    private particles: any;
    private sounds = new CueSounds();
    private drawHealth(layout:ReturnType<typeof createResponsiveBattlefieldLayout>): void {
      const self = this as any;
      if (!self.add?.graphics) return;
      const bars = this.healthBars ??= self.add.graphics().setDepth(28000);
      bars.clear();
      const world = self.controller.displayWorld as WorldState;
      if(world.field || this.smoke) this.fronts.draw(this.smoke??=self.add.graphics().setDepth(879),
        world,layout.projection,self.reducedMotion?0:self.time?.now??0);
      if(world.rivers) {
        const foam=this.currentFoam??=self.add.graphics().setDepth(878);
        foam.clear();
        const flood=highWater(world);
        const clock=self.reducedMotion?0:(self.time?.now??0)/(flood?850:1800);
        for(const [key,w] of Object.entries(world.rivers)) {
          const [x,y]=key.split(',').map(Number);
          const cell={x:x!,y:y!};
          const p=tileCenter(cell,layout.projection,'triptych-v2');
          if(p.x< -100 || p.x>self.scale.width+100 || p.y< -100 || p.y>layout.hud.y+100) continue;
          const poly=awaitlessTilePolygon(cell,layout.projection,'triptych-v2');
          const width=Math.abs(poly[2]!.x-poly[1]!.x), h=poly[1]!.y-poly[0]!.y;
          for(let j=0;j<(preferences.light || self.reducedMotion ? 0 : self.scale.width<=1024 ? 3 : 6);j++) {
            const t=(clock+cell.y*.137+j*.382)%1;
            if(w.kind!=='river' && Math.abs(t-.5)<.32 && !submerged(world,cell)) continue;
            foam.fillStyle(0xe2ffff,Math.sin(t*Math.PI)*.73);
            foam.fillEllipse(p.x+(t-.5)*width*.89,p.y+Math.cos(j*4.1+cell.y+t)*h*.24,width*.085,1.4);
          }
          const playback=this.controller.playback;
          const action=playback.cue;
          const mark=action?.highlight?.[0];
          if(!self.reducedMotion && action && mark?.x===cell.x && mark.y===cell.y &&
            (action.action==='demolish' || action.action==='rebuild')) {
            const t=(playback.elapsed-action.impact)/(action.duration-action.impact);
            if(t>=0) {
              const blast=action.action==='demolish';
              foam.lineStyle(2,blast?0xafffff:0xffce68,1-t).strokeEllipse(p.x,p.y,width*t*1.6,h*t);
              for(let i=0;i<15;i++) {
                const a=i*2.4, d=blast?t:1-t;
                foam.fillStyle(blast && i%2?0x72eaff:0xffd177,1-t*t);
                foam.fillEllipse(p.x+Math.cos(a)*width*d*.66,p.y+Math.sin(a)*h*d*.55-h*2*t*(1-t),4,3);
              }
            }
          }
          if(w.kind==='river') continue;
          const clash=isTileObserved(world,'victoria',cell) && contested(world,cell,'victoria');
          const color=clash?0xff473c:w.kind==='bridge'?0xffc34d:w.kind==='ford'?0xfff3d1:0x48fffc;
          if(clash) foam.lineStyle(3,color,1).strokeEllipse(p.x,p.y,width*.87,h*.75);
          if(w.kind==='bridge' && !w.hp || w.kind==='shallows' && flood) {
            foam.lineStyle(3,0xff6244,1);
            for(const sign of [-1,1]) foam.lineBetween(p.x-width*.1,p.y-sign*h*.12,p.x+width*.1,p.y+sign*h*.12);
          } else {
            const n=w.kind==='bridge'?w.hp:1;
            for(let i=0;i<n;i++) {
              const dx=(i-(n-1)/2)*width*.16;
              foam.fillStyle(0x19101a,1).fillEllipse(p.x+dx,p.y+h*.35,10,10);
              foam.fillStyle(color,1).fillEllipse(p.x+dx,p.y+h*.35,6,6);
            }
          }
        }
      } else this.currentFoam?.clear();
      const hero = world.heroes.victoria;
      const ability = hero.activeAbility;
      const queen = hero.heroUnitId && self.unitSprites.get(hero.heroUnitId);
      const {cue,elapsed} = this.controller.playback;
      if (self.scale && bars.fillRect) {
        const width = self.scale.width<610?0:hudSideWidth(self.scale.width)-82;
        const thresholds = [0,40,100,180,280];
        const base = thresholds[hero.level-1]!;
        const progress = hero.level === 5 ? 1 : (hero.xp-base)/(thresholds[hero.level]!-base);
        const meter = this.xpMeter ??= self.add.graphics().setDepth(200015);
        meter.clear();
        meter.fillStyle(0x554054,1).fillRect(63,layout.board.y/2+22,width,3);
        meter.fillStyle(0xfac365,1).fillRect(63,layout.board.y/2+22,width*progress,3);
      }
      const shadows=this.shadows??=self.add.graphics().setDepth(874);
      shadows.clear();
      for (const [id,image] of self.unitSprites) {
        if (!world.units[id] || !image.displayHeight || !shadows.fillEllipse) continue;
        // The base scene temporarily uses the legacy 16-row footprint.
        // Use the current tile here, before Triptych applies its final scale.
        const corners=awaitlessTilePolygon(world.units[id]!.position,layout.projection,topologyForWorld(world).id);
        const size=Math.abs(corners[2]!.x-corners[1]!.x)*.88;
        image.actionSize=size;
        shadows.fillStyle(0x160e1a,.52*(image.alpha??1)).fillEllipse(image.x,image.y+(image.poseLift??0)-1,size*.63,size*.17);
      }
      const fx = this.aura ??= self.add.graphics().setDepth(1800);
      fx.clear();
      const projection = layout.projection;
      this.particles?.clear();
      const clock=self.time?.now??0;
      const animated=!preferences.light && !self.reducedMotion;
      if(!cue && animated && self.selectedUnitId)runningLights(fx,this.supplyPath,clock,0xffcc45);
      if(this.breach && !cue && typeof document!=='undefined' && !document.querySelector('dialog[open]')){
        if(this.breach.at<0){
          this.breach.at=clock;
          this.centre(this.breach.cell);
          this.royalGuideInstruction.setText('Fort breached · The wall has fallen');
        }
        const age=(clock-this.breach.at)/940;
        if(age>=1||!animated)this.breach=null;
        else collapse(this.particles??=self.add.graphics().setDepth(27000),tileCenter(this.breach.cell,projection,'triptych-v2'),age);
      }
      if(cue?.target && cue.faction==='obsidian' && elapsed<cue.impact){
        const victim=self.unitSprites.get(cue.target);
        if(victim){
          const pulse=animated?1-elapsed/cue.impact:0;
          const span=(victim.actionSize??40)*(1+0.6*pulse);
          bars.lineStyle(3,0xff6349,.95).strokeEllipse(victim.x,victim.y,span,span*.5);
          const guard=colours(world,cue.target).friend;
          const ally=guard && self.unitSprites.get(guard);
          if(ally){
            bars.lineStyle(3,0x73ffe0,.85).lineBetween(ally.x,ally.y,victim.x,victim.y);
            if(animated)runningLights(bars,[ally,victim],elapsed,0x53ffd9);
          }
        }
      }
      if (cue && !preferences.light && !self.reducedMotion) drawEffects(this.particles ??= self.add.graphics().setDepth(27000),cue,elapsed,projection);
      if (cue?.highlight && elapsed >= cue.impact) {
        const t = (elapsed-cue.impact)/(cue.duration-cue.impact);
        for (const cell of cue.highlight) {
          const polygon = awaitlessTilePolygon(cell,projection,topologyForWorld(world).id);
          fx.fillStyle(0xffc15c,.5*(1-t));
          fx.lineStyle(3,0xffdc78,1-t);
          polygonPath(fx,polygon);
          fx.fillPath();
          fx.strokePath();
        }
      }
      if (ability && queen && cue?.actor===hero.heroUnitId && elapsed>=cue.impact &&
          !cue.before.heroes.victoria.activeAbility) {
        const t = (elapsed-cue.impact)/(cue.duration-cue.impact);
        fx.lineStyle(3,0xffdc76,1-t).strokeCircle(queen.x,queen.y,14+110*t);
      }
      for(const d of Object.values(world.brotherhood?.down??{})) {
        const p=tileCenter(d.camp?.cell??d.unit.position,projection,topologyForWorld(world).id);
        const x=p.x,y=p.y-6;
        const pulse=self.reducedMotion?0:Math.sin((self.time?.now??0)/145);
        if(d.camp) {
          const gold=d.camp.breach?0x87ffbf:0xffcf76;
          const poly=awaitlessTilePolygon(d.camp.cell,projection,topologyForWorld(world).id);
          const span=Math.hypot(poly[2]!.x-poly[1]!.x,poly[2]!.y-poly[1]!.y);
          bars.lineStyle(2,gold,.85).strokeEllipse(x,p.y+span*.25,span+3*pulse,span*.33);
          const top=p.y-span*.72;
          bars.fillStyle(0x38173f,1).fillCircle(x,top,10);
          bars.lineStyle(1,gold,1).strokeCircle(x,top,10);
          for(const dx of [-5,0,5]) if(!d.camp.breach || dx!==0) bars.fillStyle(gold,1).fillRect(x+dx-1,top-6,2,12);
          continue;
        }
        bars.fillStyle(0xff911d,.25).fillCircle(x,y,16+2*pulse);
        bars.fillStyle(0x470f1a,1).fillCircle(x,y,11);
        bars.lineStyle(2,d.until<=world.turn.round?0xff5031:0xffdc81,1).strokeCircle(x,y,11);
        bars.fillStyle(0xfff3c1,1).fillRect(x-2,y-7,4,14).fillRect(x-7,y-2,14,4);
      }
      for (const [id,sprite] of self.unitSprites) {
        const unit = world.units[id];
        const hp = world.combat[id]?.health;
        if (!unit || !hp || sprite.visible===false ||
            (unit.faction!=='victoria' && !isTileObserved(world,'victoria',unit.position))) continue;
        if (shadows.lineStyle && sprite.actionSize && !practising && sprite.y>layout.board.y && sprite.y<layout.hud.y) {
          const own=unit.faction==='victoria';
          const active=id===self.selectedUnitId && !cue;
          const span=Math.min(57,sprite.actionSize)*.79;
          const x=sprite.x,y=sprite.y+(sprite.poseLift??0)-1;
          const ink=active?0xffed82:own?0x86fff1:0xff9979;
          const glow=active && animated ? 1+.09*Math.sin(clock/215) : 1;
          shadows.fillStyle(0x100b18,.6).fillEllipse(x,y,span,span*.29);
          shadows.lineStyle(3,0x190d1b,.95).strokeEllipse(x,y,span*glow,span*.32*glow);
          shadows.lineStyle(active?2.6:1.6,ink,.98).strokeEllipse(x,y,span*glow,span*.32*glow);
          if(!own) shadows.fillStyle(ink,1).fillTriangle(x-4,y+2,x+4,y+2,x,y+8);
        }
        const max = UNIT_COMBAT_PROFILES[unit.kind].maxHealth;
        if (ability && unit.faction==='victoria' && (outgoingHeroDamageBps(world,id)!==10000 || incomingHeroDamageBps(world,id)!==10000)) {
          const colour = ability==='hold_the_crown' ? 0x86eaff : ability==='imperial_gambit' ? 0xff6e55 : 0xffdf70;
          const tile = awaitlessTilePolygon(unit.position,projection,topologyForWorld(world).id);
          const span = Math.hypot(tile[2]!.x-tile[1]!.x,tile[2]!.y-tile[1]!.y)*.88;
          fx.fillStyle(colour,.28).fillEllipse(sprite.x,sprite.y,span,span*.38);
          fx.lineStyle(2,colour,.95).strokeEllipse(sprite.x,sprite.y,span,span*.38);
          if (ability==='sovereign_line' && queen) fx.lineBetween(queen.x,queen.y,sprite.x,sprite.y);
        }
        if(unit.faction==='obsidian' && isTileObserved(world,'victoria',unit.position) &&
          Object.values(world.brotherhood?.records??{}).some(r=>r.vendetta===id)) {
          bars.lineStyle(2,0xff633d,1).strokeCircle(sprite.x+12,sprite.y-12,7);
          bars.fillStyle(0xffce87,1).fillCircle(sprite.x+12,sprite.y-12,3);
        }
        if(world.council?.war && captain(world).id===id && isTileObserved(world,'victoria',unit.position)) {
          const gold=world.council.war.furious?0xff5630:0xffcf53;
          bars.lineStyle(3,0x240721,1).strokeEllipse(sprite.x,sprite.y,42,18);
          bars.lineStyle(2,gold,1).strokeEllipse(sprite.x,sprite.y,40,16);
          const x=sprite.x-18,y=sprite.y-22;
          bars.fillStyle(gold,1).fillTriangle(x-6,y-5,x-5,y+4,x,y+4).fillTriangle(x+6,y-5,x+5,y+4,x,y+4).fillTriangle(x,y-8,x-5,y+4,x+5,y+4);
        }
        const mark=world.ai.obsidian.grudge?.writ;
        if(mark && (id===mark.target || (id===mark.hunter && isTileObserved(world,'victoria',unit.position)))) {
          const x=sprite.x,y=sprite.y;
          if(id===mark.target) {
            bars.lineStyle(4,0x210914,1).strokeEllipse(x,y,40,18);
            bars.lineStyle(2,0xff4056,1).strokeEllipse(x,y,40,18);
            bars.lineBetween(x-24,y,x-15,y).lineBetween(x+15,y,x+24,y).lineBetween(x,y-14,x,y-5).lineBetween(x,y+5,x,y+14);
          } else {
            bars.lineStyle(2,0xe799ff,1).strokeEllipse(x,y,38,16);
            bars.fillStyle(0xf6bdff,1).fillTriangle(x-18,y-28,x-12,y-28,x-15,y-16);
            bars.lineBetween(x-20,y-28,x-10,y-28).lineBetween(x-15,y-33,x-15,y-28);
          }
        }
        if(id.startsWith('isolde-rebel-') && isTileObserved(world,'victoria',unit.position)) {
          bars.lineStyle(3,0xe52a50,1).strokeEllipse(sprite.x,sprite.y,36,16);
          bars.lineStyle(1,0xffdf92,1).strokeEllipse(sprite.x,sprite.y,32,12);
        }
        if(service(world,id).warned || service(world,id).stand) {
          const color=service(world,id).warned?0xff482c:0xffdb60;
          bars.lineStyle(3,color,1).strokeEllipse(sprite.x,sprite.y,34,14);
        }
        if(service(world,id).wound) {
          bars.fillStyle(0x8b1f26,1).fillCircle(sprite.x-14,sprite.y-8,6);
          bars.fillStyle(0xffedbd,1).fillRect(sprite.x-15,sprite.y-12,2,8).fillRect(sprite.x-18,sprite.y-9,8,2);
        }
        if(unit.faction==='victoria' && sprite.actionSize && !practising)
          insignia(bars,world,id,sprite,sprite.actionSize,id===self.selectedUnitId && !cue);
        if (hp >= max) continue;
        const tile = awaitlessTilePolygon(unit.position,projection,topologyForWorld(world).id);
        const width = Math.min(40,Math.abs(tile[2]!.x-tile[1]!.x)*.82);
        const x = sprite.x-width/2, y = sprite.y+2;
        bars.fillStyle(0x170c14,.95).fillRect(x-1,y-1,width+2,5);
        bars.fillStyle(hp/max < .35 ? 0xff654a : unit.faction === 'victoria' ? 0x8ceca5 : 0xd499ff,1)
          .fillRect(x,y,width*Math.min(1,hp/max),3);
      }
    }
    private centre(cell:Point): void {
      const self = this as any;
      const layout = createResponsiveBattlefieldLayout(self.scale.width,self.scale.height);
      const point = tileCenter(cell,layout.projection,topologyForWorld(self.controller.world).id);
      panStoredBattlefieldCamera({x:layout.board.width/2-point.x, y:layout.board.y+layout.board.height/2-point.y});
      self.layoutBattlefield();
    }
    private supplyIcon: any;
    private previousCue: any;
    private feedback: any;
    private duel=new Duel();
    private shadows:any;
    private toolSignature = '';

    private targetAction(cell: Point): void {
      const {world, runtime} = this.controller;
      if (!topologyForWorld(world).isPlayableCell(cell.x,cell.y)) return;
      const staged = runtime.commands.peekTactical();
      const count = staged.length;
      if (this.mode?.startsWith('build') && world.occupancy[cell.x+','+cell.y]) {
        this.royalGuideInstruction.setText('Choose empty friendly land');
        return;
      }
      if (this.mode !== 'ready' && staged.some((o:any)=>o.cell?.x===cell.x && o.cell.y===cell.y)) {
        this.royalGuideInstruction.setText('Tile already targeted');
        return;
      }
      if (this.mode === 'ready') {
        const ready = world.production.ready.victoria[0];
        if (!ready) return;
        const result = deployReadyUnit(world, 'victoria', ready.id, cell);
        if (result.state === world) {
          this.royalGuideInstruction.setText('Choose an empty green deployment square');
          return;
        }
        runtime.world = refreshAllIntelligence(result.state);
        fieldAudio.prepareVoice(identity('unit:'+ready.id).voice);
        this.company=muster(runtime.world,this.company);
        checkpoint(runtime.world,this.company,this.legacy);
        this.selectUnit('unit:'+ready.id);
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
      const action = this.mode;
      this.lastProductionFeedback = null;
      this.mode = null;
      this.refreshRoyalGuidance();
      this.royalGuideInstruction.setText(action === 'ready' ? 'Reinforcement deployed' : action?.replaceAll('_',' ') + ' queued · Commit orders');
      this.redrawRoyalMoveMarkers();
    }

    private updateTools(): void {
      const self = this as any;
      if (!self.add?.text || !self.add?.image) return;
      const world = self.controller.displayWorld as WorldState;
      const selected = world.units[self.selectedUnitId];
      const ready = world.production.ready.victoria;
      const {width, height} = self.scale;
      const signature = [width,height,saveFailed,world.turn.round,world.council?.history.length,selected?.id,selected?.kind,ready.length,
        this.menuOpen,this.mode,this.controller.playback.canReplay,this.controller.playback.speed,!!this.controller.playback.cue,world.production.queues.victoria.length].join('/');
      if (this.toolSignature === signature) return;
      this.toolSignature = signature;
      const {board} = createResponsiveBattlefieldLayout(width,height);
      const step=Math.min(42,Math.floor(board.height/4));
      const rowY=(i:number)=>board.y+step*i+Math.min(4,Math.floor(step*.08));
      const style = {fontSize:preferences.large&&width>=700?'15px':'13px',fontFamily:'Georgia',fontStyle:'bold',color:'#ffecbe',stroke:'#1c0a06',strokeThickness:2,
        padding:{x:14,y:10}};
      const click = (fn: () => void) => {
        this.ignoreTap = true;
        fn();
        if (document.querySelector('dialog[open]')) this.ignoreTap = false;
        else self.input.once('pointerup', () => { this.ignoreTap = false; });
        this.updateTools();
      };
      this.toolButton ??= self.add.text(0,0,'',style).setDepth(190001).setInteractive().on('pointerdown', () => click(() => {
        if (this.mode) this.mode = null;
        else this.menuOpen = !this.menuOpen;
        this.refreshRoyalGuidance();
        this.redrawRoyalMoveMarkers();
      }));
      this.toolButton.setPosition(6,rowY(0)).setVisible(!this.controller.playback.cue)
        .setText(this.mode ? 'Cancel · ' + this.mode.replaceAll('_',' ') : this.menuOpen ? 'Close' : 'Build & deploy' + (ready.length ? ' · ' + ready.length + ' ready' : ''));
      const active = !this.controller.playback.cue && !this.menuOpen && !this.mode;
      if (campaign) {
        this.courtButton ??= self.add.text(0,0,'',style).setDepth(190001).setOrigin(.5,0).setInteractive().on('pointerdown',()=>click(()=>this.summonCourt()));
        const supplyAlert=Object.keys(world.supply.exposureRoundsByUnit).some(id=>world.units[id]?.faction==='victoria' && world.supply.exposureRoundsByUnit[id]!>0);
        const danger=world.council && !web(world.council).ending;
        const dynasty=world.council?.dynasty;
        this.courtButton.setText(dynasty?.rebels?'Court · Revolt':dynasty&&!dynasty.settled&&world.turn.round>=dynasty.due-1?'Court · Vote':danger?'Court · '+Math.max(1,web(world.council!).due-world.turn.round+1)+' left':world.council?.plot?'Court · Plot':audience(world)?'Court · ✦':'Court')
          .setPosition(width-(supplyAlert?276:80),rowY(0)).setVisible(active && !!world.council && (!supplyAlert || width>=600));
        this.missionButton ??= self.add.text(0,0,'',style).setDepth(190001).setOrigin(.5,0).setInteractive().on('pointerdown',()=>click(()=>{
          if (!campaign) return;
          const world:WorldState=this.controller.world;
          const mission = chapters[campaign.chapter]!;
          const nodes = Object.values(this.controller.world.territory.nodes) as WorldState['territory']['nodes'][string][];
          const held = nodes.filter(n=>n.owner==='victoria' && !n.contested);
          const alerts:string[]=[];
          if(world.difficulty!=='story') {
            const supply=new Set(deriveFactionSupply(world,'victoria').suppliedTileIds);
            for(const n of nodes) {
              const location='Column '+(n.center.x+1)+', row '+(n.center.y+1);
              if(n.contested && n.owner==='victoria') alerts.push(location+' · Blockaded. Clear the nine squares to recover income and victory credit.');
              else if(n.owner!=='victoria' && Object.values(world.units).some(u=>
                u.faction==='victoria' && u.kind!=='king' && isInsideCaptureZone(u.position,n))) {
                if(n.contested) alerts.push(location+' · Contested. Drive off the defenders.');
                else if(!topologyForWorld(world).orthogonalNeighbors(n.center.x,n.center.y).some(p=>supply.has(tileId(p))))
                  alerts.push(location+' · Capture blocked. Connect an edge square to home, a depot or a Crown beacon.');
              }
            }
          }
          const targets = nodes.filter(n=>!held.includes(n)).sort((a,b)=>a.center.x-b.center.x);
          const target = campaign.chapter===3&&!held.some(n=>n.kind==='crown'&&n.center.y>16)?targets.find(n=>n.kind==='crown'&&n.center.y>16):
            campaign.chapter===3||campaign.chapter===4?targets.find(n=>n.kind==='minor'):(campaign.chapter===1 && !held.some(n=>n.kind==='crown') ? targets.find(n=>n.kind==='crown') : targets[0]);
          showGuide({title:mission.title,leadAction:true,leadCount:world.council?.war?4:3,lines:[mission.goal,...alerts,
            ...(world.ai.obsidian.operations?.history[0]?['Last manoeuvre · '+operationName(world.ai.obsidian.operations.history[0].kind)]:[]),
            ...(world.ai.obsidian.grudge?.writ?['Black warrant · '+identity(world.ai.obsidian.grudge.writ.target).name+' · through round '+world.ai.obsidian.grudge.writ.until]:[]),
            ...(world.ai.obsidian.study?.active?['Shadow counter · '+counters[world.ai.obsidian.study.active].name]:[]),...warReport(world),...questText(world),held.length+' held · '+held.filter(n=>n.kind==='crown').length+' Crown beacons',
            'Defeat the Shadow King for immediate victory. Rival · '+mission.rival,
            world.field?forecastSky(campaign.chapter,world.turn.round):'Weather · '+sky(campaign.chapter,world.turn.round)+' · visual only',
            ...(this.legacy.response&&!world.ai.obsidian.study?.active?['Shadow orders · '+this.legacy.response.profile+' · '+this.legacy.response.rounds+' rounds left']:[]),
            ...this.legacy.letters,
            saveFailed?checkpoints.notice:'Autosaved after each commit. Leaving discards uncommitted changes.'],
            actions:[...(world.council?.war?[{label:'Siege camp',run:()=>this.summonWar()}]:[]),{label:'Thinking King',run:()=>intelligenceReport(world)},{label:'King’s Grudge',run:()=>this.showWarrant()},{label:'Grand Strategist',run:()=>strategist(world)},{label:'Kingdom map',run:()=>atlas(campaign!)},{label:'The Royal Court',run:()=>this.summonCourt()},...(target?[{label:'Locate '+target.kind+' beacon',run:()=>{this.objective=target.center;this.centre(target.center)}}]:[]),
              {label:'Replay intro',run:()=>showOpening(campaign!.chapter)},
              {label:'Return to title',run:()=>location.reload()}]});
        }));
        this.missionButton.setPosition(width-80,rowY(1)).setVisible(active)
          .setText((saveFailed?'Unsaved · ':'')+(world.council?.war?.streak?'Danger '+world.council.war.streak+'/3':world.ai.obsidian.grudge?.writ?'War · Warrant':!world.council?.war?'Mission '+route(campaign).length+' · Map':world.council.war.fallen?'Siege · Map':world.council.war.ward?'War · Guarded':'War · R'+world.council.war.next));
      }
      this.terrainButton ??= self.add.text(0,0,'Terrain',style).setDepth(190001).setOrigin(.5,0)
        .setInteractive().on('pointerdown',()=>click(()=>survey(this.controller.world,cell=>{
          this.centre(cell);
          this.royalGuideInstruction.setText(groundReport(this.controller.world,cell) || waterLabel(this.controller.world,cell) || benefits[terrainAt(this.controller.world,cell)??'plain']);
          applyBattlefieldHudLayout(this);
        })));
      this.terrainButton.setText(world.rivers && highWater(world)?'Terrain · Flood':
        world.rivers && world.turn.round%6===4?'Flood next turn':'Terrain').setPosition(width-80,rowY(campaign?2:1)).setVisible(active && !!world.terrain);
      this.weatherButton ??= self.add.text(0,0,'',{...style,fontSize:'12px'}).setDepth(190001).setOrigin(.5,0)
        .setInteractive().on('pointerdown',()=>click(()=>fireWatch(this.controller.world,c=>this.centre(c))));
      this.weatherButton.setVisible(active && !!world.field).setPosition(width-80,rowY(campaign?3:2));
      if(world.field) {
        const count=Object.values(world.field.patches).filter(p=>p.kind==='fire').length;
        const current=forecastSky(world.field.chapter,world.turn.round).split(' · ')[0]!;
        this.weatherButton.setText(count?current+' · '+count+(count===1?' fire':' fires'):current);
      }
      this.guideButton ??= self.add.text(0,0,'How to play',style).setDepth(190001).setInteractive().on('pointerdown', () => click(() => {
        showGuide({title:'Take the beacons',lines:[
          'Open Army to treat wounds, rescue troops and choose veteran specialisations. A gold cross marks a casualty. Red means the final turn. Enemies beside a casualty can take prisoners. Tap the barred gate to plan a raid or ransom.',
          ...(world.field?['Tap the weather for a forecast and active fires. Gold outlines warn of spread. Select a unit and tap adjacent woods to fell, ignite, douse or restore.']:[]),
          ...(world.terrain?['Open Terrain to scout the passes and jump to any square.',...Object.values(benefits)]:[]),
          'Theatre of War follows riders, commanders, finishing blows and last stands. Hide close-ups below for uninterrupted board play. At 2× speed impacts run without slow motion.',
          'Start with 10 Crown. Buy a pawn immediately or save for powers. Tap Crown for income and costs. Tap Speed during turns, or Replay afterwards.',
          'Tap Orders at the top for War council. Preview damage, check visible threats, reorder or remove commands and read the last round.',
          'Friends form after three rounds within two squares. Sworn companions share six watches. Select a soldier to mark their friend in teal. Army lists decorations. Open Parade ground there to preview both armies.',
          'Victoria awards medals at 2, 5, 9 and 14 kills and ribbons for victories. Weather changes every two rounds without changing combat.',
          'In campaign, the Shadow King remembers losses, observed works and beacon captures. Read his letters in Mission.',
          'Army opens your service records. Tap a name for memories and voice lines. The Roll of honour lists the fallen. Veterans leave keepsakes with a nearby survivor.',
          'Tap either portrait for dialogue history. Tap a unit, then a highlighted square. Queue up to four orders and commit. Drag to pan. Army finds your pieces.',
          'End a round on neutral land sharing an edge with crimson territory to claim it. Or use Build & deploy → Annex. Crossing a tile does not claim it.',
          ...(world.council && world.difficulty!=='story' ? [
            'Capture at dusk with a non-king in the 3×3 zone. Connect a square touching the centre by an edge to home, a depot or a held Crown beacon.',
            'One enemy in that zone blocks income and victory credit. Protect the road with a rook or build a second route.',
          ] : ['Hold the 3×3 area around a beacon uncontested with a non-king. Own a square touching its centre by an edge. Minor nodes pay 1 Crown per round, Crown nodes pay 2.']),
          'Select a piece to see its gold supply line to home or a held Crown beacon. Disconnected pieces lose 10 HP each round starting on the third. Extend your line or retreat.',
          'Bastions and redoubts block movement. Tap an enemy fort with a unit in range to attack. A banner flips light and dark after two uncontested rounds.',
          'Barracks let you deploy on adjacent supplied land. Depots supply their entire connected territory. Troops beside a battery can strike visible forts within six squares for two damage.',
          'Helmets mark Proven, Veteran, Elite and Royal Guard at 2, 5, 9 and 14 kills.',
          'Tap a recruit or power below for its cost and requirements. One recruit becomes ready at round end. Deploy at home for free.',
          'Shadow opponent · '+this.controller.world.ai.obsidian.profile,
          ...(!campaign && this.controller.world.turn.round===1 ? ['Choose a rival before the first commit. Conqueror expands the frontier. Architect fortifies it. Executioner hunts isolated pieces. Economist seeks Crown beacons. Strategist adapts to what it can see.'] : []),
        ],actions:[{label:fieldAudio.enabled?'Mute all sound':'Enable sound',run:()=>{fieldAudio.toggle();savePreference('mute',!fieldAudio.enabled);}},
          {label:this.duel.enabled?'Hide close-ups':'Show close-ups',run:()=>{
            this.duel.enabled=!preferences.still&&!this.duel.enabled;
            try { localStorage.setItem('victoria.duels',String(this.duel.enabled)); } catch {}
          }},
          ...(!campaign && this.controller.world.turn.round===1 ?
          (['balanced','conqueror','architect','executioner','economist','strategist'] as const).map(profile=>({
            label:profile[0]!.toUpperCase()+profile.slice(1),
            run:()=>{
              const current = this.controller.world;
              this.controller.runtime.world = {...current,ai:{...current.ai,obsidian:{...current.ai.obsidian,profile}}};
              this.royalGuideInstruction.setText('Shadow opponent · '+profile);
            },
          })) : [])]});
      }));
      this.guideButton.setPosition(6,rowY(1)).setVisible(active&&!this.ordersButton);
      if(this.ordersButton){
        this.ordersButton.style.top=rowY(1)+'px';
        this.ordersButton.style.minHeight=(step-3)+'px';
        this.ordersButton.style.height=(step-3)+'px';
        this.ordersButton.hidden=!active;
      }
      this.rosterButton ??= self.add.text(0,0,'Army',style).setDepth(190001).setInteractive().on('pointerdown', () => click(() => {
        this.openCompany();
      }));
      const patients=Object.values(world.brotherhood?.down??{});
      const urgent=patients.filter(d=>!d.camp).length;
      const held=patients.length-urgent;
      const breaking=Object.keys(world.units).filter(id=>service(world,id).warned).length;
      const wounded=Object.keys(world.units).filter(id=>service(world,id).wound).length;
      const inspired=Object.keys(world.units).some(id=>(service(world,id).morale??65)>=85 && !service(world,id).held && !service(world,id).stand);
      this.rosterButton.setText(breaking?'Rally · '+breaking:urgent?'Rescue · '+urgent:held?'Captive · '+held:wounded?'Army · '+wounded+' hurt':
        Object.keys(world.units).some(id=>eligible(world,id))?'Army · ✦':inspired?'Army · ⚔':'Army');
      this.rosterButton.setPosition(6,rowY(2)).setVisible(active);
      const playback = this.controller.playback;
      this.replayButton ??= self.add.text(0,0,'↻ Replay',style).setDepth(190001).setInteractive().on('pointerdown',()=>click(()=>{
        playback.replay();
        this.redrawRoyalMoveMarkers();
      }));
      this.replayButton.setPosition(6,rowY(3)).setVisible(active && playback.canReplay);
      this.speedButton ??= self.add.text(0,0,'',style).setDepth(190001).setInteractive().on('pointerdown',()=>click(()=>{
        playback.cycleSpeed();
      }));
      this.speedButton.setVisible(!!playback.cue).setPosition(6,rowY(0)).setText('Speed  '+playback.speed+'×');
      this.warning ??= self.add.text(0,0,'',{...style,fontSize:'12px',color:'#ffcf87'}).setDepth(190001).setOrigin(1,0);
      const exposed = Object.values(world.units).filter(u=>u.faction==='victoria' && (world.supply.exposureRoundsByUnit[u.id]??0)>0);
      const alert = selected && exposed.includes(selected) ? selected : exposed[0];
      this.warning.setVisible(active && !!alert).setPosition(width-44,rowY(0));
      if (alert) this.warning.setText(width<1000?'Cut off · '+alert.kind:alert.kind+' · '+supplyText(world,alert.id));
      this.supplyIcon ??= self.add.image(0,0,'features',4).setDepth(190001).setDisplaySize(30,30);
      this.supplyIcon.setVisible(!!selected && !this.controller.playback.cue).setPosition(width-22,board.y+22);
      if (selected) {
        const status = supplyStatusForUnit(world, selected.id);
        this.supplyIcon.setFrame(selected.kind === 'pawn' && inPromotionZone(world,selected.id) ? 10 : status === 'supplied' ? 4 : 5);
        this.supplyIcon.setInteractive().removeAllListeners('pointerdown').on('pointerdown', () => click(() => {
          this.royalGuideInstruction.setText('Supply · ' + status + ' · ' + (world.supply.exposureRoundsByUnit[selected.id] ?? 0) + ' rounds exposed');
        }));
      }
      // Keep the painted button and its interactive label on the same bounds.
      for (const label of [this.toolButton,this.guideButton,this.rosterButton,this.replayButton,
        this.speedButton,this.courtButton,this.missionButton,this.terrainButton,this.weatherButton,this.warning]) {
        if (!label) continue;
        const pad=Math.max(0,Math.floor((step-22)/2));
        label.setPadding?.(10,pad,10,pad);
        const fit=Math.min(1,(step-3)/label.height,(width*.245)/label.width);
        label.setScale?.(fit);
        const plate = label.plate ??= self.add.image(0,0,'court',label===this.missionButton?1:4).setDepth(190000);
        plate.setOrigin(label.originX,label.originY).setPosition(label.x,label.y)
          .setDisplaySize(label.width*fit,label.height*fit).setVisible(label.visible);
      }
      this.menu.forEach(item => item.destroy());
      this.menu = [];
      if (!this.menuOpen) return;
      const options = [...STRATEGIC_COMMAND_BUTTONS, {label:'REPAIR', mode:'repair'} as const,
        {label:ready.length ? 'DEPLOY ' + ready[0]!.unitKind.toUpperCase() : 'NONE READY', mode:'ready'} as const];
      options.forEach(({label,mode},i) => {
        const columns = board.height<148 && width>=600 ? 5 : 3;
        const stride = Math.min(151,Math.floor((width-12)/columns));
        const row = Math.min(38,Math.floor((board.height-44)/Math.ceil(options.length/columns)));
        const x = 6 + (i%columns)*stride, y = board.y + 44 + Math.floor(i/columns)*row;
        const button = self.add.text(x,y,label,{...style,fontSize:stride<137?"11px":style.fontSize,padding:{left:35,right:1,top:Math.max(1,(row-16)/2),bottom:0}}).setFixedSize(stride-1,row-1).setDepth(190002);
        const kind = fortKinds.find(k => mode === 'build_'+k);
        const icon = mode === 'deploy_banner' ? self.add.image(x+17,y+row/2,'royal-banner-victoria')
          : mode === 'repair' ? self.add.image(x+17,y+row/2,'forts',fortFrame('bastion','victoria',1))
          : kind ? self.add.image(x+17,y+row/2,'forts',fortFrame(kind,'victoria'))
          : self.add.image(x+17,y+row/2,'features',mode==='annex_tile' ? 8 : 6);
        icon.setDisplaySize(Math.min(28,row-2),Math.min(28,row-2)).setDepth(190003);
        const plate=self.add.image(x,y,'court',3).setOrigin(0).setDisplaySize(stride-1,row-1).setDepth(190001);
        this.menu.push(plate,button,icon);
        if (mode === 'ready' && !ready.length) { button.setAlpha(.6); return; }
        button.setInteractive().on('pointerdown', () => click(() => {
          this.menuOpen = false;
          this.mode = mode;
          if (mode === 'ready') {
            const post = Object.values(fortificationsFor(self.controller.world)).find(f=>f.kind==='barracks' && f.faction==='victoria' &&
              legalDeploymentCells(self.controller.world,'victoria',ready[0]!.id).some(c=>Math.abs(c.x-f.cell.x)+Math.abs(c.y-f.cell.y)===1));
            this.centre(post?.cell ?? {x:3,y:16});
          }
          if (mode === 'annex_tile') {
            const layout = createResponsiveBattlefieldLayout(width,height);
            const targets = legalStrategicTargets(self.controller.world, 'victoria', mode);
            const points = targets.map(cell=>tileCenter(cell,layout.projection,topologyForWorld(self.controller.world).id));
            if (points.length && !points.some(p=>p.x>0 && p.x<width && p.y>board.y && p.y<layout.hud.y)) {
              const closest = points.reduce((best,p,i)=>Math.hypot(p.x-width/2,p.y-height/2)<Math.hypot(points[best]!.x-width/2,points[best]!.y-height/2)?i:best,0);
              this.centre(targets[closest]!);
            }
          }
          this.redrawRoyalMoveMarkers();
        }));
      });
    }

    private updatePlayback(): void {
      const self = this as any;
      const {cue,elapsed} = self.controller.playback;
      if (this.objective && !cue) {
        const layout = createResponsiveBattlefieldLayout(self.scale.width,self.scale.height);
        const p = tileCenter(this.objective,layout.projection,topologyForWorld(this.controller.world).id);
        this.objectivePin ??= self.add.text(0,0,'OBJECTIVE\n◆',{fontFamily:'Georgia',fontSize:'14px',fontStyle:'bold',
          align:'center',color:'#ffda73',stroke:'#260d17',strokeThickness:4}).setDepth(29000).setOrigin(.5,.8);
        this.objectivePin.setPosition(p.x,p.y).setVisible(true);
      } else this.objectivePin?.setVisible(false);
      if (!cue && this.climateRound!==self.controller.world.turn.round) {
        this.climateRound=self.controller.world.turn.round;
        setClimate(campaign?.chapter??0,this.climateRound);
      }
      if (!cue && this.dispatch && typeof document!=='undefined' && !document.querySelector('dialog[open]')) {
        const send=this.dispatch;
        this.dispatch=null;
        send();
      }
      if(!practising)this.checkResult();
      if(!practising)this.updateTools();
      const actionLayout=createResponsiveBattlefieldLayout(self.scale.width,self.scale.height);
      this.drawHealth(actionLayout);
      if (cue && cue !== this.previousCue) {
        this.memorialPlayed=false;
        const replay = self.controller.playback.replaying;
        fieldAudio.scene(this.narrative.react(cue,replay));
        this.sounds.begin(cue,replay);
      }
      if (cue) this.sounds.tick(elapsed);
      if (cue !== this.previousCue) {
        this.previousCue = cue;
        this.payout?.destroy();
        this.payout = null;
        this.feedback?.destroy();
        this.feedback = null;
        if (!cue) {
          if (!self.controller.world.units[self.selectedUnitId]) self.selectedUnitId = null;
          self.refreshLegalDestinationMarkers();
          this.refreshRoyalGuidance();
          this.redrawRoyalMoveMarkers();
          if (self.controller.playback.report.length) this.royalGuideInstruction.setText(self.controller.playback.report[0]);
        } else {
          if (cue.target && cue.before.units[cue.target]?.faction === 'victoria') {
            const pos = cue.before.units[cue.target].position;
            const field = createResponsiveBattlefieldLayout(self.scale.width,self.scale.height);
            const point = tileCenter(pos,field.projection,topologyForWorld(cue.before).id);
            if (point.y < field.board.y+45 || point.y > field.hud.y-8 || point.x < 30 || point.x > self.scale.width-30)
              this.centre(pos);
          }
          self.royalGuideInstruction?.setText(cue.label);
          applyBattlefieldHudLayout(this);
        }
      }
      const target = cue?.target && self.unitSprites.get(cue.target);
      const actor = cue?.actor && self.unitSprites.get(cue.actor);
      this.duel.draw(self,self.controller.playback,actionLayout,actor,target);
      if(typeof document!=='undefined')document.body?.classList?.toggle('theatre',this.duel.showing);
      this.payout?.setVisible?.(!this.duel.showing);
      this.feedback?.setVisible?.(!this.duel.showing);
      if (cue && elapsed >= cue.impact && !this.duel.showing) {
        const gain = cue.after.economy.crownPower.victoria - cue.before.economy.crownPower.victoria;
        const summary = cue.summary;
        if (gain > 0 || summary) {
          const {board} = createResponsiveBattlefieldLayout(self.scale.width,self.scale.height);
          this.payout ??= self.add.text(0,0,summary ? cue.label : '+'+gain+' Crown',
            {fontFamily:'Georgia',fontSize:'17px',color:'#ffdf87',backgroundColor:'#261629',padding:{x:10,y:6}})
            .setDepth(190000).setOrigin(.5);
          this.payout.setPosition(self.scale.width/2,board.y+42-(elapsed-cue.impact)*.018);
        }
      }
      if (cue?.target && elapsed >= cue.impact) {
        const down=cue.after.brotherhood?.down[cue.target];
        const fallen = !down && !cue.after.units[cue.target] && member(cue.before.units[cue.target]);
        if (fallen && !this.memorialPlayed && !self.controller.playback.replaying) {
          this.memorialPlayed=true;
          const witnesses=Object.values(this.company).filter(r=>!r.lost && r.id!==fallen.id);
          const witness=witnesses.find(r=>r.friend===fallen.id && (r.bond??0)>=3) ?? witnesses.find(r=>r.keepsake?.startsWith(fallen.name)) ?? witnesses.find(r=>r.kind==='pawn') ?? witnesses[0];
          if (witness) fieldAudio.scene([{soldier:identity(witness.id),take:4}]);
        }
        const damage = fallen ? fallen.name+" fell" : impactLabel(cue);
        const warrant=cue.before.ai.obsidian.grudge?.writ;
        const hunt=warrant && cue.actor===warrant.hunter && cue.target===warrant.target;
        this.royalGuideInstruction.setText(hunt?'Assassination · '+identity(cue.target).name+' '+damage:cue.label+' · '+cue.before.units[cue.target].kind+' '+damage);
      }

      if (!cue) return;
      const aim=target ?? (cue.action==='siege' && cue.highlight?.[0] ?
        tileCenter(cue.highlight[0],actionLayout.projection,topologyForWorld(cue.before).id):null);
      if (actor && aim && this.particles && !preferences.light && !self.reducedMotion) {
        const size=actor.actionSize??32;
        weapon(this.particles,cue,elapsed,{x:actor.x,y:actor.y-size*.44},
          {x:aim.x,y:aim.y-(aim.actionSize??size)*.4},size);
      }
      if (target && elapsed>=cue.impact && !this.duel.showing) {
        const result=impactLabel(cue);
        this.feedback ??= self.add.text(0,0,result,{fontSize:'17px',color:'#ffdfad',stroke:'#440609',
          strokeThickness:4}).setDepth(30001).setOrigin(.5);
        const margin=(this.feedback.width??80)/2+4;
        this.feedback.setPosition(Math.max(margin,Math.min(self.scale.width-margin,target.x)),
          Math.max(actionLayout.board.y+15,target.y-(target.actionSize??36)*.85-(self.reducedMotion?0:(elapsed-cue.impact)*.035)));
      }
    }

    private commitOrders(): void {
      if(this.controller.playback.cue||this.controller.world.match.status!=='active') return;
      confirmTurn(this.controller.runtime.commands.peekTactical().length,()=>this.resolveRound());
    }

    private resolveRound(): void {
      const self = this as any;
      if (self.controller.playback.cue || self.controller.world.turn.phase !== 'victoria_command') return;
      this.menuOpen = false;
      this.mode = null;
      this.objective=null;
      const before=self.controller.world as WorldState;
      const response=campaign && this.legacy.response;
      if (response) self.controller.runtime.world={...before,ai:{...before.ai,obsidian:{...before.ai.obsidian,profile:response.profile}}};
      self.controller.endTurn();
      if(practising){self.refreshHudText();return;}
      if (response) {
        const resolved=self.controller.world;
        self.controller.runtime.world={...resolved,ai:{...resolved.ai,obsidian:{...resolved.ai.obsidian,profile:before.ai.obsidian.profile}}};
      }
      let after=self.controller.world as WorldState;
      if(after.council?.war&&!wonChapter(after.council.chapter,after)) {
        const field=warDusk(after,before.turn.round);
        if(field!==after) after=refreshAllIntelligence(field);
      }
      const place=campaign?chapters[campaign.chapter]!.title:'Skirmish';
      const previous=this.company;
      const victory=campaign?wonChapter(campaign.chapter,after):after.match.victor==='victoria';
      const winner=victory?'victoria':after.match.victor;
      const dusk=resolveSuccession(nightfall(after,before.turn.round,victory),before.turn.round,victory);
      after=settleSpirit(before,dusk===after?after:refreshAllIntelligence(dusk),victory);
      after=resolveQuest(after,victory);
      const debts=after.ai.obsidian.grudge;
      if(debts?.writ && !after.units[debts.writ.target]) {
        const closed={...debts,writ:null,recent:{target:debts.writ.target,round:before.turn.round,result:'lost' as const}};
        after={...after,ai:{...after.ai,obsidian:{...after.ai.obsidian,grudge:closed}}};
      }
      if (winner) this.controller.playback.celebrate(after,winner);
      this.company=chronicle(this.company,before,after,place,self.controller.playback.casualties,victory);
      const dead=rememberFallen(previous,this.company);
      if(typeof document!=='undefined' && campaign){
        const op=after.ai.obsidian.operations?.history[0];
        const assault=op?.round===before.turn.round && op.resolved>=2 && ['assault','spring','thrust','raid','sacrifice'].includes(op.kind);
        const danger=visibleThreat(after);
        music.cue(dead.length?'last-watch':assault?'assault':danger?'before-the-walls':campaign.chapter===2?'shadow-king':'west-road');
        if(dead.some(r=>previous[r.id]?.battles.length || previous[r.id]?.rank==='veteran'))fieldAudio.scene(['names','promise']);
      }
      after=withCompany(after,this.company);
      self.controller.runtime.world=after;
      const past=this.legacy;
      this.priorScars=past.scars;
      this.legacy=remember(past,self.controller.playback.resolvedCues,before,after,place);
      const letter=campaign && this.legacy.letters!==past.letters ? this.legacy.letters[0] : undefined;
      const medals=honours(previous,this.company);
      if (medals.length || letter) this.dispatch=()=>court(medals,letter);
      if(dead.length) {
        const follow=this.dispatch;
        const witness=Object.values(this.company).find(r=>after.units[r.id] && dead.some(d=>d.id===r.friend));
        this.dispatch=()=>{this.dispatch=follow;hall(dead,witness?.id);};
      }
      const report=self.controller.playback.report as string[];
      const homecoming=friendshipNews(previous,this.company);
      for(const id of Object.keys(after.units)) {
        if((service(after,id).morale??65)>=85 && (service(before,id).morale??65)<85) homecoming.push(identity(id).name+' inspired · Last stand ready in Army');
        if(service(after,id).warned) homecoming.unshift(identity(id).name+' may desert · Rally this turn');
        if(service(after,id).held && !service(before,id).held) homecoming.unshift(identity(id).name+' held the line at 1 HP');
        if(!service(before,id).wound && service(after,id).wound) homecoming.push(identity(id).name+' wounded · Open Army');
        if(eligible(after,id) && !eligible(before,id)) homecoming.push(identity(id).name+' · Choose a path in Army');
      }
      for(const id of Object.keys(before.brotherhood?.down??{})) {
        if(after.brotherhood?.down[id]?.camp && !before.brotherhood?.down[id]?.camp) homecoming.unshift(identity(id).name+' taken prisoner · Open Army');
        if(after.units[id]) homecoming.push(identity(id).name+' returned wounded');
        else if(!after.brotherhood?.down[id]) {
          homecoming.unshift(identity(id).name+' · The lantern went out.');
          const witness=Object.values(this.company).find(r=>r.friend===id && after.units[r.id]);
          if(witness) fieldAudio.scene([{soldier:identity(witness.id),take:4}]);
        }
      }
      for (const r of medals) homecoming.push(identity(r.id).name+' · '+r.medals!.at(-1));
      if (letter) homecoming.push(letter);
      for (const soldier of Object.values(this.company)) {
        const old=previous[soldier.id];
        if(soldier.deserted && !old?.deserted) homecoming.unshift(identity(soldier.id).name+' deserted at dawn.');
        if (!old || soldier.lost) continue;
        const name=identity(soldier.id).name;
        if (soldier.kind!==old.kind) homecoming.push(name+' promoted to '+soldier.kind);
        if (soldier.rank!==old.rank) homecoming.push(name+' earned '+soldier.rank+' · '+soldier.kills+' kills');
        const hp=after.combat[soldier.id]?.health;
        if (hp && hp<=10 && (before.combat[soldier.id]?.health??0)>10)
          homecoming.push(name+' survived with '+hp+' HP');
      }
      if(audience(after) && !audience(before)) homecoming.unshift('Royal Court · '+audience(after)!.title);
      if(after.council && before.council) {
        const n=web(after.council);
        if(n.silenced && !web(before.council).silenced) homecoming.unshift(n.ending!);
        if(!n.ending && !victory) homecoming.unshift('Court · Whispers · Protect '+n.target+' by round '+n.due);
        const d=after.council.dynasty;
        if(d && !victory) {
          if(d.rebels) homecoming.unshift('Isolde rises · Hunt the red rings or offer amnesty in Court → Dynasty');
          else if(d.settled && !before.council.dynasty?.settled) homecoming.unshift(d.settled);
          else if(!d.settled && after.turn.round>=d.due-2) homecoming.unshift('Court → Dynasty · '+(d.heir?'Vote at dusk, round ':'Name an heir by round ')+d.due);
        }
      }
      if(before.council?.quest?.status==='open'&&after.council?.quest?.status==='fulfilled') homecoming.unshift('Promise kept · +4 Crown · +10 morale');
      const siege=after.council?.war;
      if(siege&&!victory) {
        if(siege.report&&siege!==before.council?.war&&siege.report!==before.council?.war?.report) homecoming.unshift(siege.report);
        if(!siege.fallen&&!siege.ward&&after.turn.round===siege.next) homecoming.unshift(captain(after).power+' this round · War → Siege camp');
      }
      const study=after.ai.obsidian.study;
      if(study && (study.active!==before.ai.obsidian.study?.active || (study.opening && study.round===1))) {
        homecoming.unshift(study.active?'Shadow counter · '+counters[study.active].name+' · War → Thinking King':'Shadow scouts lost the trail.');
      }
      const manoeuvre=after.ai.obsidian.operations?.history[0];
      if(manoeuvre?.round===before.turn.round) homecoming.unshift(operationName(manoeuvre.kind)+' · '+manoeuvre.resolved+'/'+manoeuvre.total+' orders · War → Grand Strategist');
      const ledger=after.ai.obsidian.grudge;
      const writ=ledger?.writ;
      if(writ && ledger && writ.issued===before.turn.round && !victory && after.match.status==='active') {
        const feud=ledger.names[writ.target]!;
        homecoming.unshift(blades[feud.rival]!.name+' hunts '+identity(writ.target).name+' · War → King’s Grudge');
        const follow=this.dispatch;
        this.dispatch=()=>{this.dispatch=follow;this.showWarrant();};
      }
      if(ledger?.recent?.round===before.turn.round)
        homecoming.unshift(identity(ledger.recent.target).name+' · '+outcomes[ledger.recent.result]);
      const streak=after.council?.war?.streak??0;
      if(streak!== (before.council?.war?.streak??0)) homecoming.unshift(streak?
        'Enemy control '+streak+'/3 · Open War for the beacon limit':'Enemy beacon control broken');
      report.unshift(...homecoming);
      for (const u of Object.values(before.units)) {
        const record=this.company[u.id];
        if (record?.keepsake && record.keepsake!==previous[u.id]?.keepsake) self.controller.playback.report.push(identity(u.id).name+' carries '+record.keepsake);
        if (record?.lost) self.controller.playback.report.unshift('✦ '+identity(u.id).name+' · '+record.rank+' · '+record.kills+' kills · fallen');
      }
      checkpoint(after,this.company,this.legacy);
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
      if (!force && this.nodeWorld===self.controller.displayWorld && this.nodeLayout===layout) return;
      this.nodeWorld=self.controller.displayWorld;
      this.nodeLayout=layout;
      const runtime = createBattlefieldSceneRuntime(
        self.controller.displayWorld, self.selectedUnitId, layout.projection,
      );
      const signature = [
        width, height, JSON.stringify(layout.projection),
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
