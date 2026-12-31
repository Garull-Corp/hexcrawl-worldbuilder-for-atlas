// Puts the built plugin into a vault: the one named, or in OBSIDIAN_VAULT_PATH, or else lore beside this repository.
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const vault = resolve(process.argv[2] || process.env.OBSIDIAN_VAULT_PATH || '../lore'), { id, version } = JSON.parse(readFileSync('dist/manifest.json', 'utf8'));
if (!existsSync(join(vault, '.obsidian'))) throw Error(`${vault} is no Obsidian vault.`);
const folder = join(vault, '.obsidian', 'plugins', id); mkdirSync(folder, { recursive: true });
for (const f of ['main.js', 'styles.css', 'manifest.json']) copyFileSync(join('dist', f), join(folder, f));
console.log(`${id} ${version} is in ${folder}`);
