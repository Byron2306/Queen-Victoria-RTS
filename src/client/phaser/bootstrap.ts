import {
  GAME_HEIGHT,
  GAME_WIDTH,
  PHASER_PARENT_ID,
  createPhaserShellDescriptor,
} from './shell';
import {
  createTriptychBattlefieldSceneClass,
} from './triptych-battlefield-scene';


type PhaserConstants = Readonly<{
  AUTO: number;
  RESIZE: number;
  CENTER_BOTH: number;
}>;

type SceneConstructor =
  new (...args: any[]) => object;

export interface PhaserGameConfigLike {
  type: number;
  width: number;
  height: number;
  parent: string;
  backgroundColor: string;
  transparent: boolean;
  scale: {
    mode: number;
    autoCenter: number;
    width: number;
    height: number;
  };
  scene: readonly SceneConstructor[];
}

export function buildPhaserGameConfig(
  constants: PhaserConstants,
  BattlefieldScene: SceneConstructor,
): PhaserGameConfigLike {
  const shell = createPhaserShellDescriptor();

  return {
    type: constants.AUTO,
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
    parent: PHASER_PARENT_ID,
    backgroundColor: shell.background,
    transparent: shell.transparent,
    scale: {
      mode: constants.RESIZE,
      autoCenter: constants.CENTER_BOTH,
      width: GAME_WIDTH,
      height: GAME_HEIGHT,
    },
    scene: [
      BattlefieldScene,
    ],
  };
}

export async function startPhaserGame(): Promise<unknown> {
  if (typeof document === 'undefined') {
    throw new Error(
      'Phaser client requires a browser DOM',
    );
  }

  const phaserModule = await import('phaser');
  const Phaser =
    'default' in phaserModule
      ? phaserModule.default
      : phaserModule;

  const SceneBase =
    Phaser.Scene as unknown as new (
      config?: any,
    ) => {
      sceneConfig?: unknown;
    };

  const BattlefieldScene =
    createTriptychBattlefieldSceneClass(
      SceneBase,
    );

  const baseConfig = buildPhaserGameConfig(
    {
      AUTO: Phaser.AUTO,
      RESIZE: Phaser.Scale.RESIZE,
      CENTER_BOTH: Phaser.Scale.CENTER_BOTH,
    },
    BattlefieldScene,
  );

  return new Phaser.Game(
    // The score and field mixer already own audio. Avoid a third context.
    { ...baseConfig, audio:{noAudio:true}, loader:{maxParallelDownloads:6,timeout:20000} } as Phaser.Types.Core.GameConfig,
  );
}
