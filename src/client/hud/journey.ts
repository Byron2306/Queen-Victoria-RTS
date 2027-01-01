import {exportBackup,returnToTitle} from './archive';
import {preferences} from './standard';
import {setCampaign,saveFailed,type Campaign} from '../session/campaign';
import {advance,encounter} from '../session/roads';
import {kingdoms} from '../session/overworld';
import {assetUrl} from '../assets/base-url';
import {regular} from '../../sim/brotherhood';
import {fieldAudio} from '../render/field-audio';

const cities=[[16,49],[50,24],[84,49],[50,62],[50,47]] as const;
export function journey(first:Campaign,enter:(run:Campaign)=>void) {
  if(!first.road) { enter(first);return; }
  let run=first;
  const panel=document.createElement('dialog');
  panel.className='field-guide atlas journey';
  panel.setAttribute('aria-label','The Roads of War');
  for(const type of ['touchstart','touchmove','touchend','pointerdown','pointerup','mousedown','mouseup','wheel']) panel.addEventListener(type,e=>e.stopPropagation());
  panel.oncancel=e=>e.preventDefault();
  const add=<K extends keyof HTMLElementTagNameMap>(parent:HTMLElement,tag:K,text='',css='')=>{
    const el=document.createElement(tag);
    el.textContent=text;el.className=css;parent.append(el);return el;
  };
  const head=add(panel,'header');
  add(head,'h2','The Roads of War');
  const status=add(head,'small');
  const quit=add(head,'button','Save & exit');
  quit.onclick=()=>saveFailed?exportBackup(run):returnToTitle(run);
  const layout=add(panel,'div','','map-layout');
  const map=add(layout,'div','','realm-map');
  const origin=run.road!.from,dest=run.chapter;
  const [x,y]=dest===0?[10,63]:cities[origin]!,[u,v]=cities[dest]!;
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 150 100');
  const line=document.createElementNS('http://www.w3.org/2000/svg','path');
  line.setAttribute('d','M'+x*1.5+' '+y+' Q'+(x+u)*.75+' '+Math.max(24,(y+v)/2-19)+' '+u*1.5+' '+v);
  svg.append(line);map.append(svg);
  const bar=add(map,'div','','road-bar');
  const army=add(map,'div','','road-army');
  army.setAttribute('aria-hidden','true');
  const units=Object.values(run.world.units).filter(regular);
  const art=add(map,'div','','road-art');
  const book=add(layout,'section','','realm-book');
  book.setAttribute('aria-live','polite');
  let animation=0;
  const reduced=preferences.still;
  const move=(start:number,end:number)=>{
    cancelAnimationFrame(animation);
    const length=line.getTotalLength();
    const began=performance.now();
    const margin=army.offsetWidth/2+4;
    function frame(now:number) {
      if(!panel.open) return;
      const t=reduced?1:Math.min(1,(now-began)/1000);
      const p=line.getPointAtLength(length*(start+(end-start)*t)/5);
      army.style.left='clamp('+margin+'px,'+p.x/1.5+'%,calc(100% - '+margin+'px))';
      army.style.top='max(78px,'+p.y+'%)';
      if(t<1) animation=requestAnimationFrame(frame);
    }
    frame(began);
  };
  function draw(from:number) {
    const road=run.road!,step=road.step,s=encounter(run);
    status.textContent=saveFailed?'Unsaved':(dest===0?'Westhaven':kingdoms[origin]+' → '+kingdoms[dest]);
    quit.textContent=saveFailed?'Export backup':'Save & exit';
    bar.textContent=['The summons','Caravan','Ambush','Hidden site','Arrival'][step]+'  ◆  '+run.world.economy.crownPower.victoria+' Crown  ◆  '+units.length+' troops';
    const hidden=step===3&&run.chapter!==4;
    art.classList.toggle('hidden-site',hidden);
    art.style.backgroundPosition='center '+(hidden?run.chapter:s.art)*100/3+'%';
    army.replaceChildren();
    army.style.transform='translate(-50%,-90%) scaleX('+(u<x?-1:1)+')';
    for(const kind of [...units.slice(0,3).map(a=>a.kind),'queen']) {
      const unit=add(army,'i');
      unit.style.backgroundImage='url("'+assetUrl('assets/units/living/victoria-'+kind+'.webp?v=paint2')+'")';
    }
    if(road.escort) {
      const wagon=add(army,'span','','caravan');
      add(wagon,'em');add(wagon,'em');
    }
    move(from,step+1);
    book.replaceChildren();
    book.scrollTop=0;panel.scrollTop=0;
    add(book,'small',step===3?'HIDDEN LOCATION':step===0?'SIDE QUEST':road.escort?'CARAVAN UNDER GUARD':'ROYAL COLUMN');
    add(book,'h3',s.title);
    add(book,'p',s.text,'map-quote');
    s.choices.forEach((choice,i)=>{
      const b=add(book,'button',choice.label,choice.ambush?'war':'march');
      add(b,'small',choice.effect);
      b.disabled=run.world.economy.crownPower.victoria+(choice.money??0)<0;
      b.onclick=()=>{
        const next=advance(run,step,i);
        if(!next) return;
        run=next;
        void fieldAudio.play('cloth',.4,.8);
        if(!run.road) {
          cancelAnimationFrame(animation);
          panel.close();panel.remove();enter(run);return;
        }
        setCampaign(run);
        draw(step+1);
      };
    });
    if(road.log.length) {
      const notes=add(book,'details');
      add(notes,'summary','Journey log');
      road.log.forEach(note=>add(notes,'p',note));
    }
  }
  document.body.append(panel);panel.showModal();
  setCampaign(run);
  draw(run.road!.step);
}
