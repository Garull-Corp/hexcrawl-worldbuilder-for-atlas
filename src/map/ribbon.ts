// The banner under the sky dial. A long name takes a second or a third line, and the cloth grows to hold it.
// Its folded ends are a drawing of their own, so that they can pass behind the card while the band runs over it.
import { fill, lead } from './markup';

/** How wide the band is, how large it is drawn, and for one, two and three lines: the size of the letters, of a line, and how much the cloth grows. */
const LARGE = { band: 310, scale: 1, size: [32, 28, 28], line: [33.6, 30, 30], grow: [0, 28, 58], pad: 34 };
const SMALL = { band: 188, scale: 176 / 236, size: [24, 20, 18], line: [25.2, 21, 19], grow: [0, 17, 32], pad: 22 };
const EDGE = 'stroke="#36110d" stroke-width="3" stroke-linejoin="round"';

export function banner(root: HTMLElement) {
  const ribbon = root.querySelector<HTMLElement>('#ribbon'), tails = root.querySelector<HTMLElement>('#tails'), h1 = ribbon.querySelector('h1');
  /** Names the banner, and says how much taller it has become than one line asks for. */
  return (name: string, small: boolean) => {
    const S = small ? SMALL : LARGE, W = S.band + 48, width = W * S.scale, room = width - 2 * S.pad; h1.textContent = name; ribbon.style.width = width + 'px'; // or the name would be measured on the band as it was, of a map that had another size
    const set = (n: number, size = S.size[n], line = S.line[n]) => Object.assign(h1.style, { left: h1.style.right = S.pad + 'px', fontSize: size + 'px', lineHeight: line + 'px', whiteSpace: n ? 'normal' : 'nowrap' });
    let n = 0; set(0); if (h1.scrollWidth > room + 1) {
      const lines = () => Math.round(h1.offsetHeight / parseFloat(h1.style.lineHeight)); set(1); n = 1;
      if (lines() > 2) { set(2); n = 2; for (let size = S.size[2]; lines() > 3 && size > 12; size--) set(2, size); }
    }
    const G = S.grow[n] / S.scale, R = W - 24, b = 58 + G, draw = (paths: string) => `<svg viewBox="0 0 ${W} ${76 + G}" width="${width}" height="${(76 + G) * S.scale}" aria-hidden="true">${paths}</svg>`;
    fill(tails, draw(`<path d="M3 22H45V${b + 10}L3 ${b + 15} 15 ${47 + G / 2}zM${W - 3} 22H${W - 45}V${b + 10}L${W - 3} ${b + 15} ${W - 15} ${47 + G / 2}z" fill="#6f2119" ${EDGE}/><path d="M24 ${b}l21 10v-11zM${R} ${b}l-21 10v-11z" fill="#4d1510" ${EDGE}/>`));
    ribbon.querySelector('svg')?.remove(); lead(ribbon, draw(`<path d="M24 5Q${W / 2} -2 ${R} 5V${b}Q${W / 2} ${b - 7} 24 ${b}z" fill="#892b21" ${EDGE}/>`));
    return S.grow[n];
  };
}
