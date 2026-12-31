import {decree,succession,type Dynasty,type Edict} from './dynasty';
import {intrigue,network,rememberVote,recall,web,type Move,type Network} from './intrigue';
import type {WorldState} from './types';

export const houses=['Ashford','Vale','Mere','Vesper'] as const;
export type House=typeof houses[number];
export const advisers={
  Ashford:['Lord Garrick','High Marshal','My sons sleep against the gate. I ask no other family to go first.','+2 direct damage','−2 direct damage'],
  Vale:['Lady Iona','Chancellor','A crown spent twice buys you a mutiny. Let me see the books.','+2 Crown per round','Shadow earns +2 Crown per round'],
  Mere:['Abbess Elin','Keeper of Mercy','Every soldier has a name. I know the ones you leave behind.','+5 morale per round','−5 morale per round'],
  Vesper:['Silas Vane','Master of Whispers','The seal is real. The hand beneath it belongs to a dead man.','Scouts reveal clear ground within 3 of troops','Shadow scouts gain the same sight'],
} as const;
export interface Writ {
  house:House; label:string; crown?:number; spirit?:number; enemy?:number;
}
interface Petition {id:string; title:string; text:string; choices:Writ[]}
interface Decision {chapter:number; round:number; title:string; ruling:string; outcome:string}
export interface Council {
  war?:import('./war').War;
  quest?:{id:number;status:'open'|'fulfilled'|'missed'};
  dynasty?:Dynasty; network?:Network;
  chapter:number; loyalty:Record<House,number>; history:Decision[];
  resolved:string[]; next:number; plot?:House; favour?:House;
}
export function convene(chapter:number,prior?:Council):Council {
  return {chapter,dynasty:succession(chapter,prior?.dynasty),network:network(chapter,prior?.network),loyalty:prior?.loyalty??{Ashford:50,Vale:50,Mere:50,Vesper:50},
    history:prior?.history??[],resolved:[],next:1,...(prior?.plot?{plot:prior.plot}:{})};
}
const petition=(id:string,title:string,text:string,...choices:Writ[]):Petition=>({id,title,text,choices});
const writ=(house:House,label:string,crown=0,spirit=0,enemy=0):Writ=>({house,label,crown,spirit,enemy});
const docket=[
  [
    petition('grain','The last grain carts','The western mills have burned. Garrick wants the flour for the garrison. Iona has a buyer across the river. Elin has a line of hungry children.',
      writ('Ashford','Feed the garrison',-2,15),writ('Vale','Auction the grain',6,-8),writ('Mere','Open the kitchens',-3,20)),
    petition('seal','A second royal seal','Two orders bear your seal. One abandons the western gate. Silas offers to send the forger back with a third.',
      writ('Vesper','Plant a false retreat',-2,0,-5),writ('Ashford','Arrest both couriers',3,-6),writ('Mere','Hear their testimony',0,8)),
    petition('pay','The empty pay chest','A captain has paid the widows with soldiers’ wages. The watch will walk at sunset.',
      writ('Mere','Pay both from the treasury',-4,24),writ('Vale','Sell the captain’s estate',5,-5),writ('Vesper','Trace the missing coin',0,0,-3)),
  ],[
    petition('ferry','The ferryman’s daughter','A girl has mapped the shallows in charcoal. The ferrymen want a charter before they let her guide us.',
      writ('Vesper','Buy the secret route',-2,6,-3),writ('Vale','Grant a toll monopoly',7,-10),writ('Ashford','Put soldiers on the oars',0,7)),
    petition('bells','The drowned bells','The abbey bells lie beneath the crossing. A founder offers to cast them into spearheads.',
      writ('Ashford','Arm the river watch',-2,16),writ('Mere','Raise the bells for the dead',0,10),writ('Vale','Sell the bronze',6,-8)),
    petition('ledger','Names in invisible ink','Firelight reveals a list of informants between the accounts. One is a child in the royal kitchens.',
      writ('Vesper','Turn the informants',-2,0,-6),writ('Mere','Offer sanctuary',-1,14),writ('Vale','Seize the hidden accounts',4,-4)),
  ],[
    petition('heir','The price of a prince','The Shadow King offers proof your brother lives. He demands enough silver to provision his army.',
      writ('Mere','Pay for the letter',-3,20,3),writ('Vesper','Follow the messenger',0,0,-4),writ('Ashford','Read the threat to the ranks',0,9)),
    petition('succession','The empty chair','A succession pact would give the merchant guilds a vote if you fall. Garrick calls it treason.',
      writ('Vale','Sign the charter',8,-10),writ('Ashford','Renew the military oath',-2,18),writ('Vesper','Find the other signatories',0,5,-2)),
    petition('keys','Keys to the black gate','The servants will open the gate if their families can leave. The vanguard is already at the wall.',
      writ('Mere','Escort the families',-3,24),writ('Ashford','Sound the advance',0,9),writ('Vesper','Smuggle out the keys',-1,0,-5)),
  ],[
    petition('pilots','The blind channel','The harbour pilots know a passage below the chains. Their families are still aboard the grain ships.',
      writ('Vale','Buy the charts',-2,5,-3),writ('Mere','Escort the grain ships',-3,20),writ('Ashford','Press the pilots',4,-10)),
    petition('lights','The false lighthouse','A second light draws our convoy onto the rocks. A boy has seen who tends the lamp.',
      writ('Vesper','Turn the light against them',0,0,-4),writ('Mere','Send the lifeboats',-2,15),writ('Vale','Salvage the wreck',5,-5)),
  ],[
    petition('grove','The last orchard','The abbey shelters a hundred families. The shortest road to safety runs through their winter stores.',
      writ('Mere','Feed the families',-3,20),writ('Ashford','Cut a road',3,-5),writ('Vesper','Hide the trail',0,3,-3)),
    petition('bells','A bell in the mist','The bell rings once for each cart that leaves. Enemy scouts have begun counting.',
      writ('Ashford','Send a false convoy',-1,5,-4),writ('Mere','Keep the bells ringing',0,12),writ('Vale','Melt the bronze',6,-9)),
  ],
];
const captive=petition('captives','A ring in the ransom bag','A prisoner’s signet arrives sewn into a purse. The gaoler demands a public pledge before the next exchange.',
  writ('Mere','Endow the ransom fund',4,5),writ('Vesper','Mark the silver',0,0,-4),writ('Ashford','Swear to break the gates',0,12));
