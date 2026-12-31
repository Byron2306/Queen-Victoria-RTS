import {campaign} from '../session/campaign';
import {captain} from '../../sim/war';
import {likeness} from '../hud/crowns';
import { sky } from '../../sim/wildfire';
import { assetUrl } from '../assets/base-url';
import { kingdoms } from '../session/overworld';
import { chapters } from '../session/campaign';
import { fieldAudio } from './field-audio';
import { opening } from './royal-dialogue';

export function panorama(chapter:number) {
  return assetUrl('assets/battlefield/chapter-'+chapter+'.webp');
}

export {sky};

function weather(chapter:number,round=1) {
  const layer = document.createElement('div');
  const mode=sky(chapter,round);
  layer.className = 'weather '+mode;
  layer.setAttribute('aria-hidden','true');
  for (let i=0;i<(mode==='storm'?44:mode==='mist'?6:22);i++) {
    const fleck = document.createElement('i');
    fleck.style.left = (i*37%101)+'%';
    fleck.style.animationDuration = (mode==='storm'?.62+i%5*.08:mode==='mist'?16+i:5+i%7)+'s';
    if (mode==='mist') fleck.style.top=(i*16)+'%';
    fleck.style.animationDelay = -(i*1.73)+'s';
    layer.append(fleck);
  }
  return layer;
}

export function setClimate(chapter:number,round=1) {
  if (typeof document==='undefined') return;
  const old=document.querySelector('body > .weather');
  if (old?.classList.contains(sky(chapter,round))) return;
  old?.remove();
  document.body.append(weather(chapter,round));
}

export function showOpening(chapter:number) {
  if (typeof document==='undefined') return;
  const mission = chapters[chapter]!;
  const film = document.createElement('dialog');
  film.className = 'story-panel chapter-film';
  film.setAttribute('aria-label',mission.title);
  const image = document.createElement('img');
  image.src = panorama(chapter);
  image.alt = '';
  const heading = document.createElement('header');
  heading.textContent = kingdoms[chapter]!.toUpperCase()+'   ◆   '+mission.rival.toUpperCase();
  const title = document.createElement('h2');
  title.textContent = mission.title;
  const footer = document.createElement('footer');
  footer.textContent = mission.goal;
  const war=campaign?.world.council?.war;
  if(war&&campaign) {
    const boss=captain(campaign.world);
    const seal=document.createElement('aside');
    seal.className='captain-seal';
    likeness(seal,chapter);
    seal.append(boss.name+' · '+boss.power+' R'+war.next);
    film.append(seal);
    if(war.required) footer.textContent+=' Breach '+war.required+' enemy fort'+(war.required>1?'s':'')+' via Siege camp.';
  }
  const skip = document.createElement('button');
  skip.textContent = 'Skip intro  ›';
  const end = ()=>{
    if (!film.open) return;
    film.close();
    film.remove();
  };
  skip.onclick = ()=>{ fieldAudio.scene([],true); end(); };
  film.oncancel = event=>{ event.preventDefault(); skip.click(); };
  film.append(image,weather(chapter),heading,title,footer,skip);
  document.body.append(film);
  film.showModal();
  fieldAudio.scene(opening[chapter]!,true,end);
}
