import { groundReport, threatenedWoods, fireLoss } from '../../sim/wildfire';
import { waterLabel } from '../../sim/rivers';
import { terrainAt } from '../../sim/terrain';
import { createPresentedWorld, createPresentedWorldState } from '../intelligence/presented-world';
import { member } from '../session/company';
import { cameo } from '../render/company-lines';
import { canUnitAttackTarget } from '../../sim/combat';
import { fortificationsFor } from '../../sim/fortifications';
import { isTileObserved } from '../../sim/intelligence';
import { resolveCommittedOrders, rootDamage } from '../../sim/resolve-orders';
import type { BannerState } from '../../sim/polarity';
import type { TacticalOrder } from '../../sim/orders';
import type { Coord, WorldState } from '../../sim/types';
import type { ClientCommandBridge } from '../runtime/command-bridge';

function knownWorld(world:WorldState):WorldState {
  const view=createPresentedWorldState(world,createPresentedWorld(world,'victoria'));
  const visible=<T extends {cell:Coord;faction:string}>(items:Readonly<Record<string,T>>)=>
    Object.fromEntries(Object.entries(items).filter(([,item])=>
      item.faction==='victoria' || isTileObserved(world,'victoria',item.cell)));
  const banners=(world.territory as {banners?:Record<string,BannerState>}).banners;
  return {...view,territory:{...view.territory,fortifications:visible(fortificationsFor(world)),
    banners:visible(banners??{})} as WorldState['territory']};
}

export function plannedCompany(world:WorldState,orders:readonly TacticalOrder[]) {
  const known=knownWorld(world);
  return resolveCommittedOrders({...known,turn:{...known.turn,phase:'victoria_resolve'}},orders).world;
}

const square=({x,y}:Coord)=>'('+x+', '+y+')';
export function orderTitle(world:WorldState,o:TacticalOrder) {
  const actor='unitId' in o ? member(world.units[o.unitId])?.name??'Victoria' : '';
  const action='patient' in o ? o.kind+' '+(member(world.units[o.patient]??world.brotherhood?.down[o.patient]?.unit)?.name??''):
    o.kind==='specialise'?o.path:o.kind==='ability'?o.abilityId:o.kind==='build_fortification'?'build '+o.fortificationKind:o.kind;
  const target='targetUnitId' in o ? world.units[o.targetUnitId] : undefined;
  const cell='cell' in o?o.cell:o.kind==='move'?o.destination:
    'fortificationId' in o?fortificationsFor(world)[o.fortificationId]?.cell:target?.position;
  return [actor,action.replaceAll('_',' '),target?.kind,cell&&square(cell),cell&&terrainAt(world,cell)].filter(Boolean).join(' · ');
}

// Resolve only the player's visible position. Never plan a Shadow turn or
// project sight into unseen squares using the authoritative world.
export function forecast(world:WorldState,orders:readonly TacticalOrder[]) {
  const known=knownWorld(world);
  const defeated=new Set<string>();
  const effects=new Map<string,string>();
  const result=resolveCommittedOrders({...known,turn:{...known.turn,phase:'victoria_resolve'}},
    orders,(before,after,o,events)=>{
      const hit=events.find(e=>e.type==='unit.damaged');
      if (hit && !hit.healthAfter) defeated.add(hit.unitId);
      const gain=after.economy.crownPower.victoria-before.economy.crownPower.victoria;
      let description=hit?'−'+hit.damage+' HP · '+(hit.healthAfter?hit.healthAfter+' HP left':'Lethal'):'';
      if(o.kind==='ignite'||o.kind==='douse'||o.kind==='fell'||o.kind==='restore')
        description=groundReport(after,o.cell)||'Land restored';
      if(o.kind==='demolish' || o.kind==='rebuild') description=waterLabel(after,o.cell);
      if('patient' in o) description=o.kind==='stand'?'Last stand · −20 morale':o.kind==='parley'?'Ransom −4 next turn':o.kind==='breach'?'Extraction next turn':
        after.combat[o.patient]?.health+' HP · '+(after.units[o.patient]?square(after.units[o.patient]!.position):'Unavailable');
      if (o.kind==='siege') {
        const hp=fortificationsFor(after)[o.fortificationId]?.durability;
        description=hp?hp+' durability left':'Fort destroyed';
      }
      if (gain) description+=(description?' · ':'')+(gain>0?'+':'')+gain+' Crown';
      effects.set(o.orderId,description||'Ready');
    });
  const rows=orders.map((order,i)=>{
    const outcome=result.outcomes[i]!;
    return {order,title:orderTitle(known,order),ok:outcome.status==='RESOLVED',
      detail:outcome.reason==='target_missing' && 'targetUnitId' in order && defeated.has(order.targetUnitId)
        ? 'An earlier strike already defeats this target'
        : effects.get(order.orderId)??(outcome.reason??outcome.status).replaceAll('_',' ')};
  });
  const units=Object.values(result.world.units);
  const threats=units.filter(u=>u.faction==='victoria').flatMap(u=>{
    const foes=units.filter(f=>f.faction==='obsidian'&&canUnitAttackTarget(result.world,f.id,u.id));
    if (!foes.length || result.world.match.status!=='active') return [];
    const strongest=Math.max(...foes.map(f=>rootDamage(result.world,f.id,u.id).damage));
    const health=result.world.combat[u.id]!.health;
    return [{unit:u,strongest,health,lethal:strongest>=health,foes:foes.map(f=>f.kind)}];
  });
  const risk=threatenedWoods(result.world);
  const hazards=units.filter(u=>u.faction==='victoria').flatMap(u=>{
    const loss=fireLoss(result.world,u.position);
    const warning=loss?'Burning · −'+loss+' HP at round end':risk.has(u.position.x+','+u.position.y)?'Fire spreading here':'';
    return warning?[{unit:u,warning}]:[];
  });
  return {rows,threats,hazards};
}

