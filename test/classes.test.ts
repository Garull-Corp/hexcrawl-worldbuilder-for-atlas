// Over a scene the map lies inside Atlas, whose own buttons are of the class "btn": one of that name in the map would get Atlas's looks.
import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';

it('has no button of the class that Atlas styles', () => {
  const files = ['map', 'party', 'obsidian', 'start', 'web'].flatMap(d => readdirSync(`src/${d}`).filter(f => /\.(ts|css|html)$/.test(f)).map(f => `src/${d}/${f}`));
  expect(files).toContain('src/map/hexcrawl.css');
  expect(files.filter(f => /(?<![\w-])btn(?![\w-])/.test(readFileSync(f, 'utf8')))).toEqual([]);
});