const mourning=petition('mourning','An empty place at supper','The company has left a chair for the dead. The steward asks whether to strike their names from the pay roll.',
  writ('Mere','Pay the families',-3,22),writ('Ashford','Carry their colours',0,10),writ('Vale','Return the wages to stores',4,-6));
const plots:Record<House,[House,string,string,string,string]>={
  Ashford:['Vesper','Steel without an edge','The armourers have blunted every third blade. Garrick offers to name the guilty if you pardon the apprentices.','Pardon the apprentices','Send Silas into the forge'],
  Vale:['Mere','The double tithe','A second ledger shows your taxes paying Shadow mercenaries. Iona says the guild has her son.','Buy the boy’s freedom','Hide the boy in the abbey'],
  Mere:['Ashford','The bells fall silent','Elin has ordered the chapels shut until the army returns its stolen winter stores. The wounded wait outside.','Replace the stolen grain','Break the chapel locks'],
  Vesper:['Vale','A raven at the window','Your scouts found a miniature map sewn into a dead bird. Silas insists a second map can lead the King into a trap.','Fund the false trail','Buy the royal cipher back'],
};
export function audience(w:WorldState):Petition|undefined {
  const c=w.council;
  if(!c || w.turn.round<c.next || w.match.status!=='active') return;
  if(c.plot) {
    const h=c.plot;
    const [rival,title,text,peace,force]=plots[h];
    return petition('plot-'+h+'-'+c.history.length,title,text,
      writ(h,peace,-3,10),writ(rival,force,0,-5,-4));
  }
  if(!c.resolved.includes('captives') && Object.values(w.brotherhood?.down??{}).some(d=>d.camp)) return captive;
  if(!c.resolved.includes('mourning') && Object.values(w.brotherhood?.records??{}).some(s=>s.guilt)) return mourning;
  return docket[c.chapter]?.find(p=>!c.resolved.includes(p.id));
}
export function ruling(c:Council,p:Petition,choice:Writ) {
  const loyalty={...c.loyalty};
  for(const option of p.choices) {
    const h=option.house;
    loyalty[h]=Math.max(0,Math.min(100,loyalty[h]+(h===choice.house?20:-15)));
  }
  if(c.plot) loyalty[c.plot]=choice.house===c.plot?55:35;
  // Only one conspiracy can act at a time. Dissidents with lower loyalty move first.
  const plot=houses.filter(h=>loyalty[h]<=25).sort((a,b)=>loyalty[a]-loyalty[b])[0];
  const changes=houses.filter(h=>loyalty[h]!==c.loyalty[h]).map(h=>h+' '+c.loyalty[h]+' → '+loyalty[h]);
  return {loyalty,plot,changes};
}
export function terms(choice:Writ,enemyFunds:number) {
  const signed=(v:number)=>v>0?'+'+v:String(v);
  return [[choice.crown,'Crown'],[choice.spirit,'troop morale'],[Math.max(-enemyFunds,choice.enemy??0),'Shadow Crown']]
    .filter(([v])=>v).map(([v,label])=>signed(Number(v))+' '+label).join(' · ');
}
export type Seal=Edict|Move|{petition:string;house:House}|{invoke:House};
export function seal(w:WorldState,action:Seal):WorldState|null {
  const c=w.council;
  if(!c || w.turn.phase!=='victoria_command' || w.match.status!=='active') return null;
  if('edict' in action) return decree(w,action);
  if('scheme' in action) return intrigue(w,action);
  const stamp={round:w.turn.round,chapter:c.chapter};
  if('invoke' in action) {
    const h=action.invoke;
    if(web(c).silenced===h||!houses.includes(h)||c.loyalty[h]<70||c.favour) return null;
    const record={...stamp,title:'House '+h,ruling:'Oath of service',outcome:advisers[h][3]};
    return {...w,council:{...c,favour:h,network:recall(web(c),h,6,'You trusted me with the public oath.'),history:[record,...c.history]}};
  }
  const p=audience(w);
  const choice=p?.choices.find(o=>o.house===action.house);
  if(!p||!choice||p.id!==action.petition) return null;
  const power=w.economy.crownPower;
  const victoria=power.victoria+(choice.crown??0);
  if(victoria<0) return null;
  const {loyalty,plot,changes}=ruling(c,p,choice);
  const record={...stamp,title:p.title,ruling:choice.label,outcome:[terms(choice,power.obsidian),...changes].join(' · ')};
  const council:Council={...c,network:rememberVote(c,p.choices.map(o=>o.house),choice.house,p.title),loyalty,next:w.turn.round+2,resolved:[...c.resolved,p.id],history:[record,...c.history]};
  delete council.plot;
  if(plot) council.plot=plot;
  const records={...w.brotherhood?.records};
  if(choice.spirit) for(const u of Object.values(w.units)) {
    if(u.faction!=='victoria'||u.kind==='king'||u.kind==='queen') continue;
    const s=records[u.id]??{};
    const morale=Math.min(100,Math.max(s.warned?0:1,(s.morale??65)+choice.spirit));
    records[u.id]={...s,morale};
    if(morale>0) delete records[u.id]!.warned;
  }
  return {...w,council,economy:{crownPower:{victoria,obsidian:Math.max(0,power.obsidian+(choice.enemy??0))}},
    ...(w.brotherhood?{brotherhood:{...w.brotherhood,records}}:{})};
}
