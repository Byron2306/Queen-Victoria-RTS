import { type Care, eligible, service } from '../../sim/brotherhood';
import {hall} from './vigil';
import {temper,morale} from '../../sim/spirit';
import {aidCard,badge} from './aid';
import { parade } from './parade';
import type { WorldState } from '../../sim/types';
import { identity, muster, type Company } from '../session/company';
import { cameo, type ArmyLine } from '../render/company-lines';
import { fieldAudio } from '../render/field-audio';
import { supplyText } from './field-guide';

export function showRoll(world:WorldState,company:Company,currentBattle:string,report:string[],locate:(id:string)=>void,queue?:(action:Care)=>boolean,focus?:string,preview:WorldState=world) {
  const panel=document.createElement('dialog');
  panel.className='field-guide company-roll';
  const add=(parent:HTMLElement,tag:string,text:string)=>{
    const el=document.createElement(tag);
    el.textContent=text;
    parent.append(el);
    return el;
  };
  const close=add(panel,'button','Close');
  close.className='dismiss roll-close';
  close.onclick=()=>panel.close();
  add(panel,'h2','The Queen’s Company');
  add(panel,'button','Parade ground').onclick=parade;
  const production=world.production;
  add(panel,'p','Queued · '+(production.queues.victoria.map(q=>q.unitKind).join(', ')||'none')+
    '   /   Ready · '+(production.ready.victoria.map(q=>q.unitKind).join(', ')||'none'));
  add(panel,'button','Hall of the Fallen').onclick=()=>hall();
  const departed=Object.values(company).filter(r=>r.deserted);
  if(departed.length) {
    const book=add(panel,'details','');
    add(book,'summary','Left the ranks · '+departed.length);
    for(const r of departed) add(book,'p',identity(r.id).name+' · '+r.deserted);
  }
  const help=add(panel,'details','');
  add(help,'summary','Blood & Brotherhood · Field manual');
  add(help,'p','Three shared watches within two squares create friendship. Friends take 2 less direct damage together. Six watches add 2 attack. A rescue seals a friendship or deepens it to a sworn bond.');
  add(help,'p','At 40% HP or less, injuries last until treated. Each action costs one order. Treatment also costs 3 Crown unless a surgeon helps. A soldier may treat themselves.');
  add(help,'p','Rescue a fallen troop within two turns. Friends and surgeons reach two squares. A sworn rescuer adds 10 HP. A second fall in the same battle is final. Win the field to evacuate anyone still alive.');
  add(help,'p','Five kills or two rescues unlock a permanent choice of Sentinel, Vanguard or Surgeon. The king and Victoria can help but keep their royal roles.');
  add(help,'p','Prisoners of the Crown · An enemy within one square at the rescue deadline takes your soldier captive. Clear the camp, buy their freedom or win the battle. A rescued prisoner still needs treatment.');
  add(help,'p','The Weight of War · Friends and Victoria within two squares raise morale. Wounds, deaths and prolonged isolation drain it. Below 30 costs 2 attack. At 85 gain 2 attack or spend 20 morale to survive one lethal strike at 1 HP.');
  add(help,'p','Zero morale gives one turn to restore supply, reunite or rally. A soldier still broken and cut off then deserts. Rally beside a friend, Victoria or a surgeon to heal guilt. Fallen veterans pass gear to an unequipped companion.');
  const priority=(id:string)=>world.ai.obsidian.grudge?.writ?.target===id?5:world.brotherhood?.down[id]?3:service(world,id).warned?4:service(world,id).wound?2:eligible(world,id)?1:0;
  const records=Object.values(muster(world,company)).sort((a,b)=>priority(b.id)-priority(a.id));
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
    for (const entry of records.filter(r=>fallen?!!r.lost:!!world.units[r.id]||!!world.brotherhood?.down[r.id])) {
      const soldier=identity(entry.id);
      const card=document.createElement('details');
      const head=document.createElement('summary');
      const down=world.brotherhood?.down[entry.id];
      if(down) card.className='urgent';
      head.append(cameo(soldier));
      const label=add(head,'span','');
      add(label,'strong',soldier.name+' · '+entry.kind);
      const mark=world.ai.obsidian.grudge?.writ;
      if(mark?.target===entry.id) {
        card.className='urgent';
        add(label,'small','WANTED · War → King’s Grudge · through round '+mark.until);
      }
      const status=service(world,entry.id);
      if(!fallen && !down && entry.kind!=='king') {
        const m=morale(world,entry.id);
        add(label,'small',temper(m)+' · '+m+' morale'+(status.guilt?' · Grieving':'')+(status.stand?' · Last stand':''));
        if(status.warned) card.className='urgent';
      }
      if(!fallen && (down || status.trauma || status.wound || status.path || eligible(world,entry.id))) {
        head.append(badge(down?4:status.wound?5:status.path?['sentinel','vanguard','surgeon'].indexOf(status.path):3));
        add(label,'small',down?.camp?'CAPTIVE · '+down.camp.title:down?'RESCUE · by round '+down.until:status.wound?'Wounded':status.trauma?'Night terrors':status.path??'Choose specialisation');
      }
      add(label,'small',entry.rank+' · '+entry.kills+' kills · '+(entry.lost ?? (down?.camp?'Held for '+down.camp.price+' Crown':down?'Down':undefined) ??
        (world.combat[entry.id]?.health+' HP · '+supplyText(world,entry.id))));
      card.append(head);
      rows.append(card);
      card.ontoggle=()=>{if (card.open) card.scrollIntoView({block:'start'});};
      if(down?.camp) add(card,'button','Find camp').onclick=()=>{panel.close();locate(entry.id);};
      if(!fallen && queue) aidCard(preview,entry.id,card,queue);
      if(!fallen && (focus===entry.id || (!focus && (down || status.warned)))) card.open=true;
      add(card,'p',soldier.trait);
      if (entry.friend) {
        const friend=identity(entry.friend);
        const other=company[entry.friend];
        const bond=entry.bond??0;
        const title=bond>=6?'Sworn companion':bond>=3?'Friend':'On watch';
        add(card,'strong',title+' · '+friend.name+' · '+bond+'/6'+(other?.lost?' · Fallen':other?.deserted?' · Departed':''));
        if (!other?.lost && world.units[friend.id]) {
          const find=add(card,'button','Find '+friend.name);
          find.onclick=()=>{panel.close();locate(friend.id);};
        }
      }
      for (const medal of entry.medals??[]) add(card,'strong','✦ '+medal);
      if (entry.keepsake) add(card,'strong','✦ Keepsake · '+entry.keepsake);
      add(card,'p','Service · '+(entry.battles.join(' → ')||'Awaiting first orders'));
      for (const note of entry.memories) add(card,'small',note);
      if (!fallen && !down?.camp) add(card,'button',down?'Find lantern':'Locate').onclick=()=>{panel.close();locate(entry.id);};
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
