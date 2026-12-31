// What is taken from Azgaar's Fantasy Map Generator: the steps that make a world, in the order the app runs them, and none of its page.
// tools/azgaar/build.mjs bundles this against the generator's own source, where "@/" is its src folder.
import Alea from 'alea';
import { z } from 'zod';
import '@/model/globals';
import '@/model/options/options-defaults';
import { Options } from '@/model/options/options-model';
import { Routes } from '@/model/economy/routes-generator';
import { Goods } from '@/model/economy/goods-generator';
import { GraphOverride } from '@/model/graph/graph-override';
import { Grid } from '@/model/graph/grid-generator';
import { Pack } from '@/model/graph/pack-generator';
import { Biomes } from '@/model/physical/biomes-generator';
import { Climate } from '@/model/physical/climate/climate';
import { Coordinates } from '@/model/physical/coordinates';
import { Features } from '@/model/physical/features-generator';
import { HeightmapGenerator } from '@/model/physical/heightmap-generator';
import { Ice } from '@/model/physical/ice-generator';
import { Rivers } from '@/model/physical/river-generator';
import { Burgs } from '@/model/political/burgs-generator';
import { States } from '@/model/political/states-generator';
import { Cultures } from '@/model/society/cultures-generator';
import { Development } from '@/model/society/development-generator';
import { NameBases } from '@/model/society/names/name-bases';
import { Population } from '@/model/society/population-generator';
import { Religions } from '@/model/society/religions-generator';
import { Lore } from '@/model/story/lore';
import { Markers } from '@/model/story/markers-generator';
import { log } from '@/utils/logger';
import { aside } from '@/utils/probability-utils';

declare let options: any, grid: any, pack: any;
z.config({ jitless: true }); // it checks what it reads without writing code of its own for it
Object.assign(log.enabled, { time: false, info: false, warn: false, error: false });

const STEPS: [string, () => unknown][] = [
  ['Raising the land', () => { Grid.prepare(); }],
  ['Raising the land', () => HeightmapGenerator.generate()],
  ['Filling the seas', () => Features.markupGrid()],
  ['Filling the seas', () => Grid.addDeepDepressionLakes()],
  ['Filling the seas', () => Grid.openNearSeaLakes()],
  ['Letting the winds blow', () => Coordinates.generate()],
  ['Letting the winds blow', () => Climate.rollWinds()],
  ['Letting the winds blow', () => Climate.generate()],
  ['Filling the seas', () => Pack.clear()],
  ['Filling the seas', () => GraphOverride.clear()],
  ['Filling the seas', () => Pack.generate()],
  ['Filling the seas', () => Features.markupPack()],
  ['Letting the rivers run', () => Rivers.generate()],
  ['Growing the woods', () => Biomes.generate()],
  ['Growing the woods', () => Features.defineGroups()],
  ['Growing the woods', () => Ice.generate()],
  ['Growing the woods', () => Goods.generate()],
  ['Settling the peoples', () => Population.rankCells()],
  ['Settling the peoples', () => Cultures.generate()],
  ['Settling the peoples', () => Cultures.expand()],
  ['Settling the peoples', () => NameBases.loadUsed()],
  ['Settling the peoples', () => Cultures.defineNames()],
  ['Settling the peoples', () => Lore.generate()],
  ['Settling the peoples', () => Rivers.specify()],
  ['Settling the peoples', () => Features.defineNames()],
  ['Founding the towns', () => Burgs.generate()],
  ['Founding the towns', () => States.generate()],
  ['Laying the roads', () => Routes.generate()],
  ['Laying the roads', () => Development.generate()],
  ['Laying the roads', () => Religions.generate()],
  ['Laying the roads', () => Burgs.specify()],
  ['Naming the realms', () => States.collectStatistics()],
  ['Naming the realms', () => States.defineStateForms()],
  ['Naming the realms', () => Markers.generate()],
];

export interface Asked { seed: string; width: number; height: number; points: number; burgs: number; template?: string; states?: number; cultures?: string; least?: number }

/** Makes a world and hands over the parts the hexcrawl reads. The same question gives the same world. Null if less of it than least, 0 to 1, would be land: that is known early on. */
export async function generate({ seed, width, height, points, burgs, template, states, cultures, least = 0 }: Asked, tell: (text: string, share: number) => unknown = () => {}) {
  const chance = Math.random; grid = undefined; pack = {};
  try {
    options = Options.getDefaultOptions(); options.map.seed = seed; Math.random = Alea(seed) as any;
    Options.randomize(); const G = options.generation; G.burgs.limit = burgs; if (template) G.template = template; if (states) G.states.limit = states; if (cultures) { G.cultures.set = options.map.cultures.set = cultures; Options.capCultures(); }
    options.map.graph = { ...options.map.graph, width, height, points }; Object.assign(G.graph, { width, height });
    for (let i = 0; i < STEPS.length; i++) { const [text, run] = STEPS[i]; await tell(text, i / STEPS.length); const r = run(); if (r instanceof Promise) await aside(r); if (i === 1) { const h = grid.cells.h as Uint8Array; if (h.reduce((n, v) => n + (v >= 20 ? 1 : 0), 0) < least * h.length) return null; } }
    const { cells, burgs: B, states: S, rivers, routes, markers, features } = pack, plain = (a: ArrayLike<number>) => Array.from(a);
    return {
      seed, width, height, template: G.template as string, name: options.map.lore.name as string,
      cells: { p: cells.p as [number, number][], h: plain(cells.h), biome: plain(cells.biome), temp: plain(cells.g).map(g => grid.cells.temp[g] as number), pop: plain(cells.pop), state: plain(cells.state), f: plain(cells.f) },
      biomes: options.map.biomes.map((b: any) => b.name as string), features: features.map((f: any) => f && { type: f.type, land: f.land, name: f.name, cells: f.cells }),
      burgs: B.filter((b: any) => b.i && !b.removed).map((b: any) => ({ i: b.i, cell: b.cell, x: b.x, y: b.y, name: b.name, state: b.state, capital: !!b.capital, port: !!b.port, population: b.population, group: b.group, walls: !!b.walls, citadel: !!b.citadel, plaza: !!b.plaza, temple: !!b.temple, shanty: !!b.shanty })),
      states: S.map((s: any) => ({ i: s.i, name: s.name, full: s.fullName })),
      rivers: rivers.map((r: any) => ({ i: r.i, parent: r.parent, name: r.name, discharge: r.discharge, points: Rivers.addMeandering(r.cells, r.points).map((p: number[]) => [p[0], p[1]]), cells: r.cells })),
      routes: routes.map((r: any) => ({ group: r.group, points: r.points.map((p: number[]) => [p[0], p[1]]) })),
      markers: markers.map((m: any) => ({ type: m.type, x: m.x, y: m.y, name: m.name, note: m.note })),
    };
  } finally { Math.random = chance; }
}
