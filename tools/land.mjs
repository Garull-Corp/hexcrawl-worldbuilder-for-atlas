// Gives the code 'virtual:land': LAND, a fingerprint of everything that decides how the land comes out. Land kept on a device is thrown away when it differs.
// chart.ts and extract.ts are left out: they make the maps, and those are looked at themselves. So are settle.ts and its worker: they read places that open by themselves.
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'

const ID = 'virtual:land', root = new URL('../src/', import.meta.url), OUT = ['chart.ts', 'extract.ts', 'settle.ts', 'settle-worker.ts']
export const files = () => [...readdirSync(new URL('generator/', root)).filter(f => f.endsWith('.ts') && !OUT.includes(f)).sort().map(f => 'generator/' + f), 'data/styles.json'].map(f => new URL(f, root))
/** read: how a file is read; the tests change one on its way. */
export const fingerprint = (read = f => readFileSync(f, 'utf8')) => { const h = createHash('sha256'); for (const f of files()) h.update(f.pathname.split('/').pop() + '\0' + read(f).replace(/\r\n/g, '\n') + '\0'); return h.digest('hex').slice(0, 16) }
export const land = () => ({
  name: 'land', resolveId: id => id === ID ? '\0' + ID : null,
  load(id) { if (id !== '\0' + ID) return null; for (const f of files()) this.addWatchFile(decodeURIComponent(f.pathname).replace(/^\/(?=[A-Z]:)/i, '')); return `export const LAND = ${JSON.stringify(fingerprint())};` },
})
