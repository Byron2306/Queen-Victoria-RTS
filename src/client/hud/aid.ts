import {care,eligible,injuries,nearbyBond,paths,service,type Care,type Path} from '../../sim/brotherhood';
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
  if(s.recovered) add('Rescued by '+name(s.savedBy!)+' · A second fall this battle is final.');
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
