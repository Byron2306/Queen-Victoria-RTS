import {afterEach,it,expect,vi} from 'vitest';
import {beginChapter,decodeCampaign,wonChapter,type Campaign} from '../../src/client/session/campaign';
import {Checkpoints} from '../../src/client/session/checkpoints';
import {parseBackup} from '../../src/client/hud/archive';
import {advance,depart} from '../../src/client/session/roads';
import {march,options,route} from '../../src/client/session/overworld';
import {crown} from '../../src/client/session/coronation';
import {FixedTickRuntime} from '../../src/client/runtime/fixed-tick-runtime';
import {BattlefieldSceneController} from '../../src/client/phaser/battlefield-scene';
import {warDusk,siegeOrder} from '../../src/sim/war';
import {fortificationsFor} from '../../src/sim/fortifications';
import {validateMoveGeometry} from '../../src/sim/geometry';
import {topologyForWorld} from '../../src/sim/territory';
import {legalStrategicTargets} from '../../src/client/input/strategic-targeting';
import {queueRecruitment} from '../../src/sim/production';

const key='victoria.campaign.v1';
afterEach(()=>vi.unstubAllGlobals());
function storage(){
  const values=new Map<string,string>();
  const store={getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>{values.set(k,v);}};
  vi.stubGlobal('localStorage',store);
  return store;
}
function roundTrip(run:Campaign){
  const result=parseBackup(JSON.stringify({format:'victoria-campaign-1',run}));
  if(!result)throw new Error('Failed to load chapter '+run.chapter+' round '+run.world.turn.round);
  return result;
}
function ride(run:Campaign){
  let r=depart(run);
  while(r.road)r=advance(r,r.road.step,0)!;
  return r;
}

it('recovers from a truncated primary and retains the recovery copy across repeated resumes',()=>{
  const s=storage(),db=new Checkpoints(decodeCampaign);
  expect(db.load()).toBeNull();
  const first=depart(beginChapter());
  expect(db.save(first)).toBe(true);
  const next=advance(first,0,0)!;
  expect(db.save(next)).toBe(true);
  expect(db.save(next)).toBe(true);
  s.setItem(key,'{"world":');
  const fallback=db.load()!;
  expect(db.notice).toContain('previous');
  expect(fallback.road?.step).toBe(0);
  expect(db.save(fallback)).toBe(true);
  expect(s.getItem(key+'.previous')).toBe(JSON.stringify(first));
});

it('protects newer progress from a stale tab and failed writes',()=>{
  const s=storage(),a=new Checkpoints(decodeCampaign),b=new Checkpoints(decodeCampaign);
  const first=depart(beginChapter());
  a.save(first);b.load();
  const next=advance(first,0,1)!;
  expect(a.save(next)).toBe(true);
  expect(b.save(first)).toBe(false);
  expect(b.notice).toContain('Another tab');
  const write=s.setItem;
  s.setItem=(k,v)=>{if(k===key)throw new Error('Quota');write(k,v);};
  expect(a.save(advance(next,1,0)!)).toBe(false);
  expect(s.getItem(key)).toBe(JSON.stringify(next));
});

it('rejects malformed portable saves including bad retry state, occupancy, road, crown and route',()=>{
  const r=depart(beginChapter());
  for(const bad of [{start:null},{world:{...r.world,occupancy:{}}},{road:{...r.road,step:8}},
    {crown:{id:'queen'}},{route:[{id:0,via:'home'},{id:0,via:'home'}]}]){
    expect(parseBackup(JSON.stringify({format:'victoria-campaign-1',run:{...r,...bad}}))).toBeNull();
  }
  expect(parseBackup('{')).toBeNull();
  expect(parseBackup(JSON.stringify({format:'future',run:r}))).toBeNull();
});

