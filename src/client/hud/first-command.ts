import type {Coord,WorldState} from '../../sim/types';
import {placeUnit} from '../../sim/world';
import {refreshAllIntelligence} from '../../sim/intelligence';
import {canUnitAttackTarget} from '../../sim/combat';
import {targetIsObserved} from '../../sim/knowledge-legality';
import {legalDeploymentCells} from '../../sim/deployment';
import {deriveFactionSupply,supplyStatusForUnit} from '../../sim/supply';
import {legalDestinationsForUnit} from '../input/legal-destinations';
import {legalStrategicTargets} from '../input/strategic-targeting';
import type {BattlefieldSceneController} from '../phaser/battlefield-scene';
import {wonChapter} from '../session/campaign';
import {standard,preferences} from './standard';
import {fieldAudio} from '../render/field-audio';

export let practising=false;
export function beginPractice(){practising=true}

export function counsel(w:WorldState,queued:number){
  const ready=w.production.ready.victoria[0];
  const supply=deriveFactionSupply(w,'victoria');
  const risk=Object.values(w.units).find(u=>u.faction==='victoria'&&['strained','attrition'].includes(supplyStatusForUnit(w,u.id,supply)));
  if(risk)return 'Supply warning · '+risk.kind+' at '+square(risk.position)+' risks losing 10 HP. Reconnect friendly tiles or withdraw.';
  if(ready)return 'Your '+ready.unitKind+' is ready. Choose Build & deploy → Deploy, then an empty friendly square.';
  if(queued>=w.turn.royalCommandsRemaining.victoria)return 'Orders full. Review the sequence or undo the last order before committing.';
  if(Object.values(w.territory.nodes).some(n=>n.owner==='victoria'&&n.contested))return 'A beacon is contested. Bring support and drive the enemy away before dusk.';
  if(w.production.queues.victoria.length)return 'Recruitment is paid. Commit the round, then check Build & deploy for reinforcements.';
  if(queued)return 'Review orders to check the sequence. Commit round lets the Shadow King respond.';
  if(!w.economy.crownPower.victoria)return 'Treasury empty. Hold a minor beacon for +1 Crown or a Crown beacon for +2. Kills also pay.';
  if(w.turn.round===1)return 'Choose Victoria below to move. Build & deploy → Annex extends your frontier. Commit round resolves both.';
  return 'Select a soldier to see moves and attacks. Treasury explains income and what your orders will cost.';
}

