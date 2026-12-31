import { assetUrl } from '../assets/base-url';
import { identity, type RecordEntry } from '../session/company';
import { cameo } from '../render/company-lines';
import { fieldAudio } from '../render/field-audio';

export function court(awards:RecordEntry[],letter?:string) {
  const panel=document.createElement('dialog');
  panel.className='field-guide court';
  const add=(parent:HTMLElement,tag:string,text:string,css='')=>{
    const el=document.createElement(tag);
    el.className=css;
    el.textContent=text;
    parent.append(el);
    return el;
  };
  const combined=awards.length>0 && !!letter;
  if (awards.length) {
    add(panel,'span','','royal-face queen');
    add(panel,'h2','Honours of the Crown');
    const knights=awards.filter(r=>r.medals?.includes('Order of the Crimson Sword') && r.kind!=='king');
    add(panel,'p',knights.length?
      '“'+knights.map(r=>identity(r.id).name).join(', ')+'. Kneel before your Queen. Rise in the Order of the Crimson Sword.”':
      '“The heralds will name the ground we took. I will name the people who brought us home.”');
    for (const r of awards) {
      const soldier=identity(r.id);
      const row=add(panel,'article','');
      row.append(cameo(soldier));
      const label=add(row,'div','');
      add(label,'strong',soldier.name+' · '+r.rank);
      add(label,'small',r.medals!.join('  ◆  '));
      const salute=add(row,'span','','salute');
      salute.style.backgroundImage='url("'+assetUrl('assets/units/living/victoria-'+r.kind+'.webp?v=paint2')+'")';
    }
    fieldAudio.scene(['crown']);
    void fieldAudio.play('clang',.45,1.2);
  }
  else if (letter) {
    panel.classList.add('missive');
    add(panel,'span','','royal-face shadow');
    add(panel,'h2','The Shadow King remembers');
    add(panel,'p',letter);
    add(panel,'small','His orders change for the next three rounds.');
  }
  const close=add(panel,'button',combined?'Break the Shadow seal  ›':'Return to the field');
  close.onclick=()=>{
    panel.close();
    if (combined) court([],letter);
  };
  panel.onclose=()=>panel.remove();
  document.body.append(panel);
  panel.showModal();
  panel.scrollTop=0;
}
