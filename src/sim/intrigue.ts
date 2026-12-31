import type {Council,House} from './council';
import type {WorldState} from './types';

const order:House[]=['Ashford','Vale','Mere','Vesper'];
export const names:Record<House,string>={Ashford:'Garrick',Vale:'Iona',Mere:'Elin',Vesper:'Silas'};
export const secrets:Record<House,string>={
  Ashford:'A muster roll pays six men buried last winter. Garrick signed every page.',
  Vale:'The royal mint struck a second run of coins for Iona’s private convoy.',
  Mere:'Elin hid a Shadow officer among the wounded. The man is her brother.',
  Vesper:'Silas has been selling the routes of your couriers to both sides.',
};
const letters=[
  ['The empty saddle','“At the third bell, the rider in the red cloak will not reach the western gate. Send the balance in silver.”'],
  ['Under the ferry boards','“A place at supper for our guest. A place in the river for the witness. Burn this before the crossing.”'],
  ['A seat beside the throne','“When the Queen kneels, the chair beside her must stand empty. The King will honour our bargain.”'],
  ['Salt in the ink','“Silas boards the last ship. Cut the mooring when the tide turns.”'],
  ['Among the yews','“Tell the marshal the abbey path is safe. Leave the rest to the archers.”'],
] as const;
export interface Memory {trust:number; notes:string[]}
export interface Network {
  memory:Partial<Record<House,Memory>>;
  target:House; due:number; used?:number; source?:House; proof?:boolean;
  pact?:House; agent?:House; leak?:House; silenced?:House; ending?:string; leverage?:House;
}
export type Scheme='intercept'|'trace'|'guard'|'expose'|'turn'|'blackmail'|'pact';
export type Move={scheme:Scheme;partner?:House};
export function network(chapter:number,prior?:Network):Network {
  return {target:order[chapter%4]!,due:4,memory:prior?.memory??{}};
}
export const web=(c:Council)=>c.network??network(c.chapter);
export const letter=(c:Council)=>letters[c.chapter]??letters[0];
export const trust=(n:Network,h:House)=>n.memory[h]?.trust??50;
export function recall(n:Network,h:House,delta:number,note:string):Network {
  const entry={trust:Math.max(0,Math.min(100,trust(n,h)+delta)),notes:[note,...(n.memory[h]?.notes??[])].slice(0,6)};
  const result={...n,memory:{...n.memory,[h]:entry}};
  if(entry.trust<45 && (n.pact===h || n.agent===h)) {
    if(n.pact===h) delete result.pact;
    if(n.agent===h) delete result.agent;
    result.leak=h;
    entry.notes=['I sent your marching routes to the Shadow King.',...entry.notes].slice(0,6);
  }
  return result;
}
export function rememberVote(c:Council,participants:House[],winner:House,title:string) {
  return participants.reduce((n,h)=>recall(n,h,h===winner?12:-7,
    title+' · '+(h===winner?'You took my counsel.':'You chose '+names[winner]+' over me.')),web(c));
}
export const favour=(c?:Council)=>c?.favour && c.network?.silenced!==c.favour?c.favour:undefined;
export const pactBenefits:Record<House,string>={
  Ashford:'−1 incoming direct damage',Vale:'+1 Crown per round',Mere:'+3 morale per round',Vesper:'Scout within two squares',
};
function loyaltyRisk(c:Council,h:House) {
  return (loss:number)=>c.loyalty[h]-loss<=25?' House '+h+' will conspire.':'';
}
export function operations(w:WorldState) {
  const c=w.council;
  if(!c) return [];
  const n=web(c),moves:{action:Move;label:string;cost:number;result:string}[]=[];
  const add=(scheme:Scheme,label:string,cost:number,result:string,partner?:House)=>{
    moves.push({action:partner?{scheme,partner}:{scheme},label,cost,result});
  };
  if(!n.ending) {
    if(!n.source) add('intercept','Intercept the letter',0,'Identify the handler and read the order.');
    else if(!n.proof) add('trace','Trace the seal',1,'Obtain evidence. The plot stays active.');
    else {
      const handler=n.source;
      const risk=trust(n,handler)+8<45;
      const price=loyaltyRisk(c,handler);
      add('expose','Expose the handler',0,'Stop the plot. +20 target trust. Handler loses 20 loyalty and trust.'+price(20));
      add('turn','Turn the handler',3,risk?'Stop the plot, but low trust means the agent will leak your routes to the King.':'Stop the plot. A double agent reveals enemy positions within four squares of your troops.');
      add('blackmail','Demand silence',0,'Stop the plot. Take 6 Crown. Handler loses 35 trust and 15 loyalty.'+price(15));
    }
    add('guard','Post a bodyguard',2,'Stop the plot. +15 target trust. The network escapes.');
  }
  if(!n.pact) for(const h of order) {
    if(n.leak===h || n.silenced===h || n.leverage===h || trust(n,h)<55) continue;
    add('pact','Secret pact · '+names[h],1,pactBenefits[h]+'. Ends below 45 trust.',h);
  }
  return moves;
}
function log(w:WorldState,c:Council,n:Network,ruling:string,outcome:string,round=w.turn.round):WorldState {
  const record={chapter:c.chapter,round,title:letter(c)[0],ruling,outcome};
  return {...w,council:{...c,network:n,history:[record,...c.history]}};
}
export function intrigue(w:WorldState,action:Move):WorldState|null {
  const c=w.council;
  if(!c||w.turn.phase!=='victoria_command'||w.match.status!=='active') return null;
  let n=web(c);
  const move=operations(w).find(m=>m.action.scheme===action.scheme&&m.action.partner===action.partner);
  if(!move||n.used===w.turn.round||w.economy.crownPower.victoria<move.cost) return null;
  n={...n,used:w.turn.round};
  const loyalty={...c.loyalty},target=n.target;
  const power={...w.economy.crownPower,victoria:w.economy.crownPower.victoria-move.cost};
  let outcome=move.result;
  if(action.scheme==='intercept') {
    const suspects=order.filter(h=>h!==target);
    const source=suspects.sort((a,b)=>(loyalty[a]+trust(n,a))-(loyalty[b]+trust(n,b)))[0]!;
    n.source=source;
    outcome=names[source]+' handled the order against '+names[target]+'.';
  } else if(action.scheme==='trace') {
    n.proof=true;
    outcome=secrets[n.source!];
  } else if(action.scheme==='pact') {
    n=recall(n,action.partner!,5,'We swore a private oath before dawn.');
    n.pact=action.partner!;
  } else {
    const source=n.source;
    n.ending=move.label+' · '+names[target]+' survived.';
    n=recall(n,target,action.scheme==='expose'?20:15,'You saved my life. I will not forget.');
    if(source && action.scheme==='turn') {
      n.agent=source;
      n=recall(n,source,8,'I send the King what you want him to hear.');
    }
    if(source && (action.scheme==='blackmail'||action.scheme==='expose')) {
      const coerced=action.scheme==='blackmail';
      if(coerced){power.victoria+=6;n.leverage=source;}
      loyalty[source]=Math.max(0,loyalty[source]-(coerced?15:20));
      n=recall(n,source,coerced?-35:-20,coerced?'You bought my silence with my family’s name.':'You denounced me before the whole court.');
    }
  }
  if(n.leak && !web(c).leak) outcome+=' '+names[n.leak]+' leaked your routes.';
  const next={...c,loyalty};
  const plot=order.find(h=>loyalty[h]<=25);
  if(plot && !next.plot) next.plot=plot;
  return log({...w,economy:{crownPower:power}},next,n,move.label,outcome);
}

// Resolve only after the final command window. Victory cancels the attempt.
export function nightfall(w:WorldState,round:number,victory=false):WorldState {
  const c=w.council;
  if(!c||victory||w.match.status!=='active') return w;
  const n=web(c);
  if(n.ending||round<n.due) return w;
  const h=n.target;
  const rest={...n};
  if(rest.pact===h) delete rest.pact;
  const next=recall(rest,h,-30,'You left me unguarded. My household carried me out of the fire.');
  next.silenced=h;
  next.ending=names[h]+' wounded · the household withdraws until next chapter.';
  return log(w,c,next,'The blade struck',next.ending,round);
}
