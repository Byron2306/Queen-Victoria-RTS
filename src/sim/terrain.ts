import { patchAt } from './wildfire';
import { waterways, submerged } from './rivers';
import type { Coord, UnitState, WorldState } from './types';

export type Terrain = 'forest'|'hill'|'mountain'|'road';
export type Landscape = Readonly<Record<string,Terrain>>;
export const terrainAt = (world:WorldState,cell:Coord) => patchAt(world,cell) ? undefined : world.terrain?.[cell.x+','+cell.y];
export const peak = (world:WorldState,cell:Coord) => terrainAt(world,cell)==='mountain';

export const blockedGround = (world:WorldState,c:Coord) => peak(world,c) || submerged(world,c);

// Half maps, rotated through 180 degrees for the other army. Rows in
// the outer arm run across x=12..19, the main theatre across x=0..15.
const fields = [
  {
    arm:['F......F','F......H','.H.R....','..FR..FF','M..R...M','MM.R..F.','.H.R..H.','FF.R....','...R..MM','.F.R..H.','...R....'],
    front:[
      'FF.H.F..FM..F..R',
      'F..H..F..M.H...R',
      '...R....H...FF.R',
      '..FR.H..RRR....R',
      '...RRRRRR.RRR..R',
      '....F...H..H....',
      '...H..F.FF...H..',
      '.F......F.M..FF.',
      'FF...H...MM.H...',
      '...F...HH...F..F',
    ],
  },
  {
    arm:['.H....FF','......F.','..FRRR..','MM...R.H','.MM..R..','..H..R.F','F.RRRR.F','..R..H..','M.R.F..M','H.R....H','..R..F..'],
    front:[
      'H.FF..H..MRRRRR.',
      '..H......MR..FM.',
      '.F..F...H.R...M.',
      '...H....F.R..H..',
      '..RRRRRRRRRRR...',
      '....H...M.F..RRR',
      'FF...H..M...F...',
      '.F..H......H.M..',
      '...F...H.FF..M..',
      'H....F..H...FF.H',
    ],
  },
  {
    arm:['M......M','..H...H.','F..R..FF','F..R.H..','.M.R..M.','.M.R..M.','...R....','H..RRR.H','FF...R.F','...H.R..','..H..R..'],
    front:[
      'F.F..H..M..HRRRR',
      '..HH....M..FRH..',
      'F....F..H.F.RM..',
      '..H..F...FF.RM..',
      '....H...RRRRR..H',
      '..RRRRRRR.H..F..',
      'F....H..H..M...F',
      'FF.....F..MM.H..',
      '....H...F..H.F..',
      'H.F.....M....F.H',
    ],
  },
  {
    arm:['H......F','..HR....','..FRR...','M...R..M','...HR.F.','...RRR..','F....R..','.F...R..','..H.RR..','..H.R..M','....R...'],
    front:['..HF..H..F..R.H.', 'F.H....H....R..H','....H..H...FR...', '..RRR..F....R..F','..R.RRR.....R...', '..R...RRRRRRR.H.', 'F.R...H.....RRRR','..RRRRRRRRRRR...', '....HH..F...R.H.', 'F..H..H.....R...'],
  },{
    arm:['FF....FF','F..R...H','FF.R.FF.','..FRR.F.','M...R..M','..F.RF..','FF..R..F','..H.RFF.','..FRR..H','.FFR..FF','F..R..FH'],
    front:['F.HFF..F.H..FF..','FF...FF.RRRRR..H','..F.H..FR..FR..F','FF...F..R.F.R.F.', '....F.RRRRRRRRRR','..RRRRR..F..RF.F','FF.R..FF..F.R...', '.H.R.F..FFF.RR..','..FRR...H...FR.F','FF..RRRRRRR..R..'],
  },
] as const;

export function landscape(chapter:number):Landscape {
  const map:Record<string,Terrain>={};
  const symbols:Record<string,Terrain>={F:'forest',H:'hill',M:'mountain',R:'road'};
  const field=fields[chapter]!;
  function paint(rows:readonly string[],left:number,top:number) {
    rows.forEach((row,j)=>[...row].forEach((mark,i)=>{
      const kind=symbols[mark];
      if (!kind) return;
      const x=left+i,y=top+j;
      map[x+','+y]=map[(31-x)+','+(31-y)]=kind;
    }));
  }
  paint(field.arm,12,0);
  paint(field.front,0,11);
  // Ridges funnel movement towards the spans. The citadel has two
  // offset curtains with gaps for the battery roads and a ruined ward.
  if(chapter===1){
    paint(['MM.....M','M......M','MM.....M'],12,3);
    paint(['MMMM','M..M','..MM','MMM.'],12,13);
  }
  if(chapter===2){
    // Leave a second sally port through the inner curtain.
    paint(['RRR'],5,12);
    paint(['MM.H','M..H','..H.','..H.','....','..H.','..M.','M..H','MM.H'],2,11);
    paint(['M.MHH..H','M......H','MMM....H'],12,6);
  }
  if(chapter===4){
    paint(['R','R','R','R','R','R','R','R','R','R'],12,11);
    paint(['MFFF.FFF','F..RFFFF','FF.R.FFF','FF.RRRRF','FF.FFFRF','FFFFFFRF','FFFRRRRF','FFFRFFFF'],12,2);
    paint(['FFFF.F.F','FFFRFF.F','FRRRFFFF','FFFRRRFF','FFFRRRFF','F.FFFFFF'],3,13);
  }
  if(chapter===0){
    paint(['..RRR','..R..','..RRR'],2,12);
    paint(['RRRR','R..R','RRRR'],3,18);
  }
  const rivers=waterways(chapter);
  for(const id of Object.keys(rivers)) {
    delete map[id];
    const [x,y]=id.split(',').map(Number);
    for(const bank of [x!-1,x!+1]) {
      if(map[bank+','+y]==='mountain') delete map[bank+','+y];
    }
  }
  // Small adjoining groves give both fronts room to cut firebreaks.
  for(const [x,y] of [[5,16],[5,17],[6,18],[12,12],[11,13],[13,13],[14,12],[13,18],[14,18]] as const) {
    if(!map[x+','+y] && !rivers[x+','+y]) map[x+','+y]=map[(31-x)+','+(31-y)]='forest';
  }
  return map;
}

// Sample the centre line using integer weights. Reversing a shot visits
// the same squares, including exact half-cell ties.
export function clearShot(world:WorldState,a:Coord,b:Coord) {
  if (!world.terrain) return true;
  const n=Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y));
  for (let i=1;i<n;i++) {
    const x=Math.round((a.x*(n-i)+b.x*i)/n);
    const y=Math.round((a.y*(n-i)+b.y*i)/n);
    if (peak(world,{x,y})) return false;
  }
  return true;
}

export function coveredDamage(world:WorldState,attacker:UnitState,target:UnitState,damage:number) {
  const distance=Math.max(Math.abs(attacker.position.x-target.position.x),Math.abs(attacker.position.y-target.position.y));
  return distance>1 && terrainAt(world,target.position)==='forest'
    ? Math.max(1,Math.floor(damage*.75)) : damage;
}
