import {blades,protector,type Feud,type Verdict} from '../../sim/grudge';
import {captains} from '../../sim/war';
import {isTileObserved} from '../../sim/intelligence';
import type {Coord,WorldState} from '../../sim/types';
import {identity} from '../session/company';
import {chapters} from '../session/campaign';
import {cameo} from '../render/company-lines';

export const outcomes:Record<Verdict,string>={
  escaped:'Outran the warrant · +2 Crown',
  avenged:'Hunter defeated · +4 Crown',
  struck:'The blade struck. The warrant is spent.',
  lost:'The target left the ranks. The hunt has ended.',
};

function charge(f:Feud) {
  const dead=f.commanders.map(i=>captains[i]!.name);
  if(dead.length) return 'Blood debt for '+dead.join(' and ')+'.';
  if(f.rescues) return 'Stole lives from the King’s gallows.';
  if(f.kills) return 'Cut down the King’s soldiers in sight of his scouts.';
  return 'Recognised by the King’s scouts.';
}

export function warrants(w:WorldState,queued:boolean,ward:()=>void,locate:(p:Coord)=>void) {
  const g=w.ai.obsidian.grudge,mark=g?.writ;
  const panel=document.createElement('dialog');
  panel.className='field-guide king-study black-writ';
  panel.setAttribute('aria-label','The King’s Grudge');
  for(const type of ['pointerdown','pointerup','touchstart','touchend','wheel']) panel.addEventListener(type,e=>e.stopPropagation());
  const add=(parent:HTMLElement,tag:string,text:string,css='')=>{
    const el=document.createElement(tag);
    el.textContent=text;
    el.className=css;
    parent.append(el);
    return el;
  };
  const button=(parent:HTMLElement,label:string,run:()=>void,css='')=>{
    const b=add(parent,'button',label,css);
    b.onclick=()=>{panel.close();run();};
  };
  const art=add(panel,'header','');
  button(art,'Close',()=>{},'dismiss');
  const feud=mark && g.names[mark.target];
  const blade=feud && blades[feud.rival];
  add(art,'small',mark?'BLACK WARRANT   ✦   THROUGH ROUND '+mark.until:'THE SHADOW ARCHIVE');
  add(art,'h2','The King’s Grudge');
  add(art,'em','“'+(blade && feud ? (feud.escapes+feud.strikes>0 && !feud.bladesBroken ? blade.echo : blade.line) : 'Put away the maps. Bring me their names.')+'”');
  const body=add(panel,'div','');
  const left=add(body,'section','');
  const right=add(body,'section','');
  if(mark && blade && feud) {
    const target=w.units[mark.target],hunter=w.units[mark.hunter];
    const known=hunter&&isTileObserved(w,'victoria',hunter.position);
    const friend=protector(w,mark.target);
    const name=identity(mark.target);
    left.append(cameo(name));
    add(left,'small','MARKED FOR DEATH');
    add(left,'h3',name.name);
    const recall=feud.fields>1?'The King remembers '+chapters[feud.first]!.title+'. ':'';
    add(left,'p',recall+charge(feud)+' '+blade.name+' has taken the contract.');
    add(left,'strong',mark.ward?'Royal guard · Protected':friend?'Covered by '+(friend.kind==='queen'?'Victoria':identity(friend.id).name):'Exposed · +12 damage from the hunter');
    if(target) button(left,'Find '+name.name,()=>locate(target.position));
    if(known) button(left,'Find '+blade.name,()=>locate(hunter.position));
    else add(left,'p','The hunter is hidden in the fog.');
    if(!mark.ward) {
      if(queued) add(left,'p','Clear queued orders before hiring guards.');
      else if(w.economy.crownPower.victoria>=3) button(left,'Hire guards · 3 Crown',ward);
      else add(left,'p','Guards cost 3 Crown.');
    }
    add(right,'small','BREAK THE HUNT');
    add(right,'strong',['Vey favours forest cover.','The Wolf takes the shortest approach.','Thorne favours the high ground.'][feud.rival]!);
    add(right,'p','Keep an ally adjacent or a bonded friend within two squares. That cancels the extra damage. Guards do the same for the entire warrant.');
    add(right,'p','The marked soldier deals +6 damage against the hunter. Defeat the hunter for 4 Crown or evade the first strike for three rounds for 2 Crown.');
    add(right,'p','Look for the red crosshair and violet blade. A single hit from the hunter ends the contract.');
  } else {
    add(left,'small','NO ACTIVE WARRANT');
    add(left,'h3','A name in black ink');
    add(left,'p','Scouts remember veterans with five kills, witnessed rescues, attacks on their King and soldiers who kill two of their own. Slaying a commander brings a blood debt.');
    add(left,'p','A hunter needs sight of the target to pursue. Each soldier can face one warrant per battle.');
    if(g?.recent) add(left,'strong',identity(g.recent.target).name+' · '+outcomes[g.recent.result]);
  }
  add(right,'small','THE BOOK OF DEBTS');
  const names=Object.entries(g?.names??{}).sort((a,b)=>b[1].heat-a[1].heat);
  if(!names.length) add(right,'p','No names recorded yet. The King’s spies carry their book across borders.');
  for(const [id,f] of names) {
    const row=add(right,'article','');
    const status=w.brotherhood?.down[id]?'Down':!w.units[id]?'Absent':f.fields>1?'Recognised':'Known';
    add(row,'b',identity(id).name+' · '+status);
    add(row,'span','First seen at '+chapters[f.first]!.title+' · '+f.fields+(f.fields===1?' field':' fields'));
    add(row,'span',charge(f)+' Heat '+f.heat+'/12');
    add(row,'span',blades[f.rival]!.name+' · '+f.kills+' witnessed kills · '+f.rescues+' rescues');
    add(row,'span','Escapes '+f.escapes+' · Hunters lost '+f.bladesBroken+' · Hits '+f.strikes);
  }
  panel.onclose=()=>panel.remove();
  document.body.append(panel);
  panel.showModal();
}
