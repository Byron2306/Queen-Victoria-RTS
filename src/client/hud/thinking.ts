import {counters, type Tactic} from '../../sim/thinking';
import type {WorldState} from '../../sim/types';
import {chapters} from '../session/campaign';

export function intelligenceReport(world:WorldState) {
  const study=world.ai.obsidian.study;
  const plan=study?.active?counters[study.active]:null;
  const panel=document.createElement('dialog');
  panel.className='field-guide king-study';
  panel.setAttribute('aria-label','The Thinking King');
  for(const type of ['pointerdown','pointerup','touchstart','touchend','wheel']) panel.addEventListener(type,e=>e.stopPropagation());
  function add(parent:HTMLElement,tag:string,text='',css='') {
    const item=document.createElement(tag);
    item.textContent=text;
    item.className=css;
    parent.append(item);
    return item;
  }
  const art=add(panel,'header');
  add(art,'button','Close','dismiss').onclick=()=>panel.close();
  add(art,'small','INTERCEPTED DISPATCH   ✦   ROUND '+world.turn.round);
  add(art,'h2','The Thinking King');
  add(art,'em','“'+(plan?.line??'Let her show us the road she loves.')+'”');
  const columns=add(panel,'div');
  const left=add(columns,'section');
  add(left,'small',study?.active?(world.match.sovereigns.obsidian.threatened?'SUSPENDED   /   KING IN DANGER':study.quiet?'LOSING THE TRAIL   /   '+study.quiet+' OF 3':'CURRENT COUNTER'):'WATCHING THE FIELD');
  add(left,'h3',plan?.name??'Scouts abroad');
  add(left,'p',plan?plan.plan+' Preferred recruit · '+plan.recruit+'.':'Two sightings in separate rounds can trigger a counter. His scouts can study visible formations, knight raids, long volleys and damage to their walls.');
  add(left,'strong',plan?'Your reply':'A false trail');
  add(left,'p',plan?.foil??'Show him one route twice, then switch. After three rounds without confirmation he calls off the manoeuvre.');
  const right=add(columns,'section');
  add(right,'small','THE KING’S MEMORY');
  if(study?.opening) add(right,'p','Prepared at dawn · '+counters[study.opening].name);
  const list=(Object.keys(study?.book??{}) as Tactic[]).sort((a,b)=>study!.book[b]!.strength-study!.book[a]!.strength);
  if(!list.length) add(right,'p','No pattern recorded. Scouts carry their findings to the next battle, even if you disappear into the fog.');
  for(const key of list) {
    const record=study!.book[key]!;
    const row=add(right,'article');
    add(row,'b',(key===study!.active?'♛ ':'')+counters[key].tell+' × '+record.hits);
    add(row,'span',(study!.seen.includes(key)?'Just seen · ':'')+chapters[record.chapter]!.title+' · '+record.battles+(record.battles===1?' battle':' battles'));
    const meter=add(row,'meter') as HTMLMeterElement;
    meter.max=9;
    meter.value=record.strength;
    meter.setAttribute('aria-label','Confidence in '+counters[key].tell);
  }
  if(list.length) add(right,'p','Bars show confidence. Contrary sightings weaken old predictions. Three missed rounds end a counter.');
  panel.onclose=()=>panel.remove();
  document.body.append(panel);
  panel.showModal();
}
