import {afterEach,expect,it,vi} from 'vitest';
import {beginChapter,decodeCampaign} from '../../src/client/session/campaign';
import {Checkpoints} from '../../src/client/session/checkpoints';
import {createResponsiveBattlefieldLayout as layout} from '../../src/client/render/responsive-battlefield';
import {resetBattlefieldCamera,panStoredBattlefieldCamera,zoomStoredBattlefieldCamera} from '../../src/client/camera/battlefield-camera-store';

const key='victoria.campaign.v1';
const previous=key+'.previous';
afterEach(()=>{vi.unstubAllGlobals();resetBattlefieldCamera();});
function fixture(){
  const store=new Map<string,string>();
  const storage={getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>{store.set(k,v);}};
  vi.stubGlobal('localStorage',storage);
  const db=new Checkpoints(decodeCampaign);
  for(const chapter of [0,1])expect(db.save(beginChapter(chapter))).toBe(true);
  return {db,store,storage};
}

it('can undo a manual recovery without losing the displaced campaign',()=>{
  const {db}=fixture();
  const backup=db.previousSave()!;
  expect(backup.chapter).toBe(0);
  expect(db.restorePrevious(backup)).toBe(true);
  expect(db.load()?.chapter).toBe(0);
  expect(db.restorePrevious(db.previousSave()!)).toBe(true);
  expect(db.load()?.chapter).toBe(1);
});

it('keeps both good checkpoints after a primary write fails',()=>{
  const {db,store,storage}=fixture();
  const before=new Map(store);
  storage.setItem=(k,v)=>{if(k===key)throw Error('quota');store.set(k,v);};
  expect(db.save(beginChapter(3))).toBe(false);
  expect(store).toEqual(before);
  expect(db.previousSave()?.chapter).toBe(0);
});

it('rejects a stale restore even when a different tab changed only the backup',()=>{
  const {db,store}=fixture();
  const saved=db.previousSave()!;
  store.set(previous,JSON.stringify(beginChapter(4)));
  expect(db.restorePrevious(saved)).toBe(false);
  expect(db.load()?.chapter).toBe(1);
});

it.each(['start','world'])('recovers when %s has torn map data',side=>{
  const {db,store}=fixture();
  const broken=JSON.parse(store.get(key)!);
  delete broken[side].intelligence.byFaction.victoria['12,0'];
  store.set(key,JSON.stringify(broken));
  expect(db.load()?.chapter).toBe(0);
  expect(db.notice).toContain('previous');
});

it('survives private storage denial',()=>{
  const {db}=fixture();
  vi.stubGlobal('localStorage',{getItem(){throw Error('denied');}});
  expect(db.load()).toBeNull();
  expect(db.previousSave()).toBeNull();
  expect(db.save(beginChapter())).toBe(false);
  expect(db.notice).toContain('Export');
});

it('reuses the viewport until a pan, zoom or resize',()=>{
  const view=()=>layout(915,412);
  const opening=view();
  expect(view()).toBe(opening);
  panStoredBattlefieldCamera({x:8,y:0});
  const moved=view();
  expect(moved.projection).not.toEqual(opening.projection);
  zoomStoredBattlefieldCamera(1.4);
  expect(view().projection).not.toEqual(moved.projection);
  expect(layout(740,360)).not.toBe(moved);
});
