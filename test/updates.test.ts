import type { Plugin } from 'obsidian';
import { expect, test, vi } from 'vitest';
import own from '../CHANGELOG.md?raw';
import manifest from '../manifest.json';
import { REPOSITORY, joinUpdates, releasesIn } from '../src/obsidian/updates';
import pkg from '../package.json';

const LOG = '# Changelog\n\n## 1.1.0 - 2026-12-20\n\n### New\n\n- Two.\n\n## 1.0.0\n\n- One.\n';

/** An Obsidian in which Atlas comes and goes. */
function vault(api?: unknown) {
  const atlas = { api }, heard: Record<string, () => void> = {}, ends: (() => void)[] = [];
  const plugin = { manifest, app: { plugins: { plugins: { 'atlas-vtt': atlas } }, workspace: { on: (name: string, f: () => void) => { heard[name] = f; return {}; } } }, register: (f: () => void) => ends.push(f), registerEvent: () => {} };
  return { plugin: plugin as unknown as Plugin, comes(next: unknown) { atlas.api = next; heard['atlas-vtt:api-ready'](); }, goes() { atlas.api = undefined; heard['atlas-vtt:api-unload'](); }, off: () => ends.forEach(f => f()) };
}
const atlasWith = () => { const out = vi.fn(), signIn = vi.fn((_: unknown) => out); return { api: { companions: { signIn } }, signIn, out }; };

test('reads the releases of a changelog, also with the line ends of Windows', () => {
  const want = [{ version: '1.1.0', date: '2026-12-20', markdown: '### New\n\n- Two.' }, { version: '1.0.0', markdown: '- One.' }];
  expect(releasesIn(LOG)).toEqual(want); expect(releasesIn(LOG.replace(/\n/g, '\r\n'))).toEqual(want);
});

test('our own changelog begins with this version and keeps to what Atlas takes', () => {
  const notes = releasesIn(own); expect(notes[0].version).toBe(manifest.version);
  for (const n of notes) { expect(n.date).toBeTruthy(); expect(n.markdown).toBeTruthy(); expect(n.markdown.length).toBeLessThanOrEqual(20_000); expect(n.markdown).not.toMatch(/!\[|\]\(\.\./); }
  expect(pkg.repository.url).toContain(`github.com/${REPOSITORY}.git`);
});

test('signs in once with an Atlas that is there already, and out when switched off', () => {
  const { api, signIn, out } = atlasWith(), v = vault(api); joinUpdates(v.plugin, LOG); v.comes(api);
  expect(signIn).toHaveBeenCalledTimes(1);
  expect(signIn).toHaveBeenCalledWith({ id: manifest.id, repository: REPOSITORY, needsApi: { major: 0, minor: 4 }, notes: releasesIn(LOG) });
  v.off(); expect(out).toHaveBeenCalledTimes(1);
});

test('signs in when Atlas loads later, and with the next one after it', () => {
  const v = vault(), one = atlasWith(), two = atlasWith(); joinUpdates(v.plugin, LOG);
  v.comes(one.api); v.goes(); v.comes(two.api); v.off();
  expect(one.signIn).toHaveBeenCalledTimes(1); expect(one.out).not.toHaveBeenCalled();
  expect(two.signIn).toHaveBeenCalledTimes(1); expect(two.out).toHaveBeenCalledTimes(1);
});

test('an Atlas without the window, or one that refuses, stops nothing', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  for (const api of [{}, { companions: { signIn() { throw Error('no'); } } }]) { const v = vault(api); expect(() => { joinUpdates(v.plugin, LOG); v.off(); }).not.toThrow(); }
  expect(warn).toHaveBeenCalledTimes(1); warn.mockRestore();
});
