import type {Manoeuvre} from '../../sim/strategy';
import type {WorldState} from '../../sim/types';
import {identity} from '../session/company';

const orders:Record<Manoeuvre,[string,string,string,string]>={
  assault:['Hammerfall','My archers know one name today.','Several attackers concentrate fire on a single soldier. They stop assigning shots when they expect a kill.','Pull the wounded behind a mountain. Forest cover reduces ranged damage.'],
  retreat:['The long withdrawal','A living rook can take another gate.','A threatened or isolated piece is falling back toward safer ground or supply.','Take the ground it abandoned. A chase may draw you away from your supply line.'],
  ambush:['The quiet wood','Leave the road empty. Let them thank us.','A sentry is preparing a forest ambush near a crossing or beacon. The trap lasts up to two rounds.','Scout the woods or use another approach. The sentry needs sight and range to strike.'],
  spring:['Arrows in the dark','Now.','A soldier entered the watched approach. The sentry led a volley from cover.','Break line of sight or close to melee range to bypass forest protection.'],
  diversion:['The false banner','Let her count the flags.','A light unit is drawing attention to one flank while a second force advances on the other.','Keep a reserve in the centre until you know which beacon is at risk.'],
  thrust:['The second standard','The other road was open.','The second wing has orders to press its advance after the diversion.','Contest the beacon or sever the advancing unit’s supply.'],
  blockade:['The black standard','Raise my flag where she means to raise hers.','A detachment is moving to deny a beacon. A lone enemy can disrupt an owned beacon even without a supply line.','Keep a ranged escort nearby. Clear the entire nine-square zone before dusk.'],
  pursuit:['The lonely crown','Her escort is two valleys behind her.','A hunter is moving into range of a soldier seen far ahead of friendly support.','Keep an escort within three squares. Use mountains to break line of sight.'],
  raid:['Empty granaries','Hunger marches faster than my army.','The King is attacking a depot, sabotaging a bridge or blocking a supply route.','Reconnect friendly tiles to home, a depot or a Crown beacon. Cut-off units lose 10 HP per round from the third round onward.'],
  sacrifice:['The price of a pawn','He knew the price before he marched.','A pawn is risking lethal fire to contest a Crown beacon or cut off several soldiers.','Check what the pawn denies you. Reopen the route before pursuing a more valuable target.'],
};
export const operationName=(k:Manoeuvre)=>orders[k][0];

export function strategist(w:WorldState) {
  const panel=document.createElement('dialog');
  panel.className='field-guide king-study strategist';
  panel.setAttribute('aria-label','The Grand Strategist');
  for(const type of ['pointerdown','pointerup','touchstart','touchend','wheel']) panel.addEventListener(type,e=>e.stopPropagation());
  const add=(parent:HTMLElement,tag:string,text='')=>{
    const el=document.createElement(tag);
    el.textContent=text;
    parent.append(el);
    return el;
  };
  const log=w.ai.obsidian.operations?.history??[];
  const last=log[0];
  const art=add(panel,'header');
  const close=add(art,'button','Close');
  close.className='dismiss';
  close.onclick=()=>panel.close();
  add(art,'small','WAR OFFICE   ✦   ROUND '+w.turn.round);
  add(art,'h2','The Grand Strategist');
  const quote=add(art,'em');
  const body=add(panel,'div');
  const left=add(body,'section'),right=add(body,'section');
  function show(kind:Manoeuvre,round?:number) {
    const [name,line,plan,reply]=orders[kind];
    quote.textContent='“'+line+'”';
    left.replaceChildren();
    const record=log.find(h=>h.round===round);
    add(left,'small',record?'ROUND '+round+'   /   '+record.resolved+' OF '+record.total+' ORDERS RESOLVED':'FIELD MANUAL');
    add(left,'h3',name);
    add(left,'p',plan);
    add(left,'strong','Your reply');
    add(left,'p',reply);
  }
  if(last) show(last.kind,last.round);
  else {
    quote.textContent='“You see the pieces. I see the roads between them.”';
    add(left,'small','AWAITING DISPATCHES');
    add(left,'h3','The opening moves');
    add(left,'p','The King has four orders. Protecting his throne and honouring black warrants can cost him a chance to manoeuvre.');
    add(left,'p','Choose a manoeuvre in the field manual to see how it works and how to answer it.');
  }
  add(right,'small','INTERCEPTED ORDERS');
  if(!log.length) add(right,'p','No special orders intercepted yet.');
  for(const h of log) {
    const b=add(right,'button','R'+h.round+'   ·   '+operationName(h.kind)+'   '+h.resolved+'/'+h.total);
    b.onclick=()=>{show(h.kind,h.round);panel.scrollTop=0;};
  }
  const isolated=Object.values(w.units).filter(u=>u.faction==='victoria'&&(w.supply.exposureRoundsByUnit[u.id]??0)>0);
  if(isolated.length) {
    add(right,'strong','Cut off at dusk');
    for(const u of isolated) add(right,'span',(u.kind==='queen'?'Victoria':identity(u.id).name)+' · '+w.supply.exposureRoundsByUnit[u.id]+' rounds');
  }
  const book=add(right,'details');
  add(book,'summary','Field manual · '+Object.keys(orders).length+' manoeuvres');
  book.toggleAttribute('open',!last);
  for(const key of Object.keys(orders) as Manoeuvre[]) {
    add(book,'button',operationName(key)).onclick=()=>{show(key);panel.scrollTop=0;};
  }
  panel.onclose=()=>panel.remove();
  document.body.append(panel);
  panel.showModal();
}
