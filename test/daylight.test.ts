// The light both maps take the colours of their sky from.
import { expect, it } from 'vitest';
import { daylight } from '../src/map/clock';
import { lightOf } from '../src/map/daylight';

const hours = daylight(7), light = lightOf(hours);
it('is night at midnight and day at noon, on any day', () => { for (const d of [0, 3, 40]) { expect(light(d * 24).night).toBe(1); expect(light(d * 24 + 12).night).toBe(0); } });
it('grows light and dark by the hours of that day', () => { for (const d of [0, 5]) { expect(light(d * 24 + hours.sunup(d) - .1).night).toBeCloseTo(1); expect(light(d * 24 + hours.sunup(d) + 1.5).night).toBeCloseTo(0); expect(light(d * 24 + hours.sundown(d)).night).toBeCloseTo(1); } });
it('has a sun that is stronger than the moon, and always stands over the land', () => { expect(light(12).power).toBeGreaterThan(light(0).power); for (let t = 0; t < 24; t++) expect(light(t).dir[1]).toBeGreaterThan(0); });
