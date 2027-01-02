// Where the web page keeps its worlds and journeys: in the browser. In Obsidian this file is left out, and plugin.ts says where.
import { storeIn } from '../party/journey';

storeIn({
  get: k => JSON.parse(window.localStorage.getItem(k) || 'null') as unknown,
  set(k, v) { if (v === null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, JSON.stringify(v)); },
});
