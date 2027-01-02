// Reads the files of a village or city off the page's own thread: a village's drawing has 10 MB. It answers with the place as the text that is kept, or with what is wrong.
import { readPlace } from './settle';
import type { Maker } from './settle';

export interface Files { maker: Maker; json: string; svg: string; name: string; link: string }
self.onmessage = ({ data: d }: MessageEvent<Files>) => { try { postMessage({ text: JSON.stringify(readPlace(d.maker, d.json, d.svg, d.name, d.link).place) }); } catch (e) { postMessage({ wrong: (e as Error).message }); } };
// The types of a page, not of a worker, are loaded; this is the worker's own call.
declare function postMessage(message: unknown): void;
