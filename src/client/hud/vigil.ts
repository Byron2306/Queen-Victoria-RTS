import {heirloom,type Gear} from '../../sim/spirit';
import {identity,type Company,type RecordEntry} from '../session/company';
import {cameo} from '../render/company-lines';
import {assetUrl} from '../assets/base-url';
import {fieldAudio} from '../render/field-audio';

export function relic(kind:Gear) {
  const icon=document.createElement('i');
  icon.className='relic';
  const index=['square','spurs','bell','clasp'].indexOf(kind);
  icon.style.backgroundPosition=(index%2)*100+'% '+Math.floor(index/2)*100+'%';
  return icon;
}
const key='victoria.hall.v1';
export type Tribute={record:RecordEntry; candle?:boolean};
let temporary:Tribute[]=[];
export function archive():Tribute[] {
  try {
    const entries=JSON.parse(localStorage.getItem(key)??'[]');
    if(Array.isArray(entries) && !temporary.length) return entries.filter(e=>e?.record?.lost);
  } catch { /* Private browsing can disable storage. */ }
  return temporary;
}
function save(entries:Tribute[]) {
  try {localStorage.setItem(key,JSON.stringify(entries));temporary=[];}
  catch {temporary=entries;}
}
// The old campaign roll predates the independent memorial archive.
export function importRoll(company:Company) {
  try {
    if(localStorage.getItem(key)===null && !temporary.length) rememberFallen({},company);
  } catch { /* The original roll remains available in Army. */ }
}
export function rememberFallen(previous:Company,company:Company) {
  const dead=Object.values(company).filter(r=>r.lost && !previous[r.id]?.lost && !r.deserted);
  if(dead.length) save([...dead.map(record=>({record})),...archive()]);
  return dead;
}
const epitaph:Record<string,string>={
  rook:'Where the wall gave way, you stood.',
  knight:'The stable door stands open. Your saddle hangs beside it.',
  pawn:'You took the first step so the rest of us could follow.',
  bishop:'Tonight the bells will ring for you.',
  king:'Your map is folded. We know the road from here.',
};

export function hall(fresh:RecordEntry[]=[],witness?:string) {
  const panel=document.createElement('dialog');
  panel.className='field-guide vigil';
  const all=archive();
  const entries=fresh.length?all.slice(0,fresh.length):all;
  const add=(parent:HTMLElement,tag:string,text:string)=>{
    const el=document.createElement(tag);
    el.textContent=text;
    parent.append(el);
    return el;
  };
  const close=add(panel,'button',fresh.length?'Return to the field':'Close');
  close.className='dismiss';
  close.onclick=()=>panel.close();
  const art=add(panel,'header','');
  art.style.backgroundImage='linear-gradient(90deg,#0e0a17b0,transparent 72%),url("'+assetUrl('assets/ui/vigil.webp')+'")';
  add(art,'small',fresh.length?'THE QUEEN’S VIGIL':'THE ROYAL ARCHIVE');
  add(art,'h2',fresh.length?'At the last watch':'Hall of the Fallen');
  add(art,'p',fresh.length?'“I will carry your name home.”':'In service to the Crown · '+all.length);
  if(!entries.length) add(panel,'p','Every chair at the table is filled. May it stay that way.');
  if(temporary.length) add(panel,'p','Storage unavailable. These names are only held for this session.');
  for(const tribute of entries) {
    const r=tribute.record,soldier=identity(r.id);
    const article=add(panel,'article','');
    const head=add(article,'div','');
    head.append(cameo(soldier));
    const title=add(head,'section','');
    add(title,'strong',soldier.name+' · '+r.kind);
    add(title,'small',r.lost+' · '+r.rank+' · '+r.kills+' kills');
    add(article,'p',epitaph[r.kind]??'The company remembers.');
    if(r.friend && (r.bond??0)>=3) add(article,'small','Companion of '+identity(r.friend).name);
    if(r.bequest) add(article,'small',r.bequest).prepend(relic(r.gear??heirloom(r.kind)));
    if(r.medals?.length) add(article,'small','✦ '+r.medals.join(' · '));
    const light=add(article,'button',tribute.candle?'✦ Candle lit':'Light a candle');
    const kindle=()=>{
      const flame=add(article,'i','');
      flame.className='votive';
      flame.setAttribute('aria-hidden','true');
      article.classList.add('lit');
      light.textContent='✦ Candle lit';
      light.setAttribute('disabled','');
    };
    if(tribute.candle) kindle();
    light.onclick=()=>{tribute.candle=true;kindle();save(all);};
    const book=add(article,'details','');
    add(book,'summary','Read the service book');
    add(book,'p',soldier.trait);
    add(book,'small',r.battles.join(' → '));
    for(const line of r.memories) add(book,'small',line);
  }
  panel.onclose=()=>{fieldAudio.speakers.release(panel);panel.remove();};
  document.body.append(panel);
  panel.showModal();
  if(fresh.length) fieldAudio.scene(witness?['returning',{soldier:identity(witness),take:4}]:['returning'],true);
}
