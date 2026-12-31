// Dice, IDs, command and event types

/** Seconds of one time step. The game always advances in steps of this length. */
export const STEP = 1 / 60;

export type HeroId = 'borr' | 'ulf' | 'tikk' | 'orm';

/** x = to the right, z = to the camera. A length above 1 counts as 1. The Hero walks until the next command. */
export type Command = { player: number; type: 'walk'; x: number; z: number };
