// Writes CHANGELOG.md from docs/releases/, for Atlas VTT's updates window. Run it once the version in manifest.json is set.
//
//   npm run changelog
//
// Notes of a version later than the manifest's are still being written and stay out. A release keeps the date it has in CHANGELOG.md;
// a new one gets today's. Atlas shows no pictures and opens only whole addresses, so pictures go and links lead to the main branch.
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const MAIN = 'https://github.com/Garull-Corp/hexcrawl-worldbuilder-for-atlas/blob/main/'
const order = (a, b) => a.localeCompare(b, 'en', { numeric: true })

/** The text of CHANGELOG.md for the repository in `dir`. */
export function changelogOf(dir, today) {
  const read = f => fs.readFileSync(path.join(dir, f), 'utf8').replace(/\r\n/g, '\n')
  const { version } = JSON.parse(read('manifest.json'))
  const before = fs.existsSync(path.join(dir, 'CHANGELOG.md')) ? read('CHANGELOG.md') : ''
  const dates = new Map([...before.matchAll(/^## (\S+) - (\d{4}-\d{2}-\d{2})$/gm)].map(m => [m[1], m[2]]))
  const releases = fs.readdirSync(path.join(dir, 'docs/releases')).filter(f => /^\d+\.\d+\.\d+\.md$/.test(f)).map(f => f.slice(0, -3))
    .filter(v => order(v, version) <= 0).sort(order).reverse()
  const parts = releases.map(v => {
    const notes = read(`docs/releases/${v}.md`).replace(/^!\[.*\]\(.*\)\n*/gm, '')
      .replaceAll('](../../', `](${MAIN}`).replaceAll('](../', `](${MAIN}docs/`)
    return `## ${v} - ${dates.get(v) ?? today}\n\n${notes.trim()}\n`
  })
  return `# Changelog\n\n${parts.join('\n')}`
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const now = new Date(), two = n => String(n).padStart(2, '0')
  fs.writeFileSync('CHANGELOG.md', changelogOf('.', `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`))
}
