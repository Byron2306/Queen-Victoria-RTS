// Each case runs in a fresh process so storage and AI memory cannot leak.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const play = promisify(execFile);
const route = '0,1,3,4,2';
const cases = [
  ...['original','bishop','pawn','rook','knight','mixed'].map(army => [army]),
  ['bishop','story'], ['original','story'],
  ['bishop','standard','0,3,1,4,2'],
  ['knight','standard','0,4,3,1,2'],
  ['bishop','standard','0,1,4,2'],
  ['bishop','veteran'], ['knight','veteran'], ['bishop','veteran',route,'0'],
];

async function worker() {
  while (cases.length) {
    const [ARMY, DIFFICULTY='standard', ROUTE=route, WING='1'] = cases.shift();
    const label = [ARMY, DIFFICULTY, ROUTE, WING==='0'?'late':'active'].join(' ');
    try {
      const {stdout} = await play(process.execPath, ['node_modules/vite-node/vite-node.mjs','tools/campaign.ts'], {
        env: {...process.env, ARMY, DIFFICULTY, ROUTE, WING, PASSIVE:'0', TRACE:''},
      });
      const battles = [...stdout.matchAll(/^The .*? (\d+) rounds (\d+) Crown/gm)];
      if (battles.length !== ROUTE.split(',').length) throw Error('Incomplete battle report');
      console.log(label, 'won', battles.map(m=>m[1]).join('/'), 'rounds,', battles.at(-1)[2], 'Crown');
    } catch (err) {
      const defeat = err.stderr?.match(/^Error: (The .*? round \d+ obsidian_won.*)$/m);
      if (defeat && DIFFICULTY==='veteran') console.log(label, 'lost', defeat[1]);
      else {
        console.error(label, err.message);
        process.exitCode = 1;
      }
    }
  }
}
await Promise.all(Array.from({length: 4}, worker));
