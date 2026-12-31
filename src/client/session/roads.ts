import {arm} from '../../sim/war';
import {regular,service} from '../../sim/brotherhood';
import {refreshAllIntelligence} from '../../sim/intelligence';
import {placeUnit} from '../../sim/world';
import {blockedGround} from '../../sim/terrain';
import {tileId} from '../../sim/board-topology';
import type {WorldState} from '../../sim/types';
import type {Campaign} from './campaign';
import {identity} from './company';
import {kingdoms,route} from './overworld';

export const tales=[
  {name:'The missing post',hook:'A barefoot postmistress holds out a scorched envelope. “The prince rode east. Someone is still answering his letters.”',
   goal:'Hold a minor beacon with no soldiers awaiting rescue or ransom at dusk.',site:'The dead letter oak',secret:'Under the bark, five royal seals. One has been pressed into wax with a left thumb. Your brother lost his left thumb as a boy.',
   close:'The postmistress finds the forger’s hand on a second order. She sends a warning east.'},
  {name:'A hammer for two',hook:'Two brothers forged the chain across the pass. One sold the key to the King. The other wants one night to make a second.',
   goal:'Hold the northern Crown beacon at dusk.',site:'The blue forge',secret:'The fire is cold. Under the anvil lies a mould of the prince’s signet, wrapped in a child’s woollen glove.',
   close:'The second key turns. The smith takes his brother home in silence.'},
  {name:'The fifth bell',hook:'A voice calls through a drain. “Four bells for the prisoners. A fifth if you mean to come back for us.”',
   goal:'Hold both Crown beacons at the same dusk.',site:'The drowned chapel',secret:'A chain vanishes into a black well. On the bottom link your brother has scratched the words “I stayed for the others.”',
   close:'At the fifth bell the cells open from the inside. Your brother is the last man out.'},
  {name:'The widow’s manifest',hook:'The harbourmaster’s widow shows you a list of empty grain ships. “Listen to the holds, Majesty. Empty ships do not sing.”',
   goal:'Hold two minor beacons at dusk.',site:'The salt vault',secret:'A wall of white salt hides a red ledger. The ships carried prisoners, paid for with coins from the royal mint.',
   close:'A hundred voices break into song as the hatches lift. The widow hears her husband.'},
  {name:'The beekeeper’s truce',hook:'An old woman has tied white ribbons to her hives. “A child follows each ribbon. Keep the western road open until the last is home.”',
   goal:'Hold two western minor beacons at dusk.',site:'The orchard beneath the hill',secret:'Bees hum over rows of tiny abandoned shoes. A tunnel runs east, lined with blankets still warm from the children.',
   close:'The beekeeper counts every child twice. Then she ties the last white ribbon around your wrist.'},
] as const;
export interface Road {
  from:number;step:number;escort?:boolean;scouted?:boolean;found?:boolean;ambush?:boolean;log:string[];
}
export function depart(run:Campaign):Campaign {
  if(run.road||run.world.council?.history.some(e=>e.chapter===run.chapter&&e.round===0)) return run;
  return {...run,road:{from:route(run).at(-2)?.id??0,step:0,log:[]}};
}
export function questText(w:WorldState) {
  const q=w.council?.quest;
  if(!q) return [];
  const t=tales[q.id]!;
  return [t.name+' · '+(q.status==='open'?t.goal+' Reward · 4 Crown and 10 morale.':q.status==='fulfilled'?t.close:'The army moved on before the promise was kept.')];
}
function spirit(w:WorldState,amount:number) {
  const records={...w.brotherhood!.records};
  for(const u of Object.values(w.units)) if(regular(u)) {
    const s=service(w,u.id);
    records[u.id]={...s,morale:Math.max(1,Math.min(100,(s.morale??65)+amount))};
  }
  return {...w,brotherhood:{...w.brotherhood!,records}};
}
export function resolveQuest(w:WorldState,win:boolean):WorldState {
  const c=w.council,q=c?.quest;
  if(!c||!q||q.status!=='open'||(w.match.status!=='active'&&!win)) return w;
  const held=Object.values(w.territory.nodes).filter(n=>n.owner==='victoria'&&!n.contested);
  const minor=held.filter(n=>n.kind==='minor'),crown=held.filter(n=>n.kind==='crown');
  const complete=[minor.length>0&&!Object.keys(w.brotherhood?.down??{}).length,crown.some(n=>n.center.y<16),crown.length>=2,minor.length>=2,minor.filter(n=>n.center.x<16).length>=2][q.id];
  if(!complete&&!win) return w;
  const t=tales[q.id]!;
  const event={chapter:q.id,round:Math.max(1,w.turn.round-1),title:t.name,ruling:complete?'Promise kept':'Promise broken',outcome:complete?t.close:'The banners moved on.'};
  const field=complete?spirit(w,10):w;
  return {...field,council:{...c,quest:{...q,status:complete?'fulfilled':'missed'},history:[event,...c.history]},
    economy:{crownPower:{...w.economy.crownPower,victoria:w.economy.crownPower.victoria+(complete?4:0)}}};
}
interface Choice {
  label:string;effect:string;money?:number;morale?:number;enemy?:number;quest?:boolean;
  escort?:boolean;scout?:boolean;found?:boolean;ambush?:boolean;heal?:boolean;
}
export function encounter(run:Campaign) {
  const road=run.road!,t=tales[run.chapter]!,w=run.world;
  const hostile=route(run).at(-1)?.via==='war'||run.chapter===2;
  const tactics:Choice[]=[
    {label:'Ring the post bell',effect:'Warn the village. +6 morale, but the watch needs 1 Crown.',money:-1,morale:6},
    {label:'Drop the chain',effect:'Block the pass. Both armies lose 2 Crown in stores.',money:-2,enemy:-2},
    {label:'Free the prisoners',effect:'Release the captives under fire. +16 morale. A knight follows.',morale:16,ambush:true},
    {label:'Signal the fleet',effect:'Pay 2 Crown for a naval diversion. Shadow loses 4 Crown.',money:-2,enemy:-4},
    {label:'Follow the bees',effect:'Leave supplies behind to slip into a hidden orchard. −5 morale.',morale:-5,scout:true},
  ];
  const caravan=[
    'A woman with a canvas bag of undelivered letters grips the reins.',
    'A runner drags his sled over bare stone. Black dust rises from the sacks.',
    'An undertaker knocks on the nearest coffin. Someone knocks back.',
    'A sailor offers you a lemon. Inside the rind is a map of the blockade.',
    'The carts smell of clover. Every barrel bears the stamp of the abbey.',
  ][run.chapter]!;
  const guard=Object.values(w.units).filter(regular).sort((a,b)=>w.military[b.id]!.kills-w.military[a.id]!.kills)[0];
  const name=guard?identity(guard.id).name:'Victoria';
  const injury=Object.values(w.units).find(u=>regular(u)&&service(w,u.id).wound);
  const scene=(title:string,text:string,art:number,...choices:Choice[])=>({title,text,art,choices});
  switch(road.step) {
    case 0:{
      const kept=w.council!.history.filter(e=>e.ruling==='Promise kept').length;
      const prior=kept?'Word of your deeds has travelled ahead. ':'';
      return scene(t.name,prior+t.hook,0,
      {label:'Give your word',effect:t.goal+' Earn 4 Crown and 10 morale. A guide reveals a hidden trail.',quest:true,scout:true},
      {label:'Keep marching',effect:'Take 3 Crown and save your strength. +5 morale.',money:3,morale:5});
    }
    case 1:return scene(['The last mail coach','The charcoal sleds','The coffin train','A cargo of lemons','The honey wagons'][run.chapter]!,
      caravan+' “Guard us past the bend and I’ll pay five crowns on arrival.”',1,
      {label:'Escort the wagons',effect:'Pay 1 Crown. Earn 5 at the gate if the wagons survive.',escort:true,money:-1},
      ...(!road.scouted?[{label:'Buy a trail map',effect:'Pay 2 Crown to spot the ambush and reveal a secret path.',money:-2,scout:true}]:[]),
      ...(injury?[{label:'Hire a surgeon',effect:'Pay 3 Crown to heal '+identity(injury.id).name+'’s wound.',money:-3,heal:true}]:[]),
      {label:'Share supper',effect:'Rest beside the fire. +8 morale.',morale:8});
    case 2:return scene(hostile?'The black pennant':['A broken wheel','The chain at dusk','The shuttered gate','Smoke on the water','A ribbon cut'][run.chapter]!,
      name+(road.scouted?' points to the ridge. “Three bows behind the stones. We can circle them.”':' hears a bowstring snap. “Shields up! They’re behind us!”')+(hostile?' The King has sent mounted hunters.':''),2,
      ...(road.scouted?[{label:'Flank the archers',effect:'The scouts turn the trap. Lose 4 morale. Shadow loses 3 Crown.',enemy:-3,morale:-4}]:[]),
      {label:'Hold the line',effect:'Keep the road. Lose '+(hostile?14:8)+' morale. A '+(hostile?'knight':'pawn')+' pursues you into battle.',morale:hostile?-14:-8,ambush:true},
      tactics[run.chapter]!,
      {label:'Buy a truce',effect:'Pay 3 Crown. Everyone crosses safely.',money:-3},
      ...(road.escort?[{label:'Abandon the carts',effect:'The raiders take the wagons. Lose the fee and 10 morale.',escort:false,morale:-10}]:[]));
    case 3:return scene(t.site,t.secret,3,
      {label:'Search the ruins',effect:'Recover 3 Crown and record the discovery.',money:3,found:true},
      {label:'Light a vigil',effect:'Restore 15 morale and record the discovery.',morale:15,found:true});
    default:return scene('The gates of '+kingdoms[run.chapter],(road.escort?'The merchant counts out five crowns. ':'')+(road.ambush?'A rider follows your tracks. ':'')+(questText(w)[0]??'The company forms up beneath your standard.'),0,
      {label:'Enter battle',effect:'Muster with '+(w.economy.crownPower.victoria+(road.escort?5:0))+' Crown.',money:road.escort?5:0});
  }
}
export function advance(run:Campaign,step:number,index:number):Campaign|null {
  const road=run.road;
  if(!road||road.step!==step) return null;
  const scene=encounter(run),choice=scene.choices[index];
  if(!choice) return null;
  const power=run.world.economy.crownPower;
  const victoria=power.victoria+(choice.money??0);
  if(victoria<0) return null;
  const c=run.world.council!;
  const event={chapter:run.chapter,round:0,title:scene.title,ruling:choice.label,outcome:(step===3?scene.text+' ':'')+choice.effect};
  const next={...road,step:step+1,log:[...road.log,scene.title+' · '+choice.label]};
  if(choice.escort!==undefined) next.escort=choice.escort;
  if(choice.scout) next.scouted=true;
  if(choice.found) next.found=true;
  if(choice.ambush) next.ambush=true;
  if(next.step===3&&!next.scouted) next.step=4;
  let world:WorldState={...spirit(run.world,choice.morale??0),economy:{crownPower:{victoria,obsidian:Math.max(0,power.obsidian+(choice.enemy??0))}},
    council:{...c,history:[event,...c.history],...(choice.quest?{quest:{id:run.chapter,status:'open'}}:{})}};
  if(choice.heal) {
    const injured=Object.values(world.units).find(u=>regular(u)&&service(world,u.id).wound);
    if(injured) delete world.brotherhood!.records[injured.id]!.wound;
  }
  if(choice.ambush) {
    const cell=[14,17,13,18,15,16].map(y=>({x:22,y})).find(p=>!world.occupancy[tileId(p)]&&!blockedGround(world,p))!;
    world=refreshAllIntelligence(placeUnit(world,{id:'obsidian-ambush-'+run.chapter,kind:run.chapter===2||route(run).at(-1)?.via==='war'?'knight':'pawn',faction:'obsidian',position:cell}));
  }
  if(step<4) return {...run,world,road:next};
  world=refreshAllIntelligence(arm(world,route(run).at(-1)?.via==='war'));
  const company={...run.company};
  for(const u of Object.values(world.units)) {
    const s=company[u.id];
    if(!regular(u)||!s) continue;
    const memory=kingdoms[run.chapter]+' · '+(next.escort?'We got the wagons through. ':next.ambush?'We held the road under fire. ':'We slipped through the pass. ')+(next.found?'I saw '+tales[run.chapter]!.site+'.':'');
    company[u.id]={...s,memories:[...s.memories,memory.trim()].slice(-12)};
  }
  const {road:finished,...rest}=run;
  return {...rest,world,start:world,company,openingCompany:company};
}

export function roadEpilogue(w:WorldState) {
  const history=w.council?.history??[];
  const kept=history.filter(e=>e.ruling==='Promise kept').length;
  const found=history.filter(e=>e.round===0&&tales.some(t=>t.site===e.title)).length;
  if(!found&&!kept) return [];
  return ['Royal journal · '+kept+' promises kept · '+found+' hidden places',
    ...(found>=3?['The forged seal · At the hearing, Victoria lays the evidence beside her brother’s hand. The councillors who signed his death warrant stand trial at dawn.']:[]),
    ...(kept>=3?['The road home · From the harbour to the high pass, the people light their windows for the returning company.']:[])];
}
