// This repository, checked the way Obsidian's community directory checks a submission. Much the same as in Fifth Edition Vault.
//
//   npm run preflight                        # after npm run build
//   npm run preflight -- --release 1.2.3     # and the release's version
//
// The manifest's shape and its description, package.json and versions.json in step with it, the root files a submission needs, and a
// bundle without eval, child_process, a source map or a local path. --release adds what a GitHub Release needs: the tag is exactly
// the manifest's version, x.y.z, no v, for Obsidian and BRAT both read it that way.
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { changelogOf } from './changelog.mjs'

/**
 * What the directory checks of a description; `[]` when it passes. With the
 * plugin's `name`, also that it does not open on it, which the directory's
 * `validate-manifest` warns about, case-insensitively.
 */
export function descriptionProblems(description, name) {
  const problems = []
  if (description.length > 250) problems.push(`is ${description.length} characters, over 250`)
  if (name && description.toLowerCase().startsWith(name.toLowerCase())) problems.push(`starts with the plugin's name, "${name}"`)
  if (/obsidian/i.test(description)) problems.push('says "Obsidian"')
  if (!description.endsWith('.')) problems.push('does not end with a period')
  return problems
}

const MANIFEST_KEYS = ['id', 'name', 'version', 'minAppVersion', 'description', 'author', 'authorUrl', 'fundingUrl', 'isDesktopOnly', 'helpUrl']
const SEMVER = /^\d+\.\d+\.\d+$/

/**
 * Everything the directory would refuse in `dir`, and what it would only
 * remark on. `release` is the version a GitHub Release is about to be tagged.
 */
