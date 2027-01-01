import {claims,envoys} from '../../sim/dynasty';
import {wonChapter,type Campaign} from './campaign';
import {victories} from './overworld';

export interface Crown {tribute?:string;id:string;title:string;ruler:string;story:string;art:number}
export function claimants(run:Campaign) {
  const w=run.world,c=w.council!,d=c.dynasty!,votes=claims(c);
  const allies=victories(run).filter(m=>m.via!=='war').length;
  const promises=c.history.filter(e=>e.ruling==='Promise kept').length;
  const proof=c.history.filter(e=>e.round===0&&['Search the ruins','Light a vigil'].includes(e.ruling)).length;
  const mandate=votes.royal+5*allies+3*promises;
  const opposition=votes.rival+5*(d.wars?.length??0);
  const challenged=mandate<=opposition||d.heir==='Isolde';
  const options:{crown:Crown;lock:string}[]=[];
  function offer(id:string,title:string,ruler:string,story:string,art:number,lock=''){
    options.push({crown:{id,title,ruler,story,art},lock});
  }
  offer('queen','Keep the crown','Queen Victoria',challenged?
    'The guards bar the doors. Victoria takes the crown without a vote. By morning the eastern lords have struck their colours.':
    'Victoria invites the families of the fallen to stand beside her. The first law of her new reign ends the levy of children.',0);
  offer('brother','Yield the throne','Victoria’s brother','He sets the prison key beside the royal seal. His first order names every prisoner who never came home.',1,
    d.heir==='Brother'||c.quest?.status==='fulfilled'||proof>=3?'':'Name your brother heir, keep the Fifth Bell promise or uncover three hidden sites.');
  offer('union','Unite two courts','Victoria and '+(d.spouse?envoys[d.spouse].name:'her consort'),
    'Two crowns, one table. The old frontier becomes a market. The first caravan crosses without a guard.',2,
    !d.spouse?'Requires a royal marriage.':d.heir!=='Consort'&&allies<2?'Name the consort heir or secure two peaceful passages.':'');
  offer('estates','Bind the crown to law','Victoria under the Estates',
    'Victoria kneels to sign the charter before she rises to be crowned. From this day the houses must vote before any army marches.',0,
    d.heir==='Estates'||promises>=3?'':'Name the Estates or keep three promises.');
  offer('isolde','Accept the rival claim','Queen Isolde','Isolde releases the royal family in exchange for the seal. Victoria rides west at first light. No bells follow her.',3,
    challenged?'':'Isolde must be heir or match the royal mandate.');
  return {options,mandate,opposition,promises,allies,proof};
}
export function crown(run:Campaign,id:string):Campaign|null {
  if(run.crown||run.road||run.chapter!==2||!wonChapter(2,run.world)) return null;
  const choice=claimants(run).options.find(o=>o.crown.id===id);
  if(!choice||choice.lock) return null;
  return {...run,crown:choice.crown};
}
