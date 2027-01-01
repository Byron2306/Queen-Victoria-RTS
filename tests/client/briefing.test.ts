import {expect,it} from 'vitest';
import {beginChapter} from '../../src/client/session/campaign';
import {campaignTip,embassyTips,siegeTips,successionTips} from '../../src/client/hud/briefing';
import {arm,siegeOrder} from '../../src/sim/war';
import {claims} from '../../src/sim/dynasty';

it('advises on the selected border and the actual claim totals without mutating a save',()=>{
  const w=beginChapter().world;
  const d=w.council!.dynasty!;
  d.relations.Fjords=37;
  d.relations['Sun Coast']=70;
  d.wars=['Green March'];
  const before=JSON.stringify(w);
  expect(embassyTips(w,'Fjords')[0]![1]).toContain('4 opening Crown');
  expect(embassyTips(w,'Sun Coast')[0]![1]).toContain('alliance');
  expect(embassyTips(w,'Green March')[0]![1]).toContain('closed this embassy');
  expect(successionTips(w)[0]![0]).toContain(String(claims(w.council!).royal));
  expect(campaignTip(w,1)).toContain('Undo');
  expect(JSON.stringify(w)).toBe(before);
});

it('distinguishes optional, invasion and throne sieges and updates the volley budget',()=>{
  const w=arm(beginChapter(2).world,false);
  const gate=w.council!.war!.gates[0]!;
  expect(siegeTips(arm(beginChapter().world,false),false)[0]![0]).toContain('Optional');
  expect(siegeTips(arm(beginChapter(1).world,true),false)[0]![0]).toContain('1');
  expect(siegeTips(w,false)[0]![0]).toContain('2');
  expect(siegeTips(w,true).at(-1)![1]).toContain('queued');
  const hit=siegeOrder(w,'bombard',gate)!;
  expect(siegeTips(hit,false).at(-1)![1]).toContain('spent');
  expect(siegeTips(hit,false)[2]![1]).toContain('1 round');
  expect(siegeTips(siegeOrder(w,'counter')!,false)[1]![1]).toContain('countered');
});
