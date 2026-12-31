import type { Faction } from '../../sim/types';

export function bannerArtPresentation(faction: Faction, tileWidth: number) {
  const side = tileWidth * .88;
  return {
    textureKey: faction === 'victoria' ? 'royal-banner-victoria' : 'royal-banner-shadow',
    displayWidth: side,
    displayHeight: side,
    origin: { x: 0.5, y: 0.86 },
  } as const;
}

// The silk billows and settles while the pole stays planted.
const flutter = [0, 1, 2, 3, 2, 1] as const;
export function bannerFrame(beat: number) {
  return flutter[beat % flutter.length]!;
}
