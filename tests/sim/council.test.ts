import {placeUnit} from '../../src/sim/world';
import {expect,it,vi} from 'vitest';
import {beginChapter,readCampaign} from '../../src/client/session/campaign';
import {createPhase6SkirmishWorld} from '../../src/client/session/skirmish';
import {audience,seal,houses,type House} from '../../src/sim/council';
import {companyDamage} from '../../src/sim/brotherhood';
import {settleSpirit,morale} from '../../src/sim/spirit';
import {computeFactionVisibleCells} from '../../src/sim/vision';
import {applyCrownIncome,projectedIncome} from '../../src/sim/economy';
import type {WorldState} from '../../src/sim/types';

const start=beginChapter();
const w=start.world;
const kit='victoria-pawn-a';
const foe='obsidian-pawn-a';
const wait=(x:WorldState):WorldState=>({...x,turn:{...x.turn,round:x.turn.round+2}});
const rule=(x:WorldState,house:House)=>seal(x,{house,petition:audience(x)!.id})!;
const auction=rule(w,'Vale');
const oath=seal(auction,{invoke:'Vale'})!;
const plot=rule(wait(oath),'Vesper');

it('charges the stated price, changes morale and refuses duplicate and unaffordable seals',()=>{
  expect(auction.economy.crownPower.victoria).toBe(16);
  expect(morale(auction,kit)).toBe(57);
  expect(auction.council?.loyalty).toEqual({Ashford:35,Vale:70,Mere:35,Vesper:50});
  expect(start.start.council?.loyalty.Vale).toBe(50);
  expect(audience(auction)).toBeUndefined();
  expect(seal(auction,{petition:'grain',house:'Vale'})).toBeNull();
  expect(seal(w,{petition:'grain',house:'Vesper'})).toBeNull();
  expect(rule({...w,economy:{crownPower:{victoria:1,obsidian:10}}},'Ashford')).toBeNull();
  expect(seal({...w,turn:{...w.turn,phase:'shadow_command'}},{petition:'grain',house:'Vale'})).toBeNull();
  expect(audience(createPhase6SkirmishWorld())).toBeUndefined();
});
it('honours only one sworn house per battle and includes its stipend in the treasury',()=>{
  expect(seal(w,{invoke:'Vale'})).toBeNull();
  expect(seal(plot,{invoke:'Vesper'})).toBeNull();
  expect(projectedIncome(oath,'victoria')).toBe(2);
  expect(applyCrownIncome(oath).state.economy.crownPower.victoria).toBe(18);
  expect(applyCrownIncome(oath).state.economy.crownPower.obsidian).toBe(10);
  expect(oath.council?.history).toHaveLength(2);
});
it('serialises rival plots, lifts penalties and carries unresolved intrigue through chapters',()=>{
  expect(plot.council?.plot).toBe('Ashford');
  expect(companyDamage(plot,kit,foe,10)).toBe(8);
  const opening=beginChapter(1,plot);
  expect(opening.world.council?.favour).toBeUndefined();
  expect(opening.world.council?.loyalty).toEqual(plot.council?.loyalty);
  expect(audience(opening.world)?.title).toBe('Steel without an edge');
  const pardon=rule(opening.world,'Ashford');
  expect(pardon.council?.plot).toBe('Mere');
  expect(pardon.council?.loyalty.Ashford).toBe(55);
  expect(companyDamage(pardon,kit,foe,10)).toBe(10);
  expect(opening.start.council?.plot).toBe('Ashford');
  const expose=rule(wait(pardon),'Ashford');
  expect(expose.council?.plot).toBeUndefined();
  expect(audience(wait(expose))?.id).toBe('ferry');
});
it('applies the four houses to the correct army',()=>{
  const support=(house:House)=>seal({...w,council:{...w.council!,loyalty:{...w.council!.loyalty,[house]:75}}},{invoke:house})!;
  const defy=(plot:House)=>({...w,council:{...w.council!,plot}});
  expect(companyDamage(support('Ashford'),kit,foe,10)).toBe(12);
  expect(companyDamage(support('Ashford'),foe,kit,10)).toBe(10);
  expect(projectedIncome(defy('Vale'),'obsidian')).toBe(2);
  expect(morale(settleSpirit(w,support('Mere')),kit)-morale(settleSpirit(w,defy('Mere')),kit)).toBe(10);
  for(const faction of ['victoria','obsidian'] as const) {
    const assisted=faction==='victoria'?support('Vesper'):defy('Vesper');
    const forward=(field:WorldState)=>placeUnit(field,{id:'scout',faction,kind:'pawn',position:{x:15,y:10}});
    const base=computeFactionVisibleCells(forward(w),faction);
    const seen=computeFactionVisibleCells(forward(assisted),faction);
    expect(seen.size).toBeGreaterThan(base.size);
    for(const tile of base) expect(seen.has(tile)).toBe(true);
  }
});
it('responds to service records and loads pre-court campaigns without discarding soldiers',()=>{
  const grieving={...w,brotherhood:{down:{},records:{[kit]:{guilt:'friend'}}}};
  expect(audience(grieving)?.id).toBe('mourning');
  const {council,...legacy}=grieving;
  let save=JSON.stringify({...start,world:legacy,start:legacy});
  vi.stubGlobal('localStorage',{getItem:()=>save});
  try {
    const old=readCampaign()!;
    expect(old.world.council).toEqual(council);
    expect(old.world.brotherhood?.records[kit]?.guilt).toBe('friend');
    save=JSON.stringify({...start,world:plot});
    expect(readCampaign()?.world.council).toEqual(plot.council);
  } finally {vi.unstubAllGlobals();}
});
it('each chapter offers distinct cases and legal rulings even at zero Crown',()=>{
  const seen=new Set<string>();
  for(let chapter=0;chapter<3;chapter++) {
    const opening=beginChapter(chapter).world;
    const council=opening.council!;
    const resolved:string[]=[];
    for(let i=0;i<3;i++) {
      const x={...opening,council:{...council,resolved},economy:{crownPower:{victoria:0,obsidian:0}}};
      const p=audience(x)!;
      expect(p.choices.some(o=>seal(x,{house:o.house,petition:p.id}))).toBe(true);
      for(const option of p.choices) expect(houses).toContain(option.house);
      resolved.push(p.id);
      seen.add(p.id);
    }
  }
  expect(seen.size).toBe(9);
});
it('gives real prisoners priority without releasing them or repeating the petition',()=>{
  const prisoner={unit:w.units[kit]!,military:w.military[kit]!,until:3,
    camp:{captor:foe,title:'Blackthorn',price:8,cell:{x:14,y:12}}};
  const units={...w.units};
  delete units[kit];
  const field={...w,units,brotherhood:{records:{},down:{[kit]:prisoner}}};
  expect(audience(field)?.id).toBe('captives');
  const fund=rule(field,'Mere');
  expect(fund.economy.crownPower.victoria).toBe(14);
  expect(fund.brotherhood?.down[kit]).toEqual(prisoner);
  expect(audience(wait(fund))?.id).toBe('grain');
});
it('lets every conspiracy be resolved even when the treasury is empty',()=>{
  for(const plot of houses) {
    const x={...w,council:{...w.council!,plot,loyalty:{...w.council!.loyalty,[plot]:20}},
      economy:{crownPower:{victoria:0,obsidian:0}}};
    const challenge=audience(x)!;
    expect(challenge.id).toContain('plot-'+plot);
    expect(rule(x,plot)).toBeNull();
    const stopped=rule(x,challenge.choices[1]!.house);
    expect(stopped.council?.plot).toBeUndefined();
    expect(stopped.economy.crownPower.obsidian).toBe(0);
  }
});
