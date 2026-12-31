// Whatever the map writes into the page has to be known to its own cleaner, or it would vanish there without a word.
import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { KNOWN, esc, fair } from '../src/map/markup';

it('knows every element that the map, its panels and the start page write', () => {
  const files = ['src/index.ts', 'src/map/hexcrawl.html', ...['map', 'party', 'start'].flatMap(d => readdirSync(`src/${d}`).filter(f => f.endsWith('.ts')).map(f => `src/${d}/${f}`))];
  const used = new Set(files.flatMap(f => [...readFileSync(f, 'utf8').matchAll(/<\/([a-z][a-zA-Z0-9]*)>/g), ...readFileSync(f, 'utf8').matchAll(/<([a-z][a-zA-Z0-9]*)(?= [a-z-]+=)/g)].map(m => m[1].toLowerCase())));
  expect(used.size).toBeGreaterThan(30); expect([...used].filter(t => !KNOWN.has(t))).toEqual([]);
});
it('knows nothing that runs or loads a page', () => { for (const t of ['script', 'iframe', 'object', 'embed', 'link', 'meta', 'base', 'style', 'template', 'foreignobject', 'use', 'animate']) expect(KNOWN.has(t)).toBe(false); });
it('leaves out what runs, and links that are none', () => {
  for (const [n, v] of [['onerror', 'x()'], ['ONCLICK', 'x()'], ['srcdoc', '<p>'], ['href', 'javascript:alert(1)'], ['href', ' JavaScript:alert(1)'], ['src', 'vbscript:x'], ['xlink:href', 'data:text/html,x'], ['href', 'java\tscript:alert(1)']]) expect(fair(n, v)).toBe(false);
  for (const [n, v] of [['href', 'https://watabou.github.io/x?seed=1'], ['href', '#'], ['href', '?world=5'], ['src', 'app://x/C:/a.png?1'], ['src', 'data:image/png;base64,AA'], ['class', 'one:two'], ['aria-label', 'Close']]) expect(fair(n, v)).toBe(true);
});
it('takes a name for a name', () => { expect(esc('<img src=x onerror="a">')).toBe('&#60;img src=x onerror=&#34;a&#34;&#62;'); });
