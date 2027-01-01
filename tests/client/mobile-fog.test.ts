import { expect, it, vi } from 'vitest';
import { createTriptychBattlefieldSceneClass } from '../../src/client/phaser/triptych-battlefield-scene';
import {
  getBattlefieldCameraState,
  setBattlefieldCameraState,
  panStoredBattlefieldCamera,
  zoomStoredBattlefieldCamera,
} from '../../src/client/camera/battlefield-camera-store';

it('translates cached fog until a large pan, zoom, resize or new snapshot', () => {
  const Scene = createTriptychBattlefieldSceneClass(
    class {
      constructor(_?: unknown) {}
    },
  );
  const scene = new Scene() as any;
  const old = getBattlefieldCameraState();
  const ctx = new Proxy({}, { get: () => () => {} });
  const refresh = vi.fn();
  const texture = { setSize: vi.fn(), getContext: () => ctx, refresh };
  const image = {
    setDepth: vi.fn().mockReturnThis(),
    setOrigin: vi.fn().mockReturnThis(),
    setDisplaySize: vi.fn(),
    setPosition: vi.fn().mockReturnThis(),
  };
  scene.scale = { width: 915, height: 412 };
  scene.add = { image: () => image };
  scene.textures = { createCanvas: () => texture };
  const draw = () => scene.refreshIntelligenceFrontier(true);
  try {
    setBattlefieldCameraState({ panX: 0, panY: 0, zoom: 1 });
    draw();
    const [x, y] = image.setPosition.mock.calls[0]!;
    panStoredBattlefieldCamera({ x: 35, y: 22 });
    draw();
    expect(image.setPosition).toHaveBeenLastCalledWith(x + 35, y + 22);
    expect(refresh).toHaveBeenCalledTimes(1);
    panStoredBattlefieldCamera({ x: 300, y: 0 });
    draw();
    zoomStoredBattlefieldCamera(1.5);
    draw();
    scene.scale = { width: 390, height: 844 };
    draw();
    scene.controller.runtime.world = { ...scene.controller.world };
    draw();
    expect(refresh).toHaveBeenCalledTimes(5);
  } finally {
    setBattlefieldCameraState(old);
  }
});
