import {score as music} from '../render/score';
import {companyRoll,dedicate,lastLetter,remembrance} from '../session/homecoming';
import {identity,type RecordEntry} from '../session/company';
import {cameo,words} from '../render/company-lines';
import {briefings,siegeTips} from './briefing';
import {exportBackup,returnToTitle} from './archive';
import {captain,volleyDamage,warReport,type Order} from '../../sim/war';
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
  if(read().council?.chapter===2)music.accompany(panel,'shadow-king');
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
    const damage=volleyDamage(w);
    for(const id of s.gates) {
      const f=fortificationsFor(w)[id];
      if(!f) continue;
      const row=add(body,'div','','siege-row');
      add(row,'span',f.kind+' · row '+(f.cell.y+1)+' · '+f.durability+' HP');
      button(row,'Locate',()=>{panel.close();locate(f.cell);});
      button(row,'Fire −'+damage+' HP · 3 Crown',()=>fire('bombard',id)).disabled=locked||cash<3;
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
  const roll=companyRoll(run);
  panel.classList.add('homecoming');
  function page(art:number,kicker:string,title:string){
    fieldAudio.scene([],true);
    const body=scene(panel,art);
    panel.querySelector('.war-shot div')!.className='home-frame';
    add(body,'small',kicker);
    const h=add(body,'h2',title);
    h.tabIndex=-1;h.focus({preventScroll:true});
    return body;
  }
  function portrait(host:HTMLElement,r:RecordEntry){
    const icon=cameo(identity(r.id));
    if(r.lost||r.deserted)icon.classList.add('absent');
    host.append(icon);
  }
  function account(body:HTMLElement,r:RecordEntry){
    const {person,story,memory,details}=remembrance(run,r);
    const row=add(body,'div','','citation');
    portrait(row,r);
    const info=add(row,'div');
    add(info,'strong',person.name+' · '+r.rank+' '+r.kind);
    add(info,'small',r.battles.length+' battles · '+r.kills+' kills · '+details.join(' · '));
    add(body,'p',story);
    if(memory)add(body,'blockquote',memory);
    if(r.medals?.length)add(body,'p',r.medals.join('   ◆   '),'decorations');
    if(r.battles.length)add(body,'small',r.battles.join('  →  '));
    if(!r.lost&&!r.deserted){
      const take=r.mourns?4:r.battles.length>1?3:0;
      button(body,'Hear '+person.name,()=>{
        fieldAudio.troop({soldier:person,take},true);
        row.querySelector('q')?.remove();
        add(info,'q',words[person.voice]![take]!);
      });
    }
  }
  function register(){
    const body=page(2,'THE COMPANY BOOK   ◆   '+lastLetter(run).toll,'By name, by deed');
    button(body,'Back to epilogue',()=>finish(run.crown!));
    for(const r of [...roll.returned,...roll.fallen,...roll.departed]){
      const entry=add(body,'details');
      const summary=add(entry,'summary');
      portrait(summary,r);
      add(summary,'span',identity(r.id).name+' · '+(r.deserted?'Left the colours':r.lost?'In memory':r.rank+' '+r.kind));
      entry.ontoggle=()=>{
        if(!entry.open||entry.querySelector('article'))return;
        const article=add(entry,'article');
        account(article,r);
        const notes=add(article,'details');
        add(notes,'summary','Field journal · '+r.memories.length);
        for(const note of r.memories)add(notes,'p',note);
      };
    }
  }
  function home(){
    music.cue('west-road');
    const letter=lastLetter(run);
    const body=page(0,'THE COST OF THE CROWN   ◆   I','The road west');
    add(body,'p',letter.road);
    add(body,'p',letter.promise);
    add(body,'strong',letter.toll);
    button(body,'Call the roll',vigil);
    if(run.crown?.tribute)button(body,'Skip to epilogue',()=>finish(run.crown!));
  }
  function vigil(){
    music.cue('last-watch');
    const body=page(1,'THE COST OF THE CROWN   ◆   II',roll.fallen.length?'The names we carry':'The last watch');
    add(body,'p',roll.fallen.length?'The herald begins with the names that drew no pay this morning. Victoria stands until the last one is read.':
      roll.departed.length?'There are no graves to mark tonight. There are still names to call.':'One voice after another answers the roll. The clerk counts again. Then, very carefully, he blows out the memorial candle.');
    for(const r of [...roll.fallen,...roll.departed])account(add(body,'article'),r);
    if(roll.departed.length)add(body,'p','Victoria strikes the bounty from the warrants. “Leave the west gate open.”');
    button(body,'The royal dedication',()=>run.crown?.tribute?tribute():choose());
  }
  function choose(){
    const body=page(2,'THE COST OF THE CROWN   ◆   III','Who should be remembered?');
    add(body,'p','Choose a name for the royal dedication, or honour the whole company. Review the citation before it is engraved.');
    button(body,'Honour the company',()=>preview('company'));
    for(const r of roll.candidates){
      const b=button(body,'',()=>preview(r.id),'nominee');
      portrait(b,r);
      add(b,'span',identity(r.id).name+' · '+(r.lost?'In memory':r.rank)+' · '+r.battles.length+' battles');
    }
  }
  function preview(id:string){
    const r=run.company[id];
    const body=page(2,'THE ROYAL DEDICATION',r?identity(id).name:'The royal company');
    if(r){
      const row=add(body,'div','','citation');
      portrait(row,r);
      add(row,'strong',r.rank+' '+r.kind+' · '+r.battles.length+' battles · '+r.kills+' kills');
      add(body,'p',r.lost?'The medal will rest on the chair kept for '+identity(id).name+'.':'Victoria will call '+identity(id).name+' forward to receive the medal.');
      if(r.medals?.length)add(body,'p',r.medals.join('   ◆   '),'decorations');
    }
    else add(body,'p','“For all who carried the colours, and for those who carried the wounded when both hands were needed.”');
    add(body,'small','The dedication is permanent for this campaign.');
    button(body,'Engrave & save',()=>{
      const next=dedicate(run,id);
      if(!next)return;
      run=next;setCampaign(next);void fieldAudio.play('hammer',.5,.8);tribute();
    });
    button(body,'Choose again',choose);
  }
  function tribute(){
    const r=run.company[run.crown!.tribute!];
    const body=page(2,'THE ROYAL DEDICATION',r?.lost?'A medal on an empty chair':r?'One step forward':'Shoulder to shoulder');
    if(r){
      add(body,'p',r.lost?'Victoria lays the ribbon across the empty chair. “Leave it here until the doors close.”':
        'The clasp catches on a thread. Victoria frees it herself. “There. Now tell me what you’ll do tomorrow.”');
      account(body,r);
    }else {
      add(body,'p','The company leaves the dais together. A single ribbon is sewn into the standard, long enough to carry every name.');
      const row=add(body,'div','','honour-line');
      for(const soldier of [...roll.returned,...roll.fallen,...roll.departed])portrait(row,soldier);
    }
    if(saveFailed)add(body,'strong','Dedication unsaved. Export a backup from the epilogue.');
    button(body,'One year later',letter);
  }
  function letter(){
    const body=page(3,'THE COST OF THE CROWN   ◆   IV','One year later');
    add(body,'p',lastLetter(run).close);
    add(body,'blockquote',roll.fallen.length?'“I still count them when I hear boots on the stairs.” — Victoria':
      '“He still leaves two lights in the window. I still hurry home.” — Victoria');
    button(body,'View epilogue',()=>finish(run.crown!));
  }
  function finish(king:Crown) {
    music.cue(king.id==='queen'?'coronation':king.id==='isolde'?'shadow-king':king.id==='union'?'privy-garden':king.id==='brother'?'west-road':'cartographer');
    fieldAudio.scene([],true);
    const body=scene(panel,king.art,true);
    add(body,'small','THE WAR OF CROWNS   ◆   EPILOGUE');
    add(body,'h2',king.ruler);
    add(body,'p',king.story);
    add(body,'p',ending(run));
    for(const note of roadEpilogue(run.world)) add(body,'p',note);
    if(saveFailed) add(body,'strong','Crown not saved. Browser storage unavailable.');
    add(body,'strong',lastLetter(run).toll);
    if(king.tribute)add(body,'p',lastLetter(run).close);
    button(body,king.tribute?'Replay homecoming':'Honour the company',home);
    button(body,'Company book',register);
    button(body,'Replay finale',()=>play(0));
    button(body,'Export backup',()=>exportBackup(run));
    button(body,'Return to title',()=>returnToTitle(run));
  }
  function vote(pending?:Crown) {
    music.cue('first-command');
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
        run=next;setCampaign(next);void fieldAudio.play('clang',.45,.75);home();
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
    music.cue(i===2?'first-command':'shadow-king');
    fieldAudio.scene([],true);
    const body=scene(panel,i);
    add(body,'small','THE WAR OF CROWNS   ◆   '+(i+1)+' / 3');
    add(body,'h2',['The last breach',royal?'The King falls':'The surrender','The fifth bell'][i]!);
    add(body,'p',[royal?'Victoria’s guard reaches the keep. The black standard drops into the ash.':'Four lanterns burn above the valley. One by one the gunners abandon their posts.',
      royal?'His sword strikes the stones. Beneath his gauntlet Victoria finds the key to the cells.':'“Take your brother,” says the King. “See what your lords have done in your name.”',
      run.world.council?.quest?.status==='fulfilled'?'The fifth bell sounds. The prince walks out behind the last prisoner.':'“You came.” Her brother looks past her at the iron doors. “Tell me we have time for the others.”'][i]!);
    button(body,i===2?(run.crown?'The road west':'Convene the Estates'):'Continue',()=>i<2?play(i+1):run.crown?home():vote());
    if(i<2) button(body,'Skip film',()=>run.crown?finish(run.crown):vote());
  }
  if(run.crown) finish(run.crown); else play(0);
}
