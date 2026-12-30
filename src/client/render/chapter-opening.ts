import { assetUrl } from '../assets/base-url';
import { chapters } from '../session/campaign';
import { fieldAudio } from './field-audio';
import { opening } from './royal-dialogue';

export function panorama(chapter:number) {
  return assetUrl('assets/battlefield/chapter-'+chapter+'.webp');
}

function weather(chapter:number) {
  const layer = document.createElement('div');
  layer.className = 'weather '+['leaves','snow','sparks'][chapter];
  layer.setAttribute('aria-hidden','true');
  for (let i=0;i<22;i++) {
    const fleck = document.createElement('i');
    fleck.style.left = (i*37%101)+'%';
    fleck.style.animationDuration = (5+i%7)+'s';
    fleck.style.animationDelay = -(i*1.73)+'s';
    layer.append(fleck);
  }
  return layer;
}

export function setClimate(chapter:number) {
  if (typeof document==='undefined') return;
  document.querySelector('body > .weather')?.remove();
  document.body.append(weather(chapter));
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
  heading.textContent = 'CHAPTER  '+['I','II','III'][chapter]+'   ◆   '+mission.rival.toUpperCase();
  const title = document.createElement('h2');
  title.textContent = mission.title;
  const footer = document.createElement('footer');
  footer.textContent = mission.goal;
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
