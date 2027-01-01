import type {WorldState} from '../../sim/types';
import {breaches,captain,volleyDamage} from '../../sim/war';
import {fortificationsFor} from '../../sim/fortifications';
import {claims,type Realm} from '../../sim/dynasty';
import {web} from '../../sim/intrigue';

const titles={
  atlas:'Read the map',roads:'Choose a passage',throne:'The last march',
  court:'Hear the houses',whispers:'Protect the court',embassy:'Meet the envoys',
  succession:'Secure the succession',camp:'Read the siege camp',breach:'Break the gates',finale:'Storm the throne',
};
export type Topic=keyof typeof titles;
type Page=[string,string];
const key='victoria.briefings.v1';
const seen=new Set<Topic>();
try{
  const saved=JSON.parse(localStorage.getItem(key)??'[]');
  if(Array.isArray(saved))for(const id of saved)if(Object.hasOwn(titles,id))seen.add(id);
}catch{ /* Session only. */ }
function save(){
  try{localStorage.setItem(key,JSON.stringify([...seen]))}catch{}
}
export function resetBriefings(){seen.clear();save()}
export function introduced(id:Topic){return seen.has(id)}

// Each panel owns its cursor. A redraw (e.g. selecting an envoy) refreshes the
// advice from the current world without consuming a decision or losing the page.
export function briefings(){
  const cursors=new Map<Topic,number>();
  return (host:HTMLElement,id:Topic,pages:Page[],inspect?:[string,()=>void])=>{
    const box=document.createElement('aside');
    box.className='briefing';
    box.setAttribute('aria-label',titles[id]);
    host.prepend(box);
    const draw=(i:number,focus=true)=>{
      cursors.set(id,i);
      box.replaceChildren();
      const button=(label:string,fn:()=>void)=>{
        const b=document.createElement('button');
        b.type='button';b.textContent=label;b.onclick=fn;box.append(b);return b;
      };
      const close=()=>{seen.add(id);save();draw(-1)};
      let primary:HTMLButtonElement;
      if(i<0){
        box.classList.add('folded');
        primary=button('Guide · '+titles[id],()=>draw(0));
      }else{
        box.classList.remove('folded');
        const [title,text]=pages[i]!;
        const copy=document.createElement('div');
        copy.setAttribute('aria-live','polite');
        const heading=document.createElement('strong');
        heading.textContent=(i+1)+' / '+pages.length+'   ·   '+title;
        copy.append(heading,text);box.append(copy);
        if(i)button('Back',()=>draw(i-1));
        if(i===pages.length-1){
          primary=button('Got it',close);
          if(inspect)button(inspect[0],()=>{seen.add(id);save();cursors.set(id,-1);inspect[1]()});
        }else{
          primary=button('Next tip',()=>draw(i+1));
          button('Skip guide',close);
        }
        primary.className='next-tip';
      }
      if(focus)primary.focus({preventScroll:true});
    };
    draw(cursors.get(id)??(seen.has(id)?-1:0),false);
  };
}

