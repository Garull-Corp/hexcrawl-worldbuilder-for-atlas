// The one place where the whole vault is listed. A note belongs to a hex by a property, a member is found by its name and a table by being one, and any of them may lie anywhere.
// So there is no folder to look in instead. Only names and properties are read this way, and nothing of it leaves Obsidian.
import type { App } from 'obsidian';

export const notesOf = (app: App) => app.vault.getMarkdownFiles();
export const booksOf = (app: App) => app.vault.getFiles().filter(f => f.extension.toLowerCase() === 'pdf');
