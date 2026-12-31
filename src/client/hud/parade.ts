import { assetUrl } from '../assets/base-url';
import { miniatureSheets, clips } from '../render/unit-pose';

// A separate preview never queues an order or touches the campaign.
export function parade() {
  const panel=document.createElement('dialog');
  panel.className='field-guide parade';
  const add=(tag:string,text:string)=>{
    const el=document.createElement(tag);
    el.textContent=text;
    panel.append(el);
    return el;
  };
  const close=add('button','Close');
  close.className='dismiss';
  close.onclick=()=>panel.close();
  add('h2','Parade ground');
  const rank=add('section','');
  const buttons=add('nav','');
  const controls=add('footer','');
  let paused=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let frame=0;
  let row:number=clips.travel;
  const names=['Watch','March','Attack','Wound','Fall','Victory','Limp'];
  const figures=miniatureSheets.map(key=>{
    const [side,kind]=key.split('-');
    const figure=document.createElement('figure');
    const image=document.createElement('span');
    image.style.backgroundImage='url("'+assetUrl('assets/units/living/'+key+'.webp?v=paint2')+'")';
    const label=document.createElement('figcaption');
    label.textContent=kind!;
    figure.className=side!;
    figure.append(image,label);
    rank.append(figure);
    return image;
  });
  const render=()=>{
    for (const image of figures) image.style.backgroundPosition=(frame*100/7)+'% '+row/8*100/6+'%';
    for (const [i,b] of Array.from(buttons.children).entries()) b.setAttribute('aria-pressed',String(i===row/8));
  };
  names.forEach((name,i)=>{
    const button=document.createElement('button');
    button.textContent=name;
    button.onclick=()=>{row=i*8;frame=0;render()};
    buttons.append(button);
  });
  const pause=document.createElement('button');
  const step=document.createElement('button');
  const sync=()=>{pause.textContent=paused?'Play':'Pause';};
  pause.onclick=()=>{paused=!paused;sync()};
  step.textContent='Next frame ›';
  step.onclick=()=>{paused=true;sync();frame=(frame+1)%8;render()};
  controls.append(pause,step);
  sync();
  render();
  const timer=window.setInterval(()=>{
    if (!paused) { frame=(frame+1)%8; render(); }
  },125);
  panel.onclose=()=>{window.clearInterval(timer);panel.remove()};
  document.body.append(panel);
  panel.showModal();
}
