import {relic} from './vigil';
import {gear,morale} from '../../sim/spirit';
import {gaoler,care,eligible,injuries,nearbyBond,paths,service,type Care,type Path} from '../../sim/brotherhood';
import type {WorldState} from '../../sim/types';
import {assetUrl} from '../assets/base-url';
import {identity} from '../session/company';

export function badge(frame:number) {
  const icon=document.createElement('i');
  icon.className='service-badge';
  icon.style.backgroundImage='url("'+assetUrl('assets/ui/brotherhood.webp')+'")';
  icon.style.backgroundPosition=(frame%3)*50+'% '+Math.floor(frame/3)*100+'%';
  return icon;
}
const name=(id:string)=>id==='victoria-queen'?'Victoria':identity(id).name;
export function aidCard(w:WorldState,id:string,card:HTMLElement,queue:(action:Care)=>boolean) {
  const s=service(w,id),down=w.brotherhood?.down[id];
  const add=(text:string,frame?:number)=>{
    const row=document.createElement('div');
    row.className='aid-row';
    if(frame!==undefined) row.append(badge(frame));
    row.append(text);
    card.append(row);
    return row;
  };
  function choice(label:string,o:Care,frame?:number) {
    const b=document.createElement('button');
    if(frame!==undefined) b.append(badge(frame));
    b.append(label);
    b.onclick=()=>{
      if(queue(o)) card.closest('dialog')?.close();
      else b.textContent='Review queued orders in War Council';
    };
    card.append(b);
  }
  const camp=down?.camp;
  if(camp) {
    const queen='victoria-queen';
    const banner=document.createElement('div');
    banner.className='camp-banner';
    banner.style.backgroundImage='linear-gradient(transparent 20%,#140b1beb),url("'+assetUrl('assets/ui/gaol.webp')+'")';
    banner.textContent=camp.title+'  ·  '+camp.cell.x+', '+camp.cell.y+'  ·  '+gaoler(camp.captor);
    card.append(banner);
    const ransom:Care={kind:'ransom',patient:id,unitId:queen};
    const parley:Care={...ransom,kind:'parley'};
    add(camp.terms?'“Four crowns less. That is my last word.”':'“Even a brave heart has a price, Victoria.”');
    if(care(w,ransom)) choice('Pay ransom · '+camp.price+' Crown',ransom);
    else add((camp.terms??0)>w.turn.round?'Envoy returns round '+camp.terms:'Ransom · '+camp.price+' Crown · Check funds and space beside Victoria.');
    if(care(w,parley)) choice('Bargain · '+(camp.price-4)+' Crown next turn',parley);
    add('Payment funds the enemy. Each action takes one order.');
    add(!camp.breach?'Raid · Move beside the gate, breach it, then extract next turn.':camp.breach>w.turn.round?
      'Hold the gate · Extract from round '+camp.breach:'Gate open · Bring a soldier beside the camp with a safe landing.');
    for(const u of Object.values(w.units)) {
      const action:Care={kind:camp.breach?'breakout':'breach',patient:id,unitId:u.id};
      if(care(w,action)) choice((camp.breach?'Extract':'Breach')+' · '+name(u.id),action);
    }
    return;
  }
  if(!down && w.units[id] && w.units[id]?.kind!=='king') {
    const m=morale(w,id);
    const meter=document.createElement('meter');
    meter.max=100;meter.low=30;meter.high=85;meter.optimum=100;meter.value=m;
    meter.setAttribute('aria-label','Morale');
    card.append(meter);
    if(s.warned) add('At risk of desertion. Restore supply, rally or get within two squares of a friend or Victoria this turn.');
    if(s.guilt) add('Survivor guilt · '+name(s.guilt)+' · −5 morale per turn until rallied.');
    if(s.gear) add('Inherited · '+gear[s.gear]).prepend(relic(s.gear));
    if(s.stand) add('Last stand ready · Survive one lethal direct strike at 1 HP.');
    if(s.held) add('Last Light · Last stand spent this battle.');
    const stand:Care={kind:'stand',patient:id,unitId:id};
    if(care(w,stand)) choice('Last stand · 20 morale · Survive a lethal strike',stand);
  }
  if((s.trauma || s.guilt || morale(w,id)<65) && !down && w.units[id]) {
    add('Rally · +35 morale beside Victoria, a friend or a surgeon. Clears grief and night terrors.');
    if(s.trauma) add('Night terrors · −2 attack away from a friend and −4 morale per turn.');
    for(const u of Object.values(w.units)) {
      const action:Care={kind:'rally',patient:id,unitId:u.id};
      if(care(w,action)) choice('Rally · '+name(u.id),action);
    }
  }
  if(s.vendetta && !down) add('Vendetta · +5 against '+gaoler(s.vendetta)+'. Defeat your captor personally to lift night terrors.');
  if(down || s.wound) {
    if(down) add('Position '+down.unit.position.x+', '+down.unit.position.y+' · Each rescue costs one order.');
    if(s.wound) add(injuries[s.wound],5);
    let options=0;
    for(const u of Object.values(w.units)) {
      if(u.faction!=='victoria') continue;
      const o:Care={kind:down?'rescue':'treat',patient:id,unitId:u.id};
      const result=care(w,o);
      if(!result) continue;
      const cost=w.economy.crownPower.victoria-result.economy.crownPower.victoria;
      const hp=result.combat[id]!.health;
      choice((down?'Rescue':'Treat')+' · '+name(u.id)+' → '+hp+' HP'+(cost?' · '+cost+' Crown':''),o);
      options++;
    }
    if(!options) add(down?'Queue a move within one square, then reopen Army this turn. Leave a safe landing beside the rescuer. Friends and surgeons reach two.':'Treatment costs 3 Crown or a surgeon’s order.');
    if(down) return;
  }
  if(s.recovered) add((s.release==='ransom'?'Ransomed by Victoria':'Rescued by '+name(s.savedBy!))+' · A second fall this battle is final.');
  if(s.rescues || s.scars) add((s.rescues??0)+' rescues · '+(s.scars??0)+' scars');
  if(s.friend && (s.bond??0)>=3) {
    add(nearbyBond(w,id)>=3?'Standing together · −2 damage taken'+(s.bond===6?' · +2 dealt':''):
      'Companion out of reach · Reunite within two squares for protection.',3);
  }
  if(s.path) add(paths[s.path],Object.keys(paths).indexOf(s.path));
  else if(eligible(w,id)) {
    add('Choose one permanent specialisation · 1 order');
    for(const path of Object.keys(paths) as Path[]) choice(paths[path],{kind:'specialise',unitId:id,path},Object.keys(paths).indexOf(path));
  }
}
