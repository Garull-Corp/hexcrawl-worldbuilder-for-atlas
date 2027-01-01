// Builds the Obsidian plugin into dist/: main.js, styles.css and manifest.json, with everything inside those three.
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { land } from './tools/land.mjs';

const azgaar = readFileSync('src/azgaar/LICENSE.txt', 'utf8'); // it has to go wherever the generator goes, and that is inside main.js

export default defineConfig({
  publicDir: false,
  plugins: [
    land(),
    { name: 'worker-inside', enforce: 'pre', resolveId(id, from) { return id.endsWith('?worker') ? this.resolve(id + '&inline', from, { skipSelf: true }) : null; } },
    { name: 'manifest', generateBundle(_, bundle) { for (const f of Object.values(bundle)) if (f.type === 'chunk') f.code = `/*! Azgaar's Fantasy Map Generator, of which a part is in this file:\n${azgaar.replace(/\*\//g, '* /')}\n*/\n${f.code}`; this.emitFile({ type: 'asset', fileName: 'manifest.json', source: readFileSync('manifest.json', 'utf8') }); } },
  ],
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    outDir: 'dist', target: 'es2022', minify: true,
    lib: { entry: 'src/obsidian/plugin.ts', formats: ['cjs'], fileName: () => 'main.js', cssFileName: 'styles' },
    rolldownOptions: { external: ['obsidian'], output: { codeSplitting: false, exports: 'default' } },
  },
});