const queen='victoria-queen',foe='training-raider';
const square=(p:Coord)=>'C'+(p.x+1)+' · R'+(p.y+1);
type Hooks={select:(id:string)=>void;recruit:()=>void;deploy:(p:Coord)=>void;power:()=>void;commit:()=>void};
type Step={title:string;tip:string;label:string;at?:Coord;act:()=>boolean;wrong?:[string,string]};
export function lessons(c:BattlefieldSceneController,h:Hooks){
  const r=c.runtime,o=r.commands;
  const count=()=>o.peekTactical().length;
  const queue=(action:()=>void)=>{
    const n=count();action();return count()===n+1;
  };
  const match=(p:Coord)=>(a:Coord)=>a.x===p.x&&a.y===p.y;
  const select=(tip:string):Step=>({title:'Command Victoria',tip,label:'Select Victoria',at:c.world.units[queen]!.position,act:()=>{h.select(queen);return true}});
  const move=(x:number,y:number,tip:string):Step=>({title:'March',tip,label:'Move to '+square({x,y}),at:{x,y},
    act:()=>legalDestinationsForUnit(c.world,queen).some(match({x,y}))&&queue(()=>o.move(c.world,queen,{x,y}))});
  const annex=(x:number,tip:string):Step=>({title:'Extend the frontier',tip,label:'Annex '+square({x,y:15}),at:{x,y:15},
    act:()=>legalStrategicTargets(c.world,'victoria','annex_tile').some(match({x,y:15}))&&queue(()=>o.annexTile(c.world,'victoria',{x,y:15}))});
  const commit=(tip:string):Step=>({title:'Resolve orders',tip,label:'Commit round',act:()=>{
    const before=c.world.turn.round;h.commit();return c.world.turn.round===before+1;
  }});
  return [
    ()=>select('Practice only. Your campaign is safe. Tap the gold ring or the command below. In battle you can also choose her in Orders.'),
    ()=>move(10,12,'Highlighted squares show legal moves. Queue a diagonal march towards the beacon. Victoria moves when you commit.'),
    ()=>annex(8,'A march can leave gaps. Use Orders → Build & deploy → Annex to claim a neighbouring square for your supply line.'),
    ()=>commit('Two orders queued. You can leave slots unused. Watch Victoria move and the Shadow King respond.'),
    ():Step=>({title:'A new recruit',tip:'Orders → Recruit pawn costs 10 Crown immediately. The pawn trains until the next round. Your last coin will go to the army.',label:'Recruit pawn · 10 Crown',
      act:()=>{h.recruit();return !!c.world.production.queues.victoria.length}}),
    ()=>select('The pawn is training. Victoria is still yours to command. Find her again to cover the beacon.'),
    ()=>move(12,14,'Take position beside the beacon. She can guard the approach while you connect it to home.'),
    ()=>annex(9,'Keep the red path unbroken. An isolated soldier starts losing 10 HP on the third round without supply.'),
    ()=>commit('Check your treasury above. Buying a recruit costs Crown, while moving and annexing use orders.'),
    ():Step=>{
      const ready=c.world.production.ready.victoria[0];
      const p=ready&&legalDeploymentCells(c.world,'victoria',ready.id)[0];
      return {title:'Reinforcements ready',tip:'Orders → Build & deploy → Deploy puts your trained pawn on an empty legal square immediately.',label:'Deploy pawn',...(p?{at:p}:{}),
        act:()=>{if(!ready||!p)return false;h.deploy(p);return !!c.world.units['unit:'+ready.id]}};
    },
    ()=>annex(10,'Your pawn guards the rear. Extend the path one more square. In a real battle, watch for flanking attacks.'),
    ()=>commit('The next square must touch your territory. Resolve this claim before extending the line again.'),
    ():Step=>({title:'An empty treasury',tip:'You spent all 10 Crown. Which action will bring in regular income?',label:'Hold a beacon',wrong:['Pass a round','Time alone earns nothing here. A held minor beacon pays 1 Crown per round.'],act:()=>true}),
    ()=>annex(11,'One square short. Link the approach before taking the beacon. A broken line can strand your queen.'),
    ()=>commit('Check the red path as the round resolves. In battle, use Orders → Treasury to inspect income.'),
    ()=>annex(12,'Claim the minor beacon. Hold it uncontested at dusk to win the Western March and earn your first Crown.'),
    ()=>commit('Watch the Crown counter. A minor beacon grants +1 income and +2 army capacity. A Crown beacon gives +2 income and +1 capacity.'),
    ():Step=>({title:'Beacon secured',tip:'You earned '+c.world.economy.crownPower.victoria+' Crown. Try one combat drill against a practice raider before returning to court.',label:'Begin combat drill',
      act:()=>{
        if(!wonChapter(0,c.world)||c.world.occupancy['13,14'])return false;
        r.world=refreshAllIntelligence(placeUnit(c.world,{id:foe,kind:'pawn',faction:'obsidian',position:{x:13,y:14}}));
        return true;
      }}),
    ():Step=>({title:'Royal Decree',tip:'Orders → Royal Decree boosts damage by 15% within four squares for three rounds. Queue it before attacking. It costs one Crown and one order.',label:'Queue Royal Decree',
      act:()=>c.world.economy.crownPower.victoria>=1&&queue(h.power)}),
    ()=>select('The decree is queued. Select Victoria again. In battle, Orders lists the enemies she can strike.'),
    ():Step=>({title:'Defend the beacon',tip:'The raider has '+c.world.combat[foe]!.health+' HP. Tap the marked enemy to queue your strike.',at:c.world.units[foe]!.position,label:'Attack raider',
      act:()=>targetIsObserved(c.world,'victoria',foe)&&canUnitAttackTarget(c.world,queen,foe)&&queue(()=>o.attack(c.world,queen,foe))}),
    ()=>commit('Resolve the decree and the attack together. The six-round cooldown starts this round.'),
  ];
}