export function pluginChecks(dir, { release } = {}) {
  const errors = []
  const warnings = []
  const exists = f => fs.existsSync(path.join(dir, f))
  const read = f => fs.readFileSync(path.join(dir, f), 'utf8')
  const json = f => {
    try {
      return JSON.parse(read(f))
    } catch (e) {
      errors.push(`${f} is not valid JSON: ${e.message}`)
      return {}
    }
  }

  for (const f of ['README.md', 'LICENSE', 'manifest.json', 'versions.json', 'package.json', 'package-lock.json']) {
    if (!exists(f)) errors.push(`${f} is missing`)
  }
  if (!exists('manifest.json')) return { errors, warnings }

  const manifest = json('manifest.json')
  const pkg = exists('package.json') ? json('package.json') : {}

  for (const key of ['id', 'name', 'version', 'minAppVersion', 'description', 'author', 'isDesktopOnly']) {
    if (manifest[key] === undefined || manifest[key] === '') errors.push(`manifest.${key} is missing or empty`)
  }
  for (const key of Object.keys(manifest)) if (!MANIFEST_KEYS.includes(key)) errors.push(`manifest.${key} is not a manifest field`)
  if (manifest.id !== 'hexcrawl-worldbuilder-for-atlas') errors.push(`manifest.id is ${manifest.id}, not hexcrawl-worldbuilder-for-atlas`)
  if (/obsidian/i.test(manifest.id ?? '') || /plugin$/i.test(manifest.id ?? '')) errors.push('manifest.id must not contain "obsidian" or end with "plugin"')
  if (/obsidian/i.test(manifest.name ?? '')) errors.push('manifest.name must not contain "Obsidian"')
  if (!SEMVER.test(manifest.version ?? '')) errors.push('manifest.version must be x.y.z')
  if (!SEMVER.test(manifest.minAppVersion ?? '')) errors.push('manifest.minAppVersion must be x.y.z')
  for (const p of descriptionProblems(manifest.description ?? '', manifest.name)) errors.push(`manifest.description ${p}`)
  if (/\p{Extended_Pictographic}/u.test(manifest.description ?? '')) errors.push('manifest.description must not contain emoji')
  if (pkg.version !== manifest.version) errors.push(`package.json version ${pkg.version} != manifest version ${manifest.version}`)
  if (!pkg.scripts?.build) errors.push('package.json needs a "build" script')
  if (exists('versions.json')) {
    const versions = json('versions.json')
    if (versions[manifest.version] !== manifest.minAppVersion) errors.push('versions.json does not map the current version to minAppVersion')
  }
  // The directory review refuses an authorUrl that is the plugin's own
  // repository: it wants the author's profile.
  const repoUrl = String(pkg.repository?.url ?? pkg.repository ?? '').replace(/^git\+/, '').replace(/\.git$/, '')
  const norm = u => String(u ?? '').toLowerCase().replace(/\/+$/, '')
  if (manifest.authorUrl && repoUrl && norm(manifest.authorUrl) === norm(repoUrl)) {
    errors.push("manifest.authorUrl is the plugin's own repository; use the author's profile")
  }
  // GitHub, and so the directory, recognise a licence only when LICENSE is the
  // licence's text and nothing else: one added paragraph made it "Other".
  if (exists('LICENSE')) {
    const license = read('LICENSE').replace(/\r\n/g, '\n').trim()
    if (/^MIT License\b/.test(license) && !license.endsWith('SOFTWARE.')) {
      errors.push('LICENSE has text after the MIT licence, so GitHub does not recognise it; move it elsewhere')
    }
  }
  // Atlas VTT's updates window shows what an update brings from here.
  if (!exists('CHANGELOG.md')) errors.push('CHANGELOG.md is missing; run npm run changelog')
  else {
    const changelog = read('CHANGELOG.md').replace(/\r\n/g, '\n')
    if (!changelog.includes(`\n## ${manifest.version} - `)) errors.push(`CHANGELOG.md has nothing about ${manifest.version}; write docs/releases/${manifest.version}.md and run npm run changelog`)
    else if (changelog !== changelogOf(dir, '')) errors.push('CHANGELOG.md is not what docs/releases/ says; run npm run changelog')
  }
  if (exists('.obsidian')) errors.push('.obsidian/ is a vault folder; a plugin repository has none')

  if (release !== undefined) {
    if (!SEMVER.test(release)) errors.push(`release ${release} must be exactly x.y.z, with no "v"`)
    else if (release !== manifest.version) errors.push(`release ${release} != manifest version ${manifest.version}`)
  }

  if (!exists('dist/main.js')) {
    errors.push('dist/main.js is missing; run npm run build first')
    return { errors, warnings }
  }
  const bundle = read('dist/main.js')
  const blocking = {
    'shell execution (child_process)': /child_process/,
    'eval()': /[^.\w]eval\(/,
    'runtime script-element creation': /\.createElement\(\s*["']script["']/,
    'a source map': /sourceMappingURL=/,
    'an absolute local path': /\/Users\/|\/home\/runner\/|[A-Z]:\\\\Users\\\\|[A-Z]:[\\/]+DnD/,
  }
  for (const [label, re] of Object.entries(blocking)) if (re.test(bundle)) errors.push(`dist/main.js contains ${label}`)
  const scorecard = { 'new Function(': /new Function\(/, innerHTML: /\.innerHTML\s*=/, localStorage: /localStorage\./ }
  for (const [label, re] of Object.entries(scorecard)) if (re.test(bundle)) warnings.push(`dist/main.js contains ${label}`)
  if (Buffer.byteLength(bundle) > 5 * 1024 * 1024) errors.push('dist/main.js is larger than 5 MB')
  const hosts = [...new Set(bundle.match(/https?:\/\/[a-z0-9.-]+\.[a-z]{2,}/gi) ?? [])].filter(
    h => !/w3\.org|reactjs\.org|react\.dev|github\.com|mozilla\.org|fb\.me|example\.com|creativecommons\.org/.test(h),
  )
  // A host the README names is disclosed; only the others are worth a warning.
  const readme = exists('README.md') ? read('README.md') : ''
  const undisclosed = hosts.filter(h => !readme.includes(h.replace(/^https?:\/\//, '')))
  if (undisclosed.length) warnings.push(`dist/main.js names hosts the README must disclose: ${undisclosed.join(', ')}`)
  for (const f of ['styles.css', 'manifest.json']) if (!exists(`dist/${f}`)) errors.push(`dist/${f} is missing`)
  if (exists('dist/manifest.json') && read('dist/manifest.json') !== read('manifest.json')) errors.push('dist/manifest.json differs from manifest.json')

  return { errors, warnings }
}

/** Prints the result the way both preflights do; the exit code. */
export function report(dir, { errors, warnings }, extra = '') {
  for (const w of warnings) console.warn(`warning  ${w}`)
  for (const e of errors.slice(0, 40)) console.error(`error    ${e}`)
  if (errors.length > 40) console.error(`… and ${errors.length - 40} more`)
  console.log(`[preflight] ${dir}: ${extra}${errors.length} error(s), ${warnings.length} warning(s)`)
  return errors.length ? 1 : 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = process.argv.slice(2)
  const at = args.indexOf('--release')
  const release = at >= 0 ? (args[at + 1] ?? '') : undefined
  const positional = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--release')
  const dir = path.resolve(positional[0] ?? '.')
  process.exit(report(dir, pluginChecks(dir, { release })))
}