export function embassyTips(w:WorldState,realm:Realm):Page[]{
  const d=w.council!.dynasty!,value=d.relations[realm];
  const state=d.wars?.includes(realm)?'War has closed this embassy for the campaign. Try another envoy.':
    d.spouse===realm||d.treaty===realm||value>=65?'An alliance grants peaceful passage and 3 extra opening Crown.':
    value<20?'The map treats this border as hostile.':value<45?'The border is closed. Safe conduct costs 4 opening Crown.':'The border is open. Request passage after victory.';
  return [
    [realm+' · '+value+'/100',state+' Select a portrait to compare offers.'],
    ['Treaty or marriage','A gift costs 2 Crown for +20 relations. A treaty needs 35 relations. Marriage requires that treaty and 65 relations. Review the effect before sealing.'],
    ['One act per round',d.used===w.turn.round?'You used this round’s act. Read Succession now and return next round to decide.':'Gifts, treaties and naming an heir share one act. A proposal is safe to preview. Seal & save makes it binding.'],
  ];
}
export function successionTips(w:WorldState):Page[]{
  const c=w.council!,d=c.dynasty!,score=claims(c);
  return [
    ['Victoria '+score.royal+' · Isolde '+score.rival,d.settled??(d.rebels?'Rebellion has begun. Review the cost of amnesty.':'Vote in round '+d.due+'. '+(d.heir?'An heir is named.':'Name an heir.')+' Beat Isolde outright or name her heir at a cost of 2 Crown per round to the Shadow.')],
    ['Win support','Each house at 70 loyalty adds 5 support. Each at 25 or below gives Isolde 10. A nomination uses your diplomatic act.'],
  ];
}
export function campaignTip(w:WorldState,queued:number){
  const c=w.council;
  if(!c)return '';
  const s=c.war,d=c.dynasty,n=web(c);
  if(c.chapter===4 && s && w.difficulty!=='story')return 'Abbey evacuation · '+(s.evacuated??0)+'/5 · '+(s.evacuated?'Keep two minor beacons clear at dusk.':'Open three minor beacons together.');
  const first=queued?'Undo or commit queued orders before acting. ':'';
  if(s&&s.required>breaches(w)&&!introduced(s.required===2?'finale':'breach'))return first+'War → Siege camp · You still need '+(s.required-breaches(w))+(s.required-breaches(w)===1?' breach':' breaches')+' for a beacon victory.';
  if(!introduced('whispers')&&!n.ending)return first+'Royal Court → Whispers · Protect your adviser by round '+n.due+'. Review petitions before moving.';
  if(s&&!s.ward&&!s.fallen&&s.next<=w.turn.round+1&&!introduced(s.required===2?'finale':s.required?'breach':'camp'))return first+'War → Siege camp · '+captain(w).power+' is due in round '+s.next+'.';
  if(d&&!d.settled&&!d.heir&&!introduced('succession'))return first+'Royal Court → Dynasty → Succession · Review heirs before the round '+d.due+' vote.';
  if(d&&!introduced('embassy'))return first+'Royal Court → Dynasty → Embassy · Compare the envoys before choosing your next road.';
  return '';
}
export function siegeTips(w:WorldState,queued:boolean):Page[]{
  const s=w.council!.war!,b=captain(w),cash=w.economy.crownPower.victoria;
  const left=Math.max(0,s.required-breaches(w));
  const forts=fortificationsFor(w);
  const weak=s.gates.map(id=>forts[id]).filter(f=>!!f).sort((a,b)=>a.durability-b.durability)[0];
  const damage=volleyDamage(w),shots=weak?Math.ceil(weak.durability/damage):0;
  return [
    [left?'Gates remaining · '+left:s.required?'Breach objective met':'Optional siege',left?'Destroy '+left+' more '+(left===1?'fort':'forts')+' and meet the beacon goal. Killing the Shadow King bypasses the walls.':s.required?'Finish the beacon objective or defeat the King.':'A breach strips the commander’s armour but also makes them hit harder.'],
    ['Watch the commander',s.fallen?'The commander has fallen. Save your Crown for the gates.':s.ward?'Your scouts have already countered the next power.':b.power+' arrives in round '+s.next+'. '+b.threat+' Intercept costs 2 Crown.'],
    ['Plan a volley',weak?'Locate is free. Each shot deals '+damage+' damage. The weakest has '+weak.durability+' HP. Without repairs, budget '+shots+' '+(shots===1?'round':'rounds')+' and '+3*shots+' Crown.':'All marked forts have fallen. No further bombardment is needed.'],
    ['One order per round',queued?'Resolve or undo your queued orders before issuing a siege order.':s.used===w.turn.round?'Your order is spent. Return next round.':cash<2?'Hold a beacon or defeat an enemy to earn Crown.':(cash<3?'You need 3 Crown to fire. ':'')+'Intercept and Fire share one order. Both spend Crown immediately and save before troop orders.'],
  ];
}
