import type { Soldier } from '../session/company';

export const words=[
 [
  "Mind the mortar.",
  "I built that wall. I know where it breaks.",
  "Stone by stone.",
  "Still got the dust of the last siege in my boots.",
  "I'll cut their names into the gate."
 ],
 [
  "Easy, Bramble. Easy.",
  "Lances down!",
  "Give her the reins!",
  "She still shies at the smell of pitch.",
  "One saddle goes home empty."
 ],
 [
  "Is my shield the right way up?",
  "Right. Point the end first!",
  "Stay close, will you?",
  "I was shaking last time. I went anyway.",
  "We shared a blanket last night."
 ],
 [
  "I've got a spare bandage.",
  "Hands off my lads!",
  "Keep in step, love.",
  "Last battle I stitched this flag with fishing line.",
  "I'll tell their mothers myself."
 ],
 [
  "Show me the ground.",
  "Break their line!",
  "On your left.",
  "I kept the old map. Every cross is a friend.",
  "Stand quiet a moment."
 ],
 [
  "I hear you.",
  "No mercy today.",
  "Follow the bell.",
  "I rang the bell till dawn after our last battle.",
  "Let the bell toll once."
 ],
 [
  "Which road, Captain?",
  "Drive them back across the river!",
  "I know a way.",
  "Last time we took this road, the trees were green.",
  "I'll mark the spot."
 ],
 [
  "Anyone hungry?",
  "Back off! I've got a very sharp knife!",
  "Mind the flour!",
  "I baked for forty last time. Three came back.",
  "Who gets the extra loaf?"
 ],
 [
  "Boots laced tight?",
  "Come closer. I dare you.",
  "Watch your step.",
  "I wore through two pairs on the last march.",
  "I mended those boots yesterday."
 ]
];
export const takes = [[.06,2.9],[3.4,7.42],[7.93,10.48],[10.99,15.94],[16.32,19.99]] as const;
export type ArmyLine = {soldier:Soldier; take:0|1|2|3|4};
export function cameo(soldier:Soldier) {
  const face=document.createElement('span');
  face.className='company-face';
  face.style.backgroundPosition=(soldier.face%3)*50+'% '+Math.floor(soldier.face/3)*50+'%';
  return face;
}
