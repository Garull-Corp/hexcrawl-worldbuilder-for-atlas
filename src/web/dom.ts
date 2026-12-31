// The website's stand-ins for what Obsidian adds to every page, as much of it as the map uses. In Obsidian this file is left out.
const page = window.document;
Object.assign(window, { activeDocument: page, createEl: (tag: string) => page.createElement(tag), createDiv: () => page.createElement('div') });
