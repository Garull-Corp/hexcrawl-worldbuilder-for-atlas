// The website's stand-ins for what Obsidian adds to every page, as much of it as the map uses. In Obsidian this file is left out.
const page = window.document, element = (tag: string) => page.createElementNS('http://www.w3.org/1999/xhtml', tag);
Object.assign(window, { activeDocument: page, createEl: element, createDiv: () => element('div') });
export {};
