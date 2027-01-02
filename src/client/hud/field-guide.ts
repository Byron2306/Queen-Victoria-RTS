import { rules } from '../../sim/difficulty';
import {favour} from '../../sim/intrigue';
import { service } from '../../sim/brotherhood';
import { fieldAudio } from '../render/field-audio';
import { HERO_ABILITY_CONFIG, qualifiesForSovereignLine } from '../../sim/abilities';
import { POWER_ROUNDS, HERO_ABILITY_CROWN_COST } from '../../sim/turn-abilities';
import { earnsIncome, projectedIncome, KILL_REWARD, recruitNodes, CAPACITY_WEIGHT, PIECE_CAP, capacityUsage,
  commandCapacity, ownedNodeCount, pieceCountWithQueue } from '../../sim/economy';
import { recruitCost } from '../../sim/production';
import { PROMOTION_COST } from '../../sim/promotion';
import { supplyStatusForUnit } from '../../sim/supply';
import type { WorldState, HeroAbilityId, RecruitableUnitKind } from '../../sim/types';
import type { TacticalOrder } from '../../sim/orders';

export const powerNames = {
  royal_decree:'Royal Decree', hold_the_crown:'Hold the Crown',
  sovereign_line:'Sovereign Line', imperial_gambit:'Imperial Gambit',
};
const effects = {
  royal_decree:'Units within 4 squares deal 15% more damage. At level 4 this becomes 20% within 5 squares. Support pressure rises 15%.',
  hold_the_crown:'Victoria takes half damage. Allies within 4 squares take 20% less, or 25% less from level 4. New forts gain 1 durability.',
  sovereign_line:'Align two allies within 5 squares along ranks, files or diagonals from Victoria. Aligned allies gain 1 range and 10% damage, rising to 15% at level 4.',
  imperial_gambit:'Units within 5 squares deal 30% more damage. Victoria also takes 30% more damage. Banners gain an extra step each round.',
};
function reservedCrown(world:WorldState,staged:readonly TacticalOrder[]) {
  return staged.reduce((sum,o)=>sum+(o.kind==='ability'?HERO_ABILITY_CROWN_COST[o.abilityId]:
    o.kind==='ransom'?world.brotherhood?.down[o.patient]?.camp?.price??0:
    o.kind==='treat' && service(world,o.unitId).path!=='surgeon'?3:0),0);
}
export function powerCard(world:WorldState, id:HeroAbilityId, staged:readonly TacticalOrder[]) {
  const hero = world.heroes.victoria;
  const level = HERO_ABILITY_CONFIG[id].unlockLevel;
  const {duration,cooldown} = POWER_ROUNDS[id];
  const cost = HERO_ABILITY_CROWN_COST[id];
  const reason = hero.status !== 'alive' ? 'Victoria must be alive'
    : hero.level < level ? 'Unlock at level ' + level
    : hero.activeAbility ? powerNames[hero.activeAbility] + ' active · ' + hero.abilities[hero.activeAbility].activeTicksRemaining + ' rounds left'
    : hero.abilities[id].cooldownTicksRemaining ? 'Ready in ' + hero.abilities[id].cooldownTicksRemaining + ' rounds'
    : staged.some(o=>o.kind==='ability') ? 'Power already queued'
    : staged.reduce((n,o)=>n+o.commandCost,0) >= world.turn.royalCommandsRemaining.victoria ? 'No orders left'
    : world.economy.crownPower.victoria-reservedCrown(world,staged) < cost ? 'Earn Crown from nodes or kills'
    : id === 'sovereign_line' && !qualifiesForSovereignLine(world,'victoria') ? 'Align two allies first' : '';
  return {title:powerNames[id],reason,lines:[
    'Victoria · level '+hero.level+' · '+hero.xp+' XP · unlock level '+level,
    effects[id],
    ...(world.council?.war?['Any active power also restores full damage for unsupported rooks and Victoria.']:[]),
    cost+' Crown + 1 order · lasts '+duration+' rounds · cooldown '+cooldown+' rounds from casting',
    'Queue before attacks or construction, then commit. Enemy kills within 5 squares earn XP. Levels 2–5 need 40 / 100 / 180 / 280 XP.',
  ]};
}

export function recruitCard(world:WorldState, kind:RecruitableUnitKind, staged:readonly TacticalOrder[], pawn?:string) {
  const promotion = !!pawn && kind !== 'pawn';
  const cost = promotion ? PROMOTION_COST[kind] : recruitCost(world,'victoria',kind);
  const weight = CAPACITY_WEIGHT[kind] - Number(promotion);
  const nodes = recruitNodes(world,'victoria',kind);
  const available = commandCapacity(world,'victoria') - capacityUsage(world,'victoria');
  const crowns = world.economy.crownPower.victoria - reservedCrown(world,staged);
  const reason = ownedNodeCount(world,'victoria') < nodes ? 'Hold '+nodes+' nodes to unlock'
    : crowns < cost ? 'Need '+(cost-crowns)+' more Crown'
    : weight > available ? 'Capture more nodes for army space'
    : pieceCountWithQueue(world,'victoria',kind) >= PIECE_CAP[kind] ? 'Unit limit reached'
    : promotion && world.promotions.pending.some(p=>p.pawnId===pawn) ? 'Promotion already queued' : '';
  return {title:(promotion?'Promote to ':'Recruit ')+kind,reason,lines:[
    ...(world.council?.war?[{
      pawn:'Absorbs 3 damage per hit. In a beacon zone, absorbs 5 and deals 4 extra damage.',knight:'Deals 5 extra damage, or 9 against enemies in a beacon zone.',
      bishop:'Deals 7 extra damage against rooks and royalty, or 4 against knights.',rook:'Deals 2 damage to forts within two squares. Escort with a pawn, knight or bishop for full firepower.'
    }[kind],'Victoria and rooks lose 20% damage without these escorts or an active power. Escorts shield nearby allies against 3 damage.']:[]),
    cost+' Crown · '+weight+' army space · '+nodes+' nodes · limit '+PIECE_CAP[kind],
    crowns+' spendable Crown · '+capacityUsage(world,'victoria')+'/'+commandCapacity(world,'victoria')+' army space used',
    ...(available < weight ? ['Your army needs '+(weight-available)+' more capacity. Capture a minor beacon for +2.'] : []),
    promotion ? 'Your pawn changes class at round end if still eligible.' :
      'Pay now. One recruit becomes ready per round. Open Build & deploy, choose Deploy, then tap a green square at home or beside supplied barracks. Deployment costs no order.',
    ...(world.council?.war?['Supply '+rules(world).siegeCrew+' non-royal troops for 3 damage per siege volley.']:[]),
    'Hold a minor node for +1 Crown and +2 capacity. A Crown node gives +2 Crown and +1 capacity. Kills also earn Crown.',
  ]};
}

