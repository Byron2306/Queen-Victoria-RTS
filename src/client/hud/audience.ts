import {score as music} from '../render/score';
import {briefings,embassyTips,successionTips} from './briefing';
import {kingdoms} from "../session/overworld";
import {claims,envoys,realms,claimant,proposals,type Realm,type Edict} from '../../sim/dynasty';
import {web,trust,letter,names,secrets,operations,pactBenefits} from '../../sim/intrigue';
import {advisers,audience,houses,ruling,terms,type House,type Seal,type Writ} from '../../sim/council';
import type {WorldState} from '../../sim/types';
import {assetUrl} from '../assets/base-url';
import {fieldAudio} from '../render/field-audio';

export function openCourt(read:()=>WorldState,commit:(action:Seal)=>string,queued:boolean,succession=false) {
  const guide=briefings();
  const panel=document.createElement('dialog');
  panel.className='field-guide audience';
  panel.setAttribute('aria-label','The Royal Court');
  const add=<K extends keyof HTMLElementTagNameMap>(parent:HTMLElement,tag:K,text='',css='')=>{
    const el=document.createElement(tag);
    if(css) el.className=css;
    el.textContent=text;
    parent.append(el);
    return el;
  };
  const button=(parent:HTMLElement,text:string,run:()=>void,css='')=>{
    const b=add(parent,'button',text,css);
    b.onclick=run;
    return b;
  };
  const portrait=(parent:HTMLElement,h:House)=>{
    const icon=add(parent,'i','','counsellor');
    const i=houses.indexOf(h);
    icon.style.backgroundPosition=(i%2)*100+'% '+Math.floor(i/2)*100+'%';
  };
  let tab:'Petitions'|'Whispers'|'Dynasty'|'Houses'|'Chronicle'=succession?'Dynasty':'Petitions';
  let edict:Edict|undefined;
  let realm:Realm=read().council!.dynasty?.embassy??'Fjords';
  let view:'Embassy'|'Succession'=succession||read().council!.dynasty?.rebels?'Succession':'Embassy';
  let selected:House=read().council!.plot??'Ashford';
  let pending:Writ|undefined;
  let notice='';
  const decide=(action:Seal)=>{
    const error=commit(action);
    if(error) {pending=undefined;notice=error;render();return;}
    void fieldAudio.play('cloth',.65,.8);
    const c=read().council!;
    const record=c.history[0]!;
    notice=record.ruling+' · '+record.outcome;
    pending=undefined;
    if('house' in action) {
      selected=action.house;
      tab='Houses';
    }
    render();
  };
  function render() {
    const w=read(),c=w.council!,p=audience(w),n=web(c);
    panel.replaceChildren();
    const header=add(panel,'header');
    header.style.backgroundImage='linear-gradient(90deg,#120c19e8,#230e1777 58%,#180f1c33),url("'+assetUrl(tab==='Dynasty'?'assets/ui/dynasty.webp':tab==='Whispers'?'assets/ui/velvet.webp':'assets/ui/chamber.webp')+'")';
    button(header,'Close',()=>panel.close(),'dismiss');
    add(header,'small','ROUND '+w.turn.round+'    ◆    '+w.economy.crownPower.victoria+' CROWN');
    add(header,'h2',tab==='Dynasty'?'A Crown Divided':tab==='Whispers'?'The Velvet Dagger':'The Royal Court');
    const nav=add(panel,'nav');
    for(const name of ['Petitions','Whispers','Dynasty','Houses','Chronicle'] as const) {
      const b=button(nav,name,()=>{tab=name;edict=undefined;pending=undefined;notice='';render();});
      b.setAttribute('aria-pressed',String(name===tab));
      if(name==='Whispers' && !n.ending) b.className='urgent-letter';
    }
    const body=add(panel,'section','','court-body');
    if(notice) add(body,'p',notice,'court-notice').setAttribute('role','status');
    if(c.plot && tab!=='Whispers' && tab!=='Dynasty') add(body,'p','Conspiracy · '+c.plot+' · '+advisers[c.plot][4],'court-danger');
    const waiting=houses.filter(h=>c.loyalty[h]<=25 && h!==c.plot);
    if(waiting.length && tab!=='Whispers' && tab!=='Dynasty') add(body,'small','Plotting next · '+waiting.join(', '));
    if(n.leak && tab!=='Dynasty') add(body,'p',names[n.leak]+' leaked your routes · Shadow scouts see within four squares this battle.','court-danger');
    if(n.silenced && tab!=='Whispers' && tab!=='Dynasty') add(body,'p',n.ending!,'court-danger');
    if(c.favour && c.favour!==n.silenced && tab!=='Whispers' && tab!=='Dynasty') add(body,'p','Sworn · '+c.favour+' · '+advisers[c.favour][3],'court-blessing');
    if(queued && tab!=='Chronicle') add(body,'p','Commit or undo queued orders before sealing a decision.','court-danger');
    if(tab==='Dynasty' && c.dynasty) {
      const d=c.dynasty,score=claims(c);
      const menu=add(body,'div','','royal-menu');
      for(const side of ['Embassy','Succession'] as const) {
        const b=button(menu,side,()=>{view=side;edict=undefined;notice='';render();});
        b.setAttribute('aria-pressed',String(view===side));
      }
      const status=d.settled??(d.rebels?'Rebellion':(d.heir?claimant(d,d.heir):'No heir')+' · Vote R'+d.due);
      add(menu,'small',status+' · '+score.royal+' vs '+score.rival,d.rebels||(!d.settled&&score.royal<=score.rival)?'court-danger':'');
      const cameo=(host:HTMLElement,i:number)=>{
        const icon=add(host,'i','','envoy');
        icon.style.backgroundImage='url("'+assetUrl('assets/ui/envoys.webp')+'")';
        icon.style.backgroundPosition=(i%2)*100+'% '+Math.floor(i/2)*100+'%';
      };
      if(view==='Embassy') {
        const cards=add(body,'div','','envoys');
        realms.forEach((r,i)=>{
          const b=button(cards,'',()=>{realm=r;edict=undefined;notice='';render();});
          b.setAttribute('aria-pressed',String(realm===r));
          cameo(b,i);
          const label=add(b,'span');
          add(label,'b',r);
          add(label,'small',envoys[r].name);
          add(label,'small',d.relations[r]+' / 100'+(d.wars?.includes(r)?' · WAR':'')+(d.spouse===r?' · Wed':'')+(d.treaty===r?' · Ally':''));
        });
        const e=envoys[realm];
        if(d.wars?.includes(realm)) add(body,'p','War declared · The embassy has withdrawn for the campaign.','court-danger');
        else add(body,'p','“'+e.line+'”','quote');
        add(body,'b',e.offer+'   ◆   '+e.vow);
        add(body,'small',(d.treaty?'Treaty with '+d.treaty:'Treaty needs 35 relations')+' · '+(d.spouse?'Married to '+envoys[d.spouse].name:'Marriage needs a treaty and 65 relations')+' · Treaty with a sworn '+e.patron+' gives +5 support.');
      } else {
        const row=add(body,'div','','court-review');
        cameo(row,3);
        const bio=add(row,'div');
        add(bio,'h3','Duchess Isolde');
        add(bio,'p','“Your brother has a birthright. I have the keys to the granaries.”','quote');
        add(bio,'small',d.rebels?'Defeat the red-ringed rebels or pay for peace. '+d.rebels.length+' remain.':
          d.settled?'The ruling stands for this battle.':'Name an heir and lead at dusk on round '+d.due+'. A tie, defeat or vacant throne brings rebels. Naming Isolde guarantees peace.');
        add(body,'p','Royal support '+score.royal+' · Isolde '+score.rival+' · '+(d.heir?'Heir — '+claimant(d,d.heir):'No heir named'));
        add(body,'small','Each loyal house (70+) adds 5 support. Each hostile house (25 or less) gives Isolde 10. A plot and a silenced adviser each give her 8.');
      }
      const offers=proposals(w).filter(({action:a})=>'realm' in a?view==='Embassy'&&a.realm===realm:view==='Succession');
      const current=offers.find(o=>JSON.stringify(o.action)===JSON.stringify(edict));
      if(current) {
        const box=add(body,'article');
        add(box,'b',current.label+' · '+current.price+' Crown');
        add(box,'p',current.effect);
        button(box,'Seal & save',()=>{edict=undefined;decide(current.action);},'seal');
        button(box,'Cancel',()=>{edict=undefined;render();});
      } else if(offers.length) {
        const used=d.used===w.turn.round;
        if(used) add(body,'small','Diplomacy resumes next round.','court-blessing');
        const choices=add(body,'div','','royal-actions');
        for(const o of offers) {
          const b=button(choices,o.label+(o.price?' · '+o.price+' Crown':''),()=>{edict=o.action;render();});
          b.disabled=queued||used||o.price>w.economy.crownPower.victoria;
          b.title=o.effect;
        }
        if(!used) add(body,'small','One act per round · Review before sealing.');
      }
    } else if(tab==='Whispers') {
      const [title,text]=letter(c);
      const caseFile=add(body,'div','','case-file');
      const dossier=add(caseFile,'section');
      const lead=add(dossier,'div','','court-review');
      portrait(lead,n.target);
      const subject=add(lead,'div');
      add(subject,'small',n.ending?'CASE CLOSED':'ASSASSINATION · BY ROUND '+n.due);
      add(subject,'h3',title);
      add(subject,'b','Target · '+advisers[n.target][0]);
      if(n.ending) add(dossier,'p',n.ending,n.silenced?'court-danger':'court-blessing');
      else add(dossier,'p','If the blade strikes, '+names[n.target]+' is wounded. Their oath and pact are lost for this battle.');
      if(n.source) {
        add(dossier,'p',text,'quote');
        add(dossier,'strong','Handler · '+advisers[n.source][0]+' · '+trust(n,n.source)+' trust');
        if(n.proof) add(dossier,'p',secrets[n.source]);
      } else if(!n.ending) add(dossier,'small','A sealed order has surfaced. Intercept it, then trace the seal to unlock three responses.');
      if(n.pact) add(dossier,'p','Private oath · '+names[n.pact]+' · '+pactBenefits[n.pact],'court-blessing');
      if(n.agent) add(dossier,'p','Double agent · '+names[n.agent]+' reveals ground within four squares.','court-blessing');
      const options=add(caseFile,'section','','spy-actions');
      const spent=n.used===w.turn.round;
      add(options,'small',spent?'Operation spent · Return next round':'One operation per round · Saves immediately');
      for(const move of operations(w)) {
        const b=button(options,'',()=>decide(move.action));
        b.disabled=queued||spent||move.cost>w.economy.crownPower.victoria;
        add(b,'b',move.label+(move.cost?' · '+move.cost+' Crown':''));
        add(b,'small',move.result);
      }
      if(!n.pact) add(options,'small','At 55 trust, an adviser can make a private pact alongside your public oath. Below 45, allies and agents leak your routes.');
    } else if(tab==='Petitions') {
      if(!p) {
        add(body,'h3','The chamber stands adjourned');
        add(body,'p',c.next>w.turn.round?'Next audience in round '+c.next+'.':'No petitions await. New losses and captures can bring the houses back.');
        button(body,'Review house loyalty',()=>{tab='Houses';render();});
      } else if(pending) {
        const choice=pending;
        const plan=ruling(c,p,choice);
        const review=add(body,'div','','court-review');
        portrait(review,choice.house);
        const detail=add(review,'section');
        add(detail,'small',advisers[choice.house][0]+' · House '+choice.house);
        add(detail,'h3',choice.label);
        add(detail,'strong',terms(choice,w.economy.crownPower.obsidian));
        add(body,'p',plan.changes.join('   ·   '));
        if(plan.plot) add(body,'p',plan.plot+' will conspire · '+advisers[plan.plot][4],'court-danger');
        const others=houses.filter(h=>plan.loyalty[h]<=25 && h!==plan.plot);
        if(others.length) add(body,'small','Next in line · '+others.join(', '));
        if(!c.favour && n.silenced!==choice.house && plan.loyalty[choice.house]>=70) add(body,'p','Oath available · '+advisers[choice.house][3],'court-blessing');
        for(const h of new Set([n.pact,n.agent])) {
          if(h && h!==choice.house && p.choices.some(o=>o.house===h) && trust(n,h)<52)
            add(body,'p',names[h]+' will betray you and leak your routes.','court-danger');
        }
        const shortfall=-(choice.crown??0)-w.economy.crownPower.victoria;
        button(body,'Reconsider',()=>{pending=undefined;render();});
        button(body,shortfall>0?'Need '+shortfall+' more Crown':'Seal ruling & save',()=>decide({petition:p.id,house:choice.house}),'seal').disabled=queued||shortfall>0;
      } else {
        add(body,'h3',p.title);
        add(body,'p',p.text);
        const choices=add(body,'div','','court-choices');
        for(const choice of p.choices) {
          const b=button(choices,'',()=>{pending=choice;render();});
          portrait(b,choice.house);
          const copy=add(b,'span');
          add(copy,'small',choice.house+' · '+c.loyalty[choice.house]);
          add(copy,'b',choice.label);
          add(copy,'small',terms(choice,w.economy.crownPower.obsidian));
        }
        add(body,'small','Choose an adviser to review the consequences. Sealing a ruling saves immediately.');
      }
    } else if(tab==='Houses') {
      const row=add(body,'div','','court-houses');
      for(const h of houses) {
        const b=button(row,'',()=>{notice='';selected=h;render();});
        b.setAttribute('aria-pressed',String(h===selected));
        portrait(b,h);
        const info=add(b,'span');
        add(info,'b',h+' · '+c.loyalty[h]);
        const meter=add(info,'meter');
        meter.max=100;meter.low=26;meter.high=70;meter.optimum=100;meter.value=c.loyalty[h];
        meter.setAttribute('aria-label',h+' loyalty');
      }
      const [name,role,line,benefit,danger]=advisers[selected];
      if(!c.favour && n.silenced!==selected && c.loyalty[selected]>=70) button(body,'Swear '+selected+' for this battle',()=>decide({invoke:selected}),'seal oath').disabled=queued;
      add(body,'h3',name+' · '+role);
      const memory=n.memory[selected];
      add(body,'p','Trust '+trust(n,selected)+' · “'+(memory?.notes[0]??line)+'”','quote');
      if(memory?.notes.length) {
        const book=add(body,'details');
        add(book,'summary','Private correspondence · '+memory.notes.length);
        add(book,'p',line);
        for(const note of memory.notes) add(book,'small',note);
      }
      add(body,'p','At 70 loyalty · '+benefit,'court-blessing');
      add(body,'p','At 25 or less · '+danger,'court-danger');

      add(body,'small','One house may serve each battle. One plot acts at a time. Loyalty and plots carry into the next chapter.');
    } else {
      add(body,'h3','The book of seals');
      if(!c.history.length) add(body,'p','No rulings have been sealed.');
      for(const record of c.history) {
        const entry=add(body,'article');
        add(entry,'small',kingdoms[record.chapter]+(record.round?' · Round '+record.round:' · On the road')+' · '+record.title);
        add(entry,'strong',record.ruling);
        add(entry,'small',record.outcome);
      }
    }
    if(!pending&&!edict){
      const open=(next:typeof tab,side:typeof view='Embassy')=>{
        tab=next;view=side;notice='';render();
        panel.querySelector<HTMLButtonElement>('nav [aria-pressed=true]')?.focus();
      };
      if(tab==='Petitions'||tab==='Houses'){
        guide(body,'court',[
          ['Hear a petition',p?'Choose an adviser to preview the price and loyalty changes. Reconsider is free. Seal ruling & save commits the choice.':'No petition awaits. Inspect Houses for loyalty or open Whispers to investigate threats.'],
          ['House loyalty','At 70 loyalty a house can swear an oath for this battle. At 25 or below it risks plotting. Choose a portrait in Houses to read its benefit.'],
          ['Before you give orders',queued?'You can inspect the court now. Undo or resolve troop orders before sealing a decision.':'A petition, a secret operation and a diplomatic act are separate. Check Whispers for threats and Dynasty for the vote.'],
        ],tab==='Houses'?['Meet envoys',()=>open('Dynasty')]:['Inspect houses',()=>open('Houses')]);
      }else if(tab==='Whispers'){
        guide(body,'whispers',[
          ['The secret network',n.ending?'Read the outcome below. A private pact can strengthen your army alongside its public oath.':'Protect '+names[n.target]+' by round '+n.due+'. Intercept the order, trace the seal and choose a response.'],
          ['One operation per round','Read the cost first. A spy operation saves immediately. Trust below 45 risks a leak. At 55 you can seek a pact.'],
        ],['Meet envoys',()=>open('Dynasty')]);
      }else if(tab==='Dynasty'&&c.dynasty){
        if(view==='Embassy')guide(body,'embassy',embassyTips(w,realm),['Inspect succession',()=>open('Dynasty','Succession')]);
        else guide(body,'succession',successionTips(w),['Visit embassy',()=>open('Dynasty')]);
      }
    }
    panel.scrollTop=0;
    if(edict) panel.querySelector('article')?.scrollIntoView({block:'nearest'});
  }
  render();
  panel.onclose=()=>panel.remove();
  document.body.append(panel);
  music.accompany(panel,'privy-garden');
  panel.showModal();
}
