import {briefings,siegeTips} from './briefing';
import {exportBackup,returnToTitle} from './archive';
import {captain,warReport,type Order} from '../../sim/war';
import {fortificationsFor} from '../../sim/fortifications';
import type {WorldState,Coord} from '../../sim/types';
import {claimants,crown,type Crown} from '../session/coronation';
import {setCampaign,saveFailed,wonChapter,type Campaign} from '../session/campaign';
import {ending} from '../session/overworld';
import {roadEpilogue} from '../session/roads';
import {fieldAudio} from '../render/field-audio';

function add<K extends keyof HTMLElementTagNameMap>(parent:HTMLElement,tag:K,text='',css='') {
  const el=document.createElement(tag);
  el.className=css;el.textContent=text;parent.append(el);return el;
}
function button(parent:HTMLElement,label:string,fn:()=>void,css='') {
  const b=add(parent,'button',label,css);b.onclick=fn;return b;
}
function theatre(name:string) {
  const panel=add(document.body,'dialog','','field-guide war-stage');
  panel.setAttribute('aria-label',name);
  for(const type of ['touchstart','touchend','touchmove','pointerdown','pointerup','mousedown','mouseup','wheel']) panel.addEventListener(type,e=>e.stopPropagation());
  panel.onclose=()=>panel.remove();
  panel.showModal();
  return panel;
}
function scene(panel:HTMLElement,art:number,final=false) {
  panel.replaceChildren();panel.scrollTop=0;
  const shot=add(panel,'div','','war-shot');
  const frame=add(shot,'div','',final?'royal-frame':'siege-frame');
  frame.style.backgroundPosition='center '+art*100/3+'%';
  return add(panel,'section');
}
export function likeness(host:HTMLElement,i:number) {
  const face=add(host,'i','','war-face');
  face.style.backgroundPosition=(i%3)*50+'% '+Math.floor(i/3)*100+'%';
}
export function warRoom(read:()=>WorldState,queued:boolean,issue:(o:Order,id?:string)=>boolean,locate:(p:Coord)=>void) {
  const guide=briefings();
  const panel=theatre('Siege camp');
  function draw() {
    const w=read(),c=w.council!,s=c.war!,b=captain(w),cash=w.economy.crownPower.victoria;
    const body=scene(panel,0);
    button(body,'Close',()=>panel.close(),'dismiss');
    likeness(body,c.chapter);
    add(body,'small','ROUND '+w.turn.round+'   ◆   '+cash+' CROWN');
    add(body,'h2',b.name);
    add(body,'em','“'+b.line+'”');
    for(const line of warReport(w)) add(body,'p',line);
    const locked=queued||s.used===w.turn.round;
    add(body,'strong',queued?'Resolve queued orders first.':locked?'Next order available next round.':'One siege order per round · takes effect immediately.');
    if(!s.fallen&&!s.ward&&w.units[b.id]) {
      button(body,'Intercept '+b.power+' · 2 Crown',()=>fire('counter')).disabled=locked||cash<2;
    }
    for(const id of s.gates) {
      const f=fortificationsFor(w)[id];
      if(!f) continue;
      const row=add(body,'div','','siege-row');
      add(row,'span',f.kind+' · row '+(f.cell.y+1)+' · '+f.durability+' HP');
      button(row,'Locate',()=>{panel.close();locate(f.cell);});
      button(row,'Fire −2 HP · 3 Crown',()=>fire('bombard',id)).disabled=locked||cash<3;
    }
    const forts=fortificationsFor(w);
    const gate=s.gates.map(id=>forts[id]).filter(f=>!!f).sort((a,b)=>a.durability-b.durability)[0];
    const help=add(body,"div");body.querySelector("h2")!.after(help);
    guide(help,s.required===2?'finale':s.required?'breach':'camp',siegeTips(w,queued),
      gate?['Locate weakest fort',()=>{panel.close();locate(gate.cell)}]:undefined);
    if(saveFailed) add(body,'strong','Storage unavailable · Changes are temporary.');
  }
  function fire(order:Order,id?:string) {
    if(!issue(order,id)) return;
    void fieldAudio.play(order==='counter'?'cloth':'hammer',.7,.8);
    const latest=read();
    if(wonChapter(latest.council!.chapter,latest)) panel.close();
    else draw();
  }
  draw();
}
export function coronation(run:Campaign) {
  const panel=theatre('The War of Crowns');
  panel.oncancel=e=>e.preventDefault();
  const facts=claimants(run);
  const royal=run.world.match.victor==='victoria';
  function finish(king:Crown) {
    const body=scene(panel,king.art,true);
    add(body,'small','THE WAR OF CROWNS   ◆   EPILOGUE');
    add(body,'h2',king.ruler);
    add(body,'p',king.story);
    add(body,'p',ending(run));
    for(const note of roadEpilogue(run.world)) add(body,'p',note);
    if(saveFailed) add(body,'strong','Crown not saved. Browser storage unavailable.');
    button(body,'Replay finale',()=>play(0));
    button(body,'Export backup',()=>exportBackup(run));
    button(body,'Return to title',()=>returnToTitle(run));
  }
  function vote(pending?:Crown) {
    const body=scene(panel,3);
    if(pending?.id==='isolde') likeness(body,5);
    add(body,'small','ROYAL MANDATE '+facts.mandate+'   ◆   ISOLDE '+facts.opposition);
    add(body,'h2',pending?.ruler??'Who wears the crown?');
    if(pending) {
      add(body,'p',pending.story);
      add(body,'strong','This choice ends the campaign and saves the succession.');
      button(body,'Seal the succession',()=>{
        const next=crown(run,pending.id);
        if(!next?.crown) return;
        run=next;setCampaign(next);void fieldAudio.play('clang',.45,.75);finish(next.crown);
      });
      button(body,'Reconsider',()=>vote());
      return;
    }
    add(body,'p','Each peaceful passage adds 5 support and each promise kept adds 3. Each war gives Isolde 5.');
    const group=add(body,'div','','succession-grid');
    for(const {crown:option,lock} of facts.options) {
      const b=button(group,option.title,()=>vote(option));
      b.disabled=!!lock;
      add(b,'small',lock||option.ruler);
    }
  }
  function play(i:number) {
    const body=scene(panel,i);
    add(body,'small','THE WAR OF CROWNS   ◆   '+(i+1)+' / 3');
    add(body,'h2',['The last breach',royal?'The King falls':'The surrender','The fifth bell'][i]!);
    add(body,'p',[royal?'Victoria’s guard reaches the keep. The black standard drops into the ash.':'Four lanterns burn above the valley. One by one the gunners abandon their posts.',
      royal?'His sword strikes the stones. Beneath his gauntlet Victoria finds the key to the cells.':'“Take your brother,” says the King. “See what your lords have done in your name.”',
      run.world.council?.quest?.status==='fulfilled'?'The fifth bell sounds. The prince walks out behind the last prisoner.':'“You came.” Her brother looks past her at the iron doors. “Tell me we have time for the others.”'][i]!);
    button(body,i===2?(run.crown?'View coronation':'Convene the Estates'):'Continue',()=>i<2?play(i+1):run.crown?finish(run.crown):vote());
    if(i<2) button(body,'Skip film',()=>run.crown?finish(run.crown):vote());
  }
  if(run.crown) finish(run.crown); else play(0);
}
