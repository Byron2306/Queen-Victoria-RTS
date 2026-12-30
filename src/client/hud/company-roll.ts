import { parade } from './parade';
import type { WorldState } from '../../sim/types';
import { identity, muster, type Company } from '../session/company';
import { cameo, type ArmyLine } from '../render/company-lines';
import { fieldAudio } from '../render/field-audio';
import { supplyText } from './field-guide';

export function showRoll(world:WorldState,company:Company,currentBattle:string,report:string[],locate:(id:string)=>void) {
  const panel=document.createElement('dialog');
  panel.className='field-guide company-roll';
  const add=(parent:HTMLElement,tag:string,text:string)=>{
    const el=document.createElement(tag);
    el.textContent=text;
    parent.append(el);
    return el;
  };
  const close=add(panel,'button','Close');
  close.className='dismiss';
  close.onclick=()=>panel.close();
  add(panel,'h2','The Queen’s Company');
  add(panel,'button','Parade ground').onclick=parade;
  const production=world.production;
  add(panel,'p','Queued · '+(production.queues.victoria.map(q=>q.unitKind).join(', ')||'none')+
    '   /   Ready · '+(production.ready.victoria.map(q=>q.unitKind).join(', ')||'none'));
  add(panel,'p','End three rounds together within two squares to become friends. Six shared watches forge a sworn bond.');
  const records=Object.values(muster(world,company));
  const lost=records.filter(r=>r.lost);
  const rows=add(panel,'section','');
  const render=(fallen:boolean)=>{
    rows.replaceChildren();
    const toggle=add(rows,'button',fallen?'‹ Return to ranks':'✦ Roll of honour · '+lost.length);
    toggle.onclick=()=>render(!fallen);
    if (!fallen && world.units['victoria-queen']) {
      add(rows,'button','Locate Victoria').onclick=()=>{panel.close();locate('victoria-queen');};
    }
    if (fallen && !lost.length) add(rows,'p','Every name still answers the roll.');
    for (const entry of records.filter(r=>fallen?!!r.lost:!!world.units[r.id])) {
      const soldier=identity(entry.id);
      const card=document.createElement('details');
      const head=document.createElement('summary');
      head.append(cameo(soldier));
      const label=add(head,'span','');
      add(label,'strong',soldier.name+' · '+entry.kind);
      add(label,'small',entry.rank+' · '+entry.kills+' kills · '+(entry.lost ??
        (world.combat[entry.id]?.health+' HP · '+supplyText(world,entry.id))));
      card.append(head);
      rows.append(card);
      card.ontoggle=()=>{if (card.open) card.scrollIntoView({block:'nearest'});};
      add(card,'p',soldier.trait);
      if (entry.friend) {
        const friend=identity(entry.friend);
        const other=company[entry.friend];
        const bond=entry.bond??0;
        const title=bond>=6?'Sworn companion':bond>=3?'Friend':'On watch';
        add(card,'strong',title+' · '+friend.name+' · '+bond+'/6'+(other?.lost?' · Fallen':''));
        if (!other?.lost && world.units[friend.id]) {
          const find=add(card,'button','Find '+friend.name);
          find.onclick=()=>{panel.close();locate(friend.id);};
        }
      }
      for (const medal of entry.medals??[]) add(card,'strong','✦ '+medal);
      if (entry.keepsake) add(card,'strong','✦ Keepsake · '+entry.keepsake);
      add(card,'p','Service · '+(entry.battles.join(' → ')||'Awaiting first orders'));
      for (const note of entry.memories) add(card,'small',note);
      if (!fallen) add(card,'button','Locate').onclick=()=>{panel.close();locate(entry.id);};
      const hear=(label:string,take:ArmyLine['take'])=>{
        add(card,'button','▶ '+label).onclick=()=>{panel.close();fieldAudio.troop({soldier,take},true);};
      };
      hear(fallen?'Last orders':'Voice',0);
      if (entry.battles.length>1 || entry.battles.some(b=>b!==currentBattle)) hear('Remember',3);
      if (entry.mourns) hear('For '+identity(entry.mourns).name,4);
    }
  };
  render(false);
  for (const line of report) add(panel,'p',line);
  panel.onclose=()=>panel.remove();
  document.body.append(panel);
  panel.showModal();
}
