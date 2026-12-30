import { expect,it,vi } from 'vitest';
import { beginChapter,readCampaign } from '../../src/client/session/campaign';
import { chronicle,identity } from '../../src/client/session/company';
import { BattlefieldSceneController } from '../../src/client/phaser/battlefield-scene';
import { placeUnit } from '../../src/sim/world';
import { refreshAllIntelligence } from '../../src/sim/intelligence';

it('retains a fallen veteran and surviving comrades across chapter changes and reloads',()=>{
  const run=beginChapter();
  const c=new BattlefieldSceneController();
  const id='victoria-rook-a';
  const w=placeUnit(run.world,{id:'raid',faction:'obsidian',kind:'pawn',position:{x:5,y:13}});
  const before=refreshAllIntelligence({...w,combat:{...w.combat,[id]:{...w.combat[id]!,health:1}},
    military:{...w.military,[id]:{rank:'veteran',kills:6}}});
  c.runtime.world=before;
  c.endTurn();
  const company=chronicle(run.company,before,c.world,'The Western March',c.playback.casualties);
  expect(company[id]).toMatchObject({kills:6,rank:'veteran',lost:'The Western March · Round 1'});
  expect(Object.values(company).filter(r=>r.keepsake?.includes('Oswin Pike'))).toHaveLength(1);
  expect(company['victoria-knight-a']?.mourns).toBe(id);
  expect(run.openingCompany[id]?.lost).toBeUndefined();
  const next=beginChapter(1,c.world,company);
  expect(next.world.units[id]).toBeUndefined();
  expect(next.company[id]).toEqual(company[id]);
  vi.stubGlobal('localStorage',{getItem:()=>JSON.stringify(next)});
  try { expect(readCampaign()?.company).toEqual(company); } finally { vi.unstubAllGlobals(); }
});

it('keeps the same soldier through promotion, with an independent retry snapshot',()=>{
  const run=beginChapter();
  const id='victoria-pawn-a';
  const promoted={...run.world,units:{...run.world.units,[id]:{...run.world.units[id]!,kind:'bishop' as const}}};
  const roll=chronicle(run.company,run.world,promoted,'The Western March');
  expect(roll[id]?.memories[0]).toContain('Promoted from pawn to bishop');
  expect(run.openingCompany[id]?.memories).toEqual([]);
  const next=beginChapter(1,promoted,roll);
  expect(next.company[id]?.kind).toBe('bishop');
  expect(next.company[id]?.battles).toEqual(['The Western March']);
  expect(identity(next.company[id]!.id)).toEqual(identity(id));
});

it('initializes older campaigns without guessing prior casualties',()=>{
  const {chapter,world,start}=beginChapter(1);
  vi.stubGlobal('localStorage',{getItem:()=>JSON.stringify({chapter,world,start})});
  try {
    const run=readCampaign()!;
    expect(run.company['victoria-pawn-b']?.memories).toEqual([]);
    expect(run.openingCompany['victoria-rook-a']?.kind).toBe('rook');
  } finally {vi.unstubAllGlobals();}
});

it('distinguishes the original cast and assigns non-repeating recruit names',()=>{
  const founders=Object.keys(beginChapter().company).map(identity);
  expect(new Set(founders.map(s=>s.voice)).size).toBe(founders.length);
  const recruits=Array.from({length:100},(_,i)=>identity('unit:victoria-recruit-'+(i+1)));
  expect(new Set([...founders,...recruits].map(s=>s.name)).size).toBe(105);
  expect(new Set([...founders,...recruits.slice(0,4)].map(s=>s.voice)).size).toBe(9);
});
