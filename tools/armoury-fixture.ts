// Isolated combat fixture for the browser smoke test only.
import { beginChapter } from '../src/client/session/campaign';
import { arm } from '../src/sim/war';
import { placeUnit } from '../src/sim/world';
import { refreshAllIntelligence } from '../src/sim/intelligence';
const run=beginChapter();
const world=refreshAllIntelligence(placeUnit(arm(run.world,false),{
  id:'raider', faction:'obsidian', kind:'pawn', position:{x:6,y:13},
}));
console.log(JSON.stringify({...run,world}));
