import type { Cue } from './order-playback';

const shadow = {
  ice: "Hear that, Victoria? The ice is cracking.",
  mist: "My ships are waiting just beyond the mist.",
  trees: "Every tree has eyes in my kingdom.",
  price: "There's a price for every yard you take.",
  names: "Tell me, who will remember their names?",
  lantern: 'I let him keep his lantern, Victoria. You’re welcome!',
  signal: 'I taught the boy that signal. Has he never told you?',
  third: 'Wait. A third flame? Who’s in the tower?',
  flags: 'Plant your little flags, Your Majesty. I’ll dig the graves.',
  bridge: 'Leave your crown on the bridge. He walks free at dawn.',
  key: 'He stole the key while I was watching you.',
  worth: 'Shall we see what your crown is worth?',
};
export const dialogue = {
  winter: "Walk softly, brother of winter.",
  shallows: "And every fisherman here knows the shallows.",
  people: "Good. Let them see us bringing our people home.",
  soldiers: "You can keep the ground. I want my soldiers back.",
  promise: "I will. Every single one.",
  march: 'The western fires went dark last night. My brother was on watch.',
  crossing: 'Two short flashes! That’s his signal. He’s alive, beyond the crossing.',
  throne: 'The Shadow King wants my crown in exchange for my brother. Let him try.',
  home: 'Light the way home. My brother rides with us tonight.',
  onward: 'Onward!', colours: 'Raise the colours!', crown: 'For the Crown!',
  hold: 'Hold the line!', land: 'This land is ours.', ride: 'I ride with you.',
  ...shadow,
  wait: 'When we were children, two lights meant “Wait for me.”',
  bait: 'He’s baiting us. Keep the crossing open.',
  escape: 'Three lights mean “Run.” My brother’s opened the gate!',
  eyes: 'You wanted my eyes on the bridge. So did he.',
  returning: 'Leave a lantern burning. We’ll come back for them.',
  roads: 'You count the banners. I’ll count the roads home.',
};
export type Line = keyof typeof dialogue;
export const speaker = (line:Line)=>line in shadow ? 'Shadow King' : 'Victoria';
export const opening = [
  ['march','lantern','wait'],
  ['crossing','signal','bait'],
  ['bridge','throne'],
  ['colours','mist','shallows'],
  ['hold','trees','people'],
] as const;
const rescue = ['third','escape'] as const;

// Only react to public events. Replays never consume or repeat story beats.
export class BattleStory {
  private banner = false;
  private clash=false;
  private gate = false;
  constructor(readonly chapter:number | undefined) {}

  intro():readonly Line[] {
    return this.chapter===undefined ? ['worth','ride'] : opening[this.chapter]!;
  }

  react(cue:Cue, replay:boolean):readonly Line[] {
    if (replay) return [];
    if(!this.clash && cue.faction==='obsidian' && cue.damage && cue.target){
      this.clash=true;
      return this.chapter===1?['ice','winter']:['price','soldiers'];
    }
    if (!this.banner && cue.action==='deploy_banner' && cue.faction==='victoria') {
      this.banner = true;
      return ['flags','roads'];
    }
    if (!this.gate && this.chapter===2 && cue.summary &&
        Object.values(cue.after.territory.nodes).some(n=>n.owner==='victoria' && !n.contested)) {
      this.gate = true;
      return rescue;
    }
    return [];
  }

  outcome(won:boolean):readonly Line[] {
    if (!won) return ['returning'];
    if (this.chapter===2) return [...(this.gate ? [] : rescue),'key','eyes','home'];
    return [];
  }
}
