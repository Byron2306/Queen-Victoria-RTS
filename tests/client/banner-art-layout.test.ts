import { expect, it } from 'vitest';
import { bannerArtPresentation, bannerFrame } from '../../src/client/render/banner-art-layout';
import { fortFrame, fortKinds } from '../../src/client/render/fort-art';

it('fits both square flag frames inside the tile and keeps the pole planted', () => {
  for (const side of ['victoria','obsidian'] as const) {
    const art = bannerArtPresentation(side,80);
    expect(art.textureKey).toBe(side==='victoria'?'royal-banner-victoria':'royal-banner-shadow');
    expect(art.displayHeight).toBeCloseTo(70.4);
    expect(art.displayWidth).toBe(art.displayHeight);
    expect(art.origin).toEqual({x:.5,y:.86});
  }
  expect([0,1,2,3,4,5,6].map(bannerFrame)).toEqual([0,1,2,3,2,1,0]);
});

it('uses each fort frame and restores the correct faction after repair', () => {
  const frames=new Set<number>();
  for (const side of ['victoria','obsidian'] as const) {
    for (const kind of fortKinds) {
      const normal=fortFrame(kind,side);
      expect(fortFrame(kind,side,1)).toBe(normal+10);
      expect(fortFrame(kind,side,2)).toBe(normal);
      frames.add(normal);
      frames.add(normal+10);
    }
  }
  expect(frames).toEqual(new Set(Array.from({length:20},(_,i)=>i)));
});
