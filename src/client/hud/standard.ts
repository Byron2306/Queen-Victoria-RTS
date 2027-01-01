import {resetBriefings} from './briefing';
import {score} from '../render/score';
import {showGuide} from './field-guide';

const key='victoria.access.v1';
export const options = {
  large:'Large menu text',
  contrast:'High contrast',
  still:'Reduced motion',
  light:'Light effects',
  confirm:'Confirm before resolving orders',
  mute:'Mute all sound',
};
export type Setting=keyof typeof options;
export const preferences:Record<Setting,boolean>={
  large:false,contrast:false,still:typeof window!=='undefined'&&!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  light:false,confirm:false,mute:false,
};
const keys=Object.keys(options) as Setting[];
function apply() {
  for(const k of keys) document.documentElement.classList.toggle('royal-'+k,preferences[k]);
}
export function initStandard(){
  try {
    const saved=JSON.parse(localStorage.getItem(key)??'{}');
    for(const k of keys) if(typeof saved[k]==='boolean') preferences[k]=saved[k];
  } catch { /* Private browsing can disable storage. */ }
  apply();
  // Give the existing campaign books accessible names as their headings change.
  new MutationObserver(records=>{
    for(const record of records) for(const el of Array.from(record.addedNodes)) {
      if(!(el instanceof HTMLDialogElement)||el.hasAttribute('aria-label')) continue;
      const heading=el.querySelector('h2,h1,h3');
      if(heading){heading.id||='royal-heading-'+(++serial);el.setAttribute('aria-labelledby',heading.id);}
    }
  }).observe(document.body,{childList:true});
}
let serial=0;
export function savePreference(k:Setting,on:boolean){
  preferences[k]=on;
  apply();
  try {localStorage.setItem(key,JSON.stringify(preferences));return true;} catch {return false;}
}
export function standard(changed:(k:Setting)=>void){
  const pane=document.createElement('dialog');
  pane.className='field-guide standard';
  pane.setAttribute('aria-label','The Royal Standard');
  pane.innerHTML='<button class="dismiss">Done</button><h2>The Royal Standard</h2><p>Display, sound &amp; controls</p>';
  pane.querySelector('button')!.onclick=()=>pane.close();
  const note=document.createElement('p');
  note.role='status';
  for(const k of keys){
    const b=document.createElement('button');
    b.type='button';
    b.textContent=options[k];
    b.setAttribute('aria-pressed',String(preferences[k]));
    b.onclick=()=>{
      const saved=savePreference(k,!preferences[k]);
      b.setAttribute('aria-pressed',String(preferences[k]));
      changed(k);
      note.textContent=saved?'Saved on this device.':'Storage unavailable. Changes last until reload.';
    };
    pane.append(b);
  }
  score.controls(pane);
  const reset=document.createElement('button');
  reset.textContent='Replay campaign guides';
  reset.onclick=()=>{resetBriefings();note.textContent='Guides will reopen when you visit each screen.'};
  pane.append(reset,note);
  pane.insertAdjacentHTML('beforeend','<p>Use light effects to hide weather particles and battle sparks. Reduced motion also quiets idle animations and close-ups. Weather rules stay active.</p><p>Drag to pan, pinch to zoom or use the − and + buttons. Open Orders to choose troops and destinations by name.</p><p>Keyboard · O opens Orders, U undoes an order, Home centres Victoria, + and − zoom, arrows pan. Tab and Enter operate menus.</p>');
  pane.onclose=()=>pane.remove();
  document.body.append(pane);
  pane.showModal();
}

export function confirmTurn(count:number,commit:()=>void){
  if(!preferences.confirm) return commit();
  showGuide({title:count?'Commit orders?':'Pass this round?',lines:[count?count+' queued. The Shadow King will respond.':'No orders queued. The enemy will still act.'],
    actions:[{label:'Keep planning',run:()=>{}},{label:count?'Resolve round':'Pass round',run:commit}]});
}