it('preserves paid recruitment through a reload without spending twice or changing the retry point',()=>{
  const run=ride(beginChapter());
  const w=run.world;
  const order=queueRecruitment(w,{type:'recruit',sequence:0,issuedTick:w.tick,faction:'victoria',unitKind:'pawn'});
  expect(order.receipt.accepted).toBe(true);
  const loaded=roundTrip({...run,world:order.state});
  expect(loaded.start.economy.crownPower.victoria).toBe(17);
  expect(loaded.world.economy.crownPower.victoria).toBe(7);
  const c=new BattlefieldSceneController(new FixedTickRuntime(loaded.world));
  c.endTurn();
  const after=roundTrip({...loaded,world:c.world});
  expect(after.world.production.ready.victoria).toHaveLength(1);
  expect(after.world.production.queues.victoria).toHaveLength(0);
});

it.each(['story','standard','veteran'] as const)('wins Westhaven through committed orders with %s and reloads every round',difficulty=>{
  const initial=beginChapter();
  let run=ride({...initial,world:{...initial.world,difficulty}});
  const score=({x,y}:{x:number,y:number})=>Math.abs(13-x)+Math.abs(15-y);
  for(let round=1;round<=10&&!wonChapter(0,run.world);round++){
    const w=run.world,c=new BattlefieldSceneController(new FixedTickRuntime(w));
    const queen=w.units['victoria-queen']!;
    const frontier=[...legalStrategicTargets(w,'victoria','annex_tile')].sort((a,b)=>score(a)-score(b));
    for(const p of frontier.slice(0,3))c.runtime.commands.annexTile(w,'victoria',p);
    const to=topologyForWorld(w).allPlayableCells().filter(p=>!w.occupancy[p.x+','+p.y]&&
      validateMoveGeometry(w,queen,p).legal).sort((a,b)=>score(a)-score(b))[0];
    if(to&&score(to)<score(queen.position))c.runtime.commands.move(w,queen.id,to);
    c.endTurn();
    run=roundTrip({...run,world:wonChapter(0,c.world)?c.world:warDusk(c.world,round)});
  }
  expect(wonChapter(0,run.world)).toBe(true);
  expect(run.world.territory.nodes['minor-w']?.owner).toBe('victoria');
  expect(run.start.turn.round).toBe(1);
  expect(options(run,2)).toEqual([]);
},30000);

it('qualifies all twelve frontier orders through siege, reload and succession',()=>{
  const lands=[1,3,4];
  for(const a of lands)for(const b of lands.filter(id=>id!==a))for(const full of [false,true]){
    const path=[0,a,b,...(full?lands.filter(id=>id!==a&&id!==b):[]),2];
    let run=beginChapter();
    for(const id of path){
      if(id!==0){
        const choices=options(run,id);
        run=march(run,id,full?choices.at(-1)!:choices[0]!)!;
      }
      run=roundTrip(ride(run));
      expect(wonChapter(id,run.world)).toBe(false);
      // Controlled captures isolate the route and siege gates from combat outcomes.
      for(const node of Object.values(run.world.territory.nodes))Object.assign(node,{owner:'victoria'});
      const war=run.world.council!.war!;
      if(run.chapter===4 && run.world.difficulty!=='story'){
        for(let dusk=1;dusk<=5;dusk++){
          if(dusk<5) expect(wonChapter(4,run.world)).toBe(false);
          run.world=warDusk(run.world,dusk);
        }
      }
      for(const gate of war.gates.slice(0,war.required)){
        while(fortificationsFor(run.world)[gate]){
          const next=siegeOrder(run.world,'bombard',gate)!;
          run.world={...next,turn:{...next.turn,round:next.turn.round+1}};
        }
      }
      expect(wonChapter(id,run.world)).toBe(true);
    }
    const sealed=roundTrip(crown(run,'queen')!);
    expect(route(sealed).map(m=>m.id)).toEqual(path);
    expect(crown(sealed,'queen')).toBeNull();
    expect(sealed.crown?.ruler).toBe('Queen Victoria');
  }
},60000);
