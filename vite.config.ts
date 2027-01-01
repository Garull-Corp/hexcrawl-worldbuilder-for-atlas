// The web page. What the generator stands on is only imported in its worker, where the dev server would find it too late and fail the first world.
import { defineConfig } from 'vite';
import { land } from './tools/land.mjs';

export default defineConfig({ plugins: [land()], optimizeDeps: { include: ['alea', 'd3', 'delaunator', 'lineclip', 'polylabel', 'three', 'zod'] } });
