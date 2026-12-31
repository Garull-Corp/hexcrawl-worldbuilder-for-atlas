// The places that open in 3D, for whoever has the map they lie on in the plugin: Bano Fjord, which is no longer in this repository. They are told by their link: a town of the same name on another map is another town.
import type { City, Town, Village } from '../generator/types';

const VILLAGES = Object.values(import.meta.glob<Village>('../data/villages/*.json', { import: 'default', eager: true })), CITIES = Object.values(import.meta.glob<City>('../data/cities/*.json', { import: 'default', eager: true }));
const found = <T extends { link?: string }>(all: T[], town: Town) => { const p = town.link && all.find(p => p.link === town.link); return p ? async () => p : undefined; };
export const village = (town: Town) => found(VILLAGES, town), city = (town: Town) => found(CITIES, town);
