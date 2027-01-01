// The stamina bar: a strip right under the banner of the sky dial, along its lower edge. What is left fills it from the left, and on a large map marks like those of the minutes on a clock tell how much that is. Both maps have it, with the same markup around it.

/** How wide the strip is; how high at its ends, with the part that the banner covers; the banner's edge over it, which begins and ends a little further out and rises in the middle; how many marks there are, which of them are long, and the two lengths. */
interface Cut { width: number; high: number; out: number; rise: number; marks: number; long: number; size: [number, number] }
const LARGE: Cut = { width: 300, high: 31, out: 5, rise: 3.5, marks: 20, long: 5, size: [6, 11] }, SMALL: Cut = { width: 130, high: 15.5, out: 5, rise: 2.6, marks: 0, long: 1, size: [0, 0] };

/** The bar on a large map or a small one, with so much stamina left, from 0 to 1. left is empty when nothing is, and end when nothing is missing either. */
export function stripOf(level: number, small: boolean) {
  const { width, high, out, rise, marks, long, size } = small ? SMALL : LARGE, span = width + 2 * out, n = (v: number) => +v.toFixed(2);
  const foot = (x: number) => high - 4 * rise * (x + out) * (width + out - x) / span ** 2, slope = (x: number) => -4 * rise * (width - 2 * x) / span ** 2;
  const upTo = (x: number) => `M0 0H${n(x)}V${n(foot(x))}Q${n(x / 2)} ${n(foot(x) - slope(x) * x / 2)} 0 ${n(foot(0))}z`; // a part of the same curve, exactly
  const k = Math.min(1, Math.max(0, level)), at = width * k;
  return {
    width, height: high, rim: upTo(width), left: k ? upTo(at) : '', end: k && k < 1 ? `M${n(at)} 0V${n(foot(at))}` : '',
    marks: Array.from({ length: Math.max(0, marks - 1) }, (_, i) => { const x = width * (i + 1) / marks; return `M${n(x)} ${n(foot(x))}v${-size[+((i + 1) % long === 0)]}`; }).join(''),
  };
}

/** Finds the bar in this map, and returns what shows how much stamina is left, from 0 to 1. none: the party is worn out. */
export function staminaBar(root: HTMLElement) {
  const el = root.querySelector<HTMLElement>('#stamina'), svg = el.querySelector('svg');
  return (level: number, none: boolean, small: boolean) => {
    root.classList.toggle('worn', none); const s = stripOf(level, small), v = Math.round(level * 100); el.ariaValueNow = String(v); el.ariaValueText = none ? 'Worn out' : v > 66 ? 'High' : v > 33 ? 'Half' : 'Low';
    svg.setAttribute('width', String(s.width)); svg.setAttribute('height', String(s.height)); for (const [k, d] of [['bed', s.rim], ['left', s.left], ['marks', s.marks], ['end', s.end], ['rim', s.rim]]) svg.querySelector('.' + k).setAttribute('d', d);
  };
}
