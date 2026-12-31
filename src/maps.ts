// The drawn maps, from tools/extract.py. No page shows them: npm test grows land around them, and tools/places.py looks up their settlements.
// The first map is the middle of the world. The web page makes its worlds itself, and in Obsidian everybody brings their own maps.
import galadranShore from './data/galadran-shore.json';
import strandOfIllusions from './data/strand-of-illusions.json';
import type { DrawnMap } from './generator/types';

export const ATLAS = [galadranShore, strandOfIllusions] as unknown as DrawnMap[];
