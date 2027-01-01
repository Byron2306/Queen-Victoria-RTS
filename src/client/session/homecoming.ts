import type {Campaign} from './campaign';
import {identity,type RecordEntry} from './company';
import {victories,kingdoms} from './overworld';
import {service,injuries} from '../../sim/brotherhood';

const returns=[
  'The first stone goes into a schoolhouse. For once, nobody asks how thick a wall it will take to stop a shot.',
  'Bramble stops at the orchard gate. There is a whole basket of apples waiting on the other side.',
  'The shield hangs above the kitchen hearth. Every Sunday a small face practises looking brave in it.',
  'The first thing sewn in peacetime is a yellow dress. There is not an inch of regulation red in it.',
  'The map comes out once a year. A fresh flower is pressed beside each little cross.',
  'Inside the chapel bell, beneath the last name, a steady hand writes the date the war ended.',
  'The new maps mark the wells and the apple trees. The old ones stay folded in a coat pocket.',
  'At dawn the oven is hot. There is a loaf on the sill for anyone still making the long walk west.',
  'The shop opens on market day. Anyone wearing army boots gets the first repair for free.',
];

export function companyRoll(run:Campaign){
  const entries=Object.values(run.company);
  const fallen=entries.filter(r=>r.lost&&!r.deserted);
  const departed=entries.filter(r=>r.deserted);
  const returned=entries.filter(r=>!r.lost&&!r.deserted);
  const merit=(r:RecordEntry)=>r.battles.length*4+(service(run.world,r.id).rescues??0)*5+
    (r.medals?.length??0)+Number(!!r.keepsake)*2+Math.min(5,r.kills);
  const candidates=[...returned,...fallen].filter(r=>r.kind!=='king'&&(r.battles.length||r.lost||r.kills||r.medals?.length))
    .sort((a,b)=>merit(b)-merit(a)||a.id.localeCompare(b.id));
  return {fallen,departed,returned,candidates};
}

export function dedicate(run:Campaign,id:string):Campaign|null {
  if(!run.crown||run.crown.tribute!==undefined)return null;
  if(id!=='company'&&!companyRoll(run).candidates.some(r=>r.id===id))return null;
  return {...run,crown:{...run.crown,tribute:id}};
}

export function remembrance(run:Campaign,r:RecordEntry){
  const person=identity(r.id),s=service(run.world,r.id);
  const friend=r.friend&&(r.bond??0)>=3?run.company[r.friend]:undefined;
  const bonds=friend?identity(friend.id).name:'';
  const memory=[...r.memories].reverse().find(line=>!/(Victoria awarded|Fell in service|Kills ·|Lost .* from our company)/.test(line));
  let story=returns[person.face]!;
  if(r.deserted)story='The clerk writes “left the colours” beside the name. Victoria leaves the space for a final address blank.';
  else if(r.lost)story=friend&&!friend.lost&&!friend.deserted?
    bonds+' steps out of line. “I can tell you how we met. I still can’t tell you the last thing we said.”':
    'The herald waits for an answer. At last Victoria answers for the missing voice. “Present.”';
  else if(friend?.lost)story='At the feast, '+person.name+' turns the cup beside them upside down. Nobody takes '+bonds+'’s seat.';
  else if(r.keepsake)story='The quartermaster asks for the last piece of issued kit. “This one stays with me.” '+r.keepsake+' goes home.';
  else if(s.trauma)story='The door of the little room stays open all night. In the morning, for the first time in years, the key is on the inside.';
  else if(s.rescues)story='Someone in the crowd recognises the hands that lifted them from the mud. They walk the last mile together.';
  else if(friend&&!friend.deserted)story=person.name+' and '+bonds+' take the first watch at the west gate. Both are off duty. Neither mentions it.';
  return {person,story,memory,details:[
    r.deserted?'Left at '+r.deserted:r.lost?'Fell at '+r.lost:run.world.brotherhood?.down[r.id]?'Evacuated after victory':'Returned',
    ...(s.path?[s.path]:[]),...(s.rescues?[s.rescues+' rescued']:[]),...(s.scars?[s.scars+' scars']:[]),
    ...(s.wound?[injuries[s.wound].split(' · ')[0]!]:[]),...(bonds?[((r.bond??0)>=6?'Sworn friend · ':'Companion · ')+bonds]:[]),
    ...(r.bequest?[r.bequest]:[]),...(r.keepsake?[(r.lost||r.deserted?'Carried · ':'Carried home · ')+r.keepsake]:[]),
  ]};
}

export function lastLetter(run:Campaign){
  const c=run.world.council!,lands=victories(run);
  const war=lands.filter(m=>m.via==='war').map(m=>kingdoms[m.id]);
  const friends=lands.filter(m=>m.via!=='war').map(m=>kingdoms[m.id]);
  const broken=c.history.find(e=>e.ruling==='Promise broken');
  const kept=c.history.find(e=>e.ruling==='Promise kept');
  const {returned,fallen,departed}=companyRoll(run);
  const reader=run.crown?.tribute&&run.company[run.crown.tribute];
  const name=reader?identity(reader.id).name:'the company';
  const coda:Record<string,string>={
    queen:'Victoria asks the engraver to turn the crown over. Inside the rim, where only she will see it, he cuts the dedication to '+name+'.',
    brother:'At his first audience the new king reads a letter from his sister. It begins with '+name+' and ends with the address of a house in Westhaven.',
    estates:'The clerks leave a margin beside the charter for witnesses. The first entry is a dedication to '+name+'.',
    union:'The first child to cross the old frontier brings a wreath for '+name+'. The guards help her lift it onto the stone.',
    isolde:'At the western milestone Victoria unfastens her last gold pin. The village smith melts it into a little plaque for '+name+'.',
  };
  return {
    road:war.length?'At the border of '+war.join(' and ')+', the tollhouses are still black with smoke. The escort takes down its colours before riding through.':
      friends.length?'From '+friends.join(' and ')+', lanterns come down the road to meet the army. Somewhere in the crowd a fiddle starts up.':'The west gate opens before sunrise.',
    promise:broken?'A petition lies unopened beneath the seal. “'+broken.title+'.” Victoria knows the hand. She writes the apology herself.':kept?kept.title+' · '+kept.outcome:'The courier has one last dispatch. It is a list of the people still on the road.',
    toll:returned.length+' returned · '+fallen.length+' fallen · '+departed.length+' left the colours',
    close:coda[run.crown?.id??'']??'Victoria folds the muster roll and takes it home.',
  };
}