export function coach(c:BattlefieldSceneController,h:Hooks,centre:(p:Coord)=>void,project:(p:Coord)=>Coord){
  const steps=lessons(c,h);
  const panel=document.createElement('dialog');
  panel.className='command-school';
  panel.setAttribute('aria-label','The Queen’s First Command');
  panel.innerHTML=`<header><button class="exit">Exit</button><b></b><button class="settings">Settings</button></header>
    <button class="pin" aria-label="Marked square"></button>
    <section><div aria-live="polite"><strong></strong> <span></span></div><button class="other"></button><button class="issue"></button></section>`;
  const el=(s:string)=>panel.querySelector<HTMLElement>(s)!;
  const pin=el('.pin'),primary=el('.issue') as HTMLButtonElement,other=el('.other');
  let i=0,current:Step|undefined,width=0,height=0,waiting=false;
  const leave=()=>location.reload();
  el('.exit').onclick=leave;
  panel.oncancel=e=>{e.preventDefault();leave()};
  el('.settings').onclick=()=>standard(k=>{if(k==='mute'&&fieldAudio.enabled===preferences.mute)fieldAudio.toggle()});
  function focus(){
    width=innerWidth;height=innerHeight;
    if(!current?.at||width<height)return;
    centre(current.at);
    const p=project(current.at);
    pin.style.left=p.x+'px';pin.style.top=p.y+'px';
  }
  function show(){
    waiting=false;
    current=steps[i]?.();
    const w=c.world;
    el('b').textContent=(current?'Lesson '+(i+1)+' / '+steps.length:'First command complete')+' · '+w.economy.crownPower.victoria+' Crown · '+c.runtime.commands.peekTactical().length+' queued';
    pin.hidden=!current?.at;
    other.hidden=!current?.wrong;
    primary.disabled=false;
    if(current){
      el('strong').textContent=current.title+' ·';
      el('span').textContent=current.tip;
      primary.textContent=current.label;
      pin.setAttribute('aria-label',current.label+' on board');
      if(current.wrong)other.textContent=current.wrong[0];
      focus();
    }else{
      el('strong').textContent='Your first victory ·';
      el('span').textContent='Raider down to '+(w.combat[foe]?.health??0)+' HP. Open Royal campaign to lead your own army. Orders will offer advice as the battle changes.';
      primary.textContent='Return to title';
      try{localStorage.setItem('victoria.drill','complete')}catch{}
    }
  }
  function act(){
    if(waiting)return;
    if(!current)return leave();
    if(!current.act()){
      el('span').textContent='That order is unavailable. Exit and choose First command to restart practice.';
      return;
    }
    i++;
    if(c.playback.cue){
      waiting=true;pin.hidden=true;primary.disabled=true;
      primary.textContent='Resolving…';el('strong').textContent='';el('span').textContent='Watch the orders play out.';
    }else show();
  }
  other.onclick=()=>{if(current?.wrong)el('span').textContent=current.wrong[1]};
  primary.onclick=pin.onclick=act;
  panel.onclick=e=>{if(e.target===panel&&current?.at)el('span').textContent='Look for the gold ring or choose “'+current.label+'” below.'};
  document.body.append(panel);panel.showModal();show();
  return ()=>{
    if(waiting&&!c.playback.cue)show();
    if(!waiting&&(width!==innerWidth||height!==innerHeight))focus();
  };
}
