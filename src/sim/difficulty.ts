import type {WorldState} from './types';

export const levels = {
  story: {name:'Story', siegeCrew:4, orders:3, first:4, delay:1, threshold:0, bonus:'victoria'},
  standard: {name:'Standard', siegeCrew:5, orders:4, first:3, delay:0, threshold:4, bonus:null},
  veteran: {name:'Veteran', siegeCrew:5, orders:4, first:2, delay:0, threshold:3, bonus:'obsidian'},
} as const;
export type Difficulty = keyof typeof levels;
export function rules(w:WorldState) {
  return levels[w.difficulty??'standard']??levels.standard;
}
export function pressureReport(w:WorldState) {
  const {threshold}=rules(w);
  const streak=w.council?.war?.streak??0;
  if(!threshold) return 'Story · Enemy beacon control cannot end the battle.';
  if(streak>=3) return 'The enemy held at least '+threshold+' uncontested beacons for three consecutive dusks.';
  return 'Enemy control '+streak+'/3 · Lose if the enemy holds '+threshold+' or more uncontested beacons for three consecutive dusks. Reduce their count below '+threshold+' to reset.';
}