export function supplyText(world:WorldState,id:string) {
  const rounds = world.supply.exposureRoundsByUnit[id] ?? 0;
  if (supplyStatusForUnit(world,id)==='supplied') return 'Supplied';
  return rounds >= 2 ? 'Unsupplied · −10 HP next round' : 'Cut off · '+(3-rounds)+' rounds to damage';
}

export function treasury(world:WorldState, ledger:readonly string[], staged:readonly TacticalOrder[]): GuidePage {
  const owned = Object.values(world.territory.nodes).filter(n => n.owner === 'victoria');
  const nodes = owned.filter(n=>earnsIncome(world,n.contested));
  const minor = nodes.filter(n=>n.kind==='minor').length;
  const reserved = reservedCrown(world,staged);
  const gold = world.economy.crownPower.victoria;
  return {title:'Royal treasury · '+gold+' Crown',lines:[
    ...(favour(world.council)==='Vale'?['House Vale · +2 Crown included each round']:[]),
    ...(world.council?.network?.pact==='Vale'?['Private pact · +1 Crown included each round']:[]),
    ...(world.council?.dynasty?.treaty==='Sun Coast'?['Harbour Charter · +2 Crown included each round']:[]),
    ...(world.council?.dynasty?.spouse==='Sun Coast'?['Royal fleet · +1 Crown included each round']:[]),
    'Next net income · '+projectedIncome(world,'victoria')+' Crown per round',
    ...(world.council?.war && world.difficulty!=='story'?['Stores cost 1 per 5 Crown above 30, plus 1 per 3 above 40. Round each charge up. Without an heir, lose 1 income from round 6. The first 30 Crown are protected.']:[]),
    minor+' minor × 1   /   '+(nodes.length-minor)+' Crown beacons × 2',
    ...(owned.length>nodes.length?[(owned.length-nodes.length)+' blockaded · Clear the beacon to restore income. Army space and recruitment unlocks are retained.']:[]),
    'Army '+capacityUsage(world,'victoria')+' / '+commandCapacity(world,'victoria')+' · Minor beacons add 2 spaces, Crown beacons add 1. Reserves count too.',
    'Battle rewards · '+Object.entries(KILL_REWARD).filter(([,n])=>n).map(([kind,n])=>kind+' +'+n).join(', ')+'. Positional kills earn 25% extra, rounded down.',
    'Last resolution · '+(ledger.join(' · ') || 'No change'),
    ...world.production.queues.victoria.filter(q=>q.queuedRound===world.turn.round).map(q=>'Paid for '+q.unitKind+' · −'+q.cost+' Crown'),
    (gold-reserved)+' available · '+reserved+' reserved for powers, care and ransom',
    'Tap a recruit below to buy. Commit, then use Build & deploy → Deploy on a green home or barracks tile.',
  ]};
}

export interface GuidePage {
  title:string;
  lines:string[];
  reason?:string;
  required?:boolean;
  story?:boolean;
  leadAction?:boolean;
  leadCount?:number;
  actions?:{label:string; run:()=>void}[];
}

export function showGuide(page:GuidePage) {
  const panel = document.createElement('dialog');
  panel.setAttribute('aria-label',page.title);
  panel.className = page.story ? 'field-guide story-panel' : 'field-guide';
  const add = (tag:string, text:string) => {
    const item = document.createElement(tag);
    item.textContent = text;
    panel.append(item);
    return item;
  };
  const close = add('button','Close');
  close.className = 'dismiss';
  if (page.required) {
    close.hidden=true;
    panel.oncancel=event=>event.preventDefault();
  }
  close.onclick = () => panel.close();
  const heading=add('h2',page.title);
  let lead=heading;
  for (const line of page.lines) add('p',line);
  if (page.reason) add('strong',page.reason);
  else for (const action of page.actions ?? []) {
    const button = add('button',action.label);
    if(page.leadAction && page.actions!.indexOf(action)<(page.leadCount??1)) {button.classList.add("lead-action");lead.after(button);lead=button;}
    button.onclick = () => { panel.close(); action.run(); };
  }
  panel.onclose = () => { fieldAudio.speakers.release(panel); panel.remove(); };
  document.body.append(panel);
  panel.showModal();
  if (page.story) fieldAudio.speakers.dock();
}