export function warCouncil(world:WorldState,bridge:ClientCommandBridge,report:readonly string[],
  changed:()=>void,locate:(id:string)=>void,commit:()=>void) {
  const panel=document.createElement('dialog');
  panel.className='field-guide council';
  const add=(parent:HTMLElement,tag:string,label:string)=>{
    const item=document.createElement(tag);
    item.textContent=label;
    parent.append(item);
    return item;
  };
  const button=(parent:HTMLElement,label:string,run:()=>void)=>{
    const el=document.createElement('button');
    el.textContent=label;
    el.onclick=run;
    parent.append(el);
    return el;
  };
  const close=()=>panel.close();
  button(panel,'Close',close).className='dismiss';
  add(panel,'h2','War council · Round '+world.turn.round);
  const body=add(panel,'section','');
  const render=()=>{
    body.replaceChildren();
    const plan=bridge.peekTactical().filter(o=>o.faction==='victoria');
    const {rows,threats,hazards}=forecast(world,plan);
    add(body,'p',plan.length?'Forecast from visible positions. Fog and enemy orders can change the result.':
      'No orders queued. Select a soldier and tap a destination or enemy to plan a move or attack.');
    for(const {unit,warning} of hazards) {
      button(body,(member(unit)?.name??unit.kind)+' · '+warning,()=>{close();locate(unit.id);}).className='issue';
    }
    const edit=(run:()=>void)=>{ run(); changed(); render(); };
    rows.forEach(({order,title,ok,detail},i)=>{
      const row=add(body,'article','');
      const actor='unitId' in order && member(world.units[order.unitId]);
      if (actor) row.append(cameo(actor));
      const label=add(row,'div','');
      add(label,'b',(i+1)+'  '+title);
      add(label,'small',ok?detail:'⚠ '+detail).className=ok?'':'issue';
      const controls=add(row,'aside','');
      for (const dir of [-1,1] as const) {
        const move=button(controls,dir<0?'↑':'↓',()=>edit(()=>bridge.shiftTactical(order.orderId,dir)));
        move.disabled=!rows[i+dir];
        move.setAttribute('aria-label','Move order '+(i+1)+(dir<0?' earlier':' later'));
      }
      button(controls,'×',()=>edit(()=>bridge.cancelTactical(order.orderId))).setAttribute('aria-label','Remove order '+(i+1));
    });
    if (threats.length) {
      add(body,'h3','In range of visible enemies');
      add(body,'p','Strongest single hit without support. Tap a name to find them.');
      for (const {unit,foes,health,strongest,lethal} of threats) {
        const risk=button(body,(member(unit)?.name??'Victoria')+' · '+health+' HP · '+foes.join(', ')+
          ' · −'+strongest+' HP'+(lethal?' · Lethal':''),()=>{close();locate(unit.id);});
        if (lethal) risk.className='issue';
      }
    }
    if (rows.length) {
      const warnings=rows.filter(r=>!r.ok).length;
      if (warnings) add(body,'p','An order may fail. Revise it here or commit from the board.').className='issue';
      else button(body,'Commit orders',()=>{close();commit();}).className='confirm';
    }
    if (report.length) {
      add(body,'h3','Last round');
      for (const line of report) add(body,'p',line);
    }
  };
  render();
  panel.onclose=()=>panel.remove();
  document.body.append(panel);
  panel.showModal();
}
