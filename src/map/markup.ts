// All markup of the page goes through here. Names in it come from maps, notes and generators that others wrote, so whoever writes it escapes them with esc().
// What was forgotten does no harm either: it is read in a page of its own, where nothing runs or loads, and only the parts named below go on from there.
export const esc = (s: unknown) => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

/** Every kind of element that the map's own markup uses. */
export const KNOWN = new Set(('a article b br button canvas dd details dialog div dl dt fieldset footer form h1 h2 h3 i img input label legend li main ol option p pre section select small span strong summary ul '
  + 'circle defs ellipse g line lineargradient path polygon polyline rect stop svg').split(' '));
const LINK = /^(href|src|action|formaction|xlink:href)$/i, FAIR = /^(https?:|app:|blob:|data:image\/|data:text\/plain|[^:]*$|[./#?])/i;
export const fair = (name: string, value: string) => !/^on|^srcdoc$/i.test(name) && (!LINK.test(name) || FAIR.test(value.trim()));

function read(markup: string, drawing: boolean): Node[] {
  const { body } = new DOMParser().parseFromString('<body>' + (drawing ? `<svg>${markup}</svg>` : markup), 'text/html');
  for (const el of body.querySelectorAll('*')) { if (!KNOWN.has(el.localName.toLowerCase())) { el.remove(); continue; } for (const { name, value } of [...el.attributes]) if (!fair(name, value)) el.removeAttribute(name); }
  return [...(drawing ? body.firstElementChild : body).childNodes];
}
/** Puts markup in an element, in place of what was there. */
export const fill = (el: Element, markup: string) => el.replaceChildren(...read(markup, el.namespaceURI === 'http://www.w3.org/2000/svg'));
/** Puts it before what is there. */
export const lead = (el: Element, markup: string) => el.prepend(...read(markup, false));
