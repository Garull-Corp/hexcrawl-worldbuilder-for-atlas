// Makes src/azgaar/generator.worker.js: the world-making half of Azgaar's Fantasy Map Generator, at one commit, in one file.
//   node tools/azgaar/build.mjs              fetches that commit from GitHub into a temporary folder
//   node tools/azgaar/build.mjs <folder>     takes the source that is there, with its packages installed
// The packages it stands on (d3, zod and four small ones) stay imports: package.json has them, at the versions Azgaar's own lock file has.
// To go over to a newer version, change COMMIT, run this, then npm test. Worlds already made are saved whole, so they stay as they are.
import { execSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const REPO = 'https://github.com/Azgaar/Fantasy-Map-Generator', COMMIT = '8ff82a07e98015e119b439b08d5cfeab0440b5c5';
const here = dirname(fileURLToPath(import.meta.url)), out = resolve(here, '../../src/azgaar'), sh = (cmd, cwd) => execSync(cmd, { cwd, stdio: 'inherit' });

let from = process.argv[2] && resolve(process.argv[2]);
if (!from) {
  from = mkdtempSync(join(tmpdir(), 'azgaar-')); sh('git init -q', from); sh(`git remote add origin ${REPO}.git`, from);
  sh('git sparse-checkout set src', from); sh(`git fetch -q --depth 1 --filter=blob:none origin ${COMMIT}`, from); sh('git checkout -q FETCH_HEAD', from);
  sh('npm install --omit=dev --ignore-scripts --no-audit --no-fund', from);
}
const { version } = JSON.parse(readFileSync(join(from, 'package.json'), 'utf8'));

// For Obsidian's linter. Odds are rolled anew each time a condition asks for them, so a second branch with the same odds is no duplicate; and what NO_PAGE below cuts off stays as Azgaar wrote it.
const RULES = 'no-dupe-else-if, no-unreachable, no-useless-assignment';
const LINT = `/* eslint-disable ${RULES} -- another project's code, kept as it is there: its odds are rolled anew in every branch, and its drawing is cut off where there is no page */`;
// The world being made, which Azgaar's modules share, and what they find in place of a page: they ask for one as they load. Nothing is kept, and nobody's pinned options are read.
const PAGE = `// Declared here, and so found before the browser's own: the world being made, and a page that is none.
var options, styles = {}, grid = {}, pack = {};
var window = { location: new URL("http://localhost/"), setTimeout: () => 0, clearTimeout() {} };
var document = { readyState: "complete", addEventListener() {}, getElementById: () => null, querySelector: () => null, createElement: () => ({}), head: { append() {} } };
var localStorage = { getItem: () => null, setItem() {}, removeItem() {} }, indexedDB = undefined, navigator = { language: "en-US", onLine: true }, Node = class {};`;

await build({
  configFile: false, root: from, publicDir: false, logLevel: 'warn',
  resolve: { alias: { '@': join(from, 'src') }, modules: [join(from, 'node_modules')] },
  plugins: [{
    name: 'only-the-world', enforce: 'pre',
    resolveId(id) { return /^(alea)$/.test(id) ? this.resolve(id, join(from, 'src/main.ts'), { skipSelf: true }) : null; },
    // Its text stays English and its icons are never drawn: that is eleven megabytes of translations and the pictures left behind.
    load(id) {
      const f = id.replace(/\\/g, '/').split('?')[0];
      if (f.endsWith('src/utils/i18n.ts')) return readFileSync(f, 'utf8').replace(/import (\w+) from "\.\.\/locales\/en\.json";/, 'const $1: Record<string, string> = {};').replace(/import\.meta\.glob<Strings>\([^;]*\)/, '{} as Record<string, () => Promise<Strings>>');
      if (f.endsWith('src/model/icon-sets.ts')) return readFileSync(f, 'utf8').replace(/import\.meta\.glob\([^;]*\)/, '{}');
    },
  }],
  build: {
    outDir: out, emptyOutDir: false, copyPublicDir: false, target: 'es2022', minify: false, // left readable: the plugin's own build makes it small
    lib: { entry: join(here, 'entry.ts'), formats: ['es'], fileName: () => 'generator.worker.js' },
    rolldownOptions: { external: id => /^[a-z@][^:]*$/i.test(id) && !id.startsWith('@/'), treeshake: { moduleSideEffects: 'no-external' }, output: { codeSplitting: false, banner: `/* Azgaar's Fantasy Map Generator ${version}, ${REPO}, MIT License, see LICENSE.txt beside this file. Made by tools/azgaar/build.mjs; not edited by hand. */\n${LINT}` } },
  },
});
// What Obsidian's review would stop: text run as code, and HTML written into a page. The first has a fixed set of texts, the
// second belongs to Azgaar's own page, which is not here. Every change has to find its place, or a newer version needs a look.
const made = join(out, 'generator.worker.js'); let code = readFileSync(made, 'utf8');
const swap = (what, to, times = 1) => { let n = 0; code = code.replace(what, (...m) => { n++; return typeof to === 'function' ? to(...m) : to; }); if (n !== times) throw Error(`${what} was found ${n} times, not ${times}`); };
// The bundler marks each file with its path, which is one on the computer this ran on.
code = code.replace(/^[ \t]*\/\/ ?(?:#(?:region|endregion)|\.{1,2}\/|\\0).*\n/gm, '');
// Where each of the goods lies is a formula, a text that was made into a function as the generator ran. Here they are functions already.
const formulas = [...new Set([...readFileSync(join(from, 'src/data/goods.ts'), 'utf8').matchAll(/distribution:\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g)].map(m => (0, eval)(m[1])))].filter(Boolean);
const names = f => [...new Set([...f.replace(/"[^"]*"|'[^']*'/g, '').matchAll(/[a-z]\w*/gi)].map(m => m[0]))];
swap(/const spread = new Function\(methods, `return \$\{good\.distribution\}`\);/, 'const spread = SPREADS[good.distribution];'); swap(/^[ \t]*const methods = `\{\$\{Object\.keys\(this\.getMethods\(\)\)\.join\(", "\)\}\}`;\n/m, '');
swap(/\bconsole\.(?:time|timeEnd|info|group|groupEnd)\(/g, 'console.debug(', 5); // its log, which is switched off
// The packages come first, then the page, then what looks for it.
swap(/^(?:import [^\n]*;\n)+/m, all => `${all}${PAGE}\n`); swap(/^globalThis\.(?=(?:grid|pack|options) = )/gm, '', 3);
swap(/^([ \t]*)clearTimeout\(/gm, (_, t) => `${t}window.clearTimeout(`, 2); swap('=> setTimeout(() => resolve(unreadable)', '=> window.setTimeout(() => resolve(unreadable)');
swap(/<iframe src="https:\/\/deorum[^`]*(?=`)/, ''); // a page of somebody else's in the note of an encounter, which the hexcrawl never shows
const NO_PAGE = 'throw Error("There is no page here")';
swap(/^([ \t]*)template\.innerHTML = html;$/m, (_, t) => t + NO_PAGE + ';');
swap(/^([ \t]*)if \(group\) group\.innerHTML = [^\n]*;$/m, (_, t) => `${t}if (group) ${NO_PAGE};`); swap(/^([ \t]*)group\.innerHTML = symbols;$/m, (_, t) => t + NO_PAGE + ';');
swap(/^([ \t]*)if \(icon\) group\.insertAdjacentHTML\([^\n]*;$/m, (_, t) => `${t}if (icon) ${NO_PAGE};`); swap(/^([ \t]*)this\.ensureGroup\("glyph"\)\?\.insertAdjacentHTML\([^\n]*;$/m, (_, t) => t + NO_PAGE + ';');
code = code.trimEnd() + `\n// Azgaar's formulas for where goods lie, from src/data/goods.ts.\nvar SPREADS = {\n${formulas.map(f => `\t${JSON.stringify(f)}: ({ ${names(f).join(', ')} }) => ${f},\n`).join('')}};\n`;
code += `/* eslint-enable ${RULES} -- the end of it */\n`; writeFileSync(made, code);
copyFileSync(join(from, 'LICENSE'), join(out, 'LICENSE.txt')); writeFileSync(join(out, 'VERSION'), `${version} ${COMMIT}\n`);
