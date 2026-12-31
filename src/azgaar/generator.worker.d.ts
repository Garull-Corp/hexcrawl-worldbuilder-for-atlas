import type { AzgaarWorld } from '../generator/chart';

/** The world-making half of Azgaar's Fantasy Map Generator. Made by tools/azgaar/build.mjs from entry.ts there. */
export function generate(asked: { seed: string; width: number; height: number; points: number; burgs: number; template?: string; states?: number; cultures?: string; least?: number }, tell?: (text: string, share: number) => unknown): Promise<AzgaarWorld | null>;
