// What is used of Obsidian and of Atlas VTT beyond what their types tell. None of it is promised by either, so everything that asks for it can do without.
import type { App, EventRef, TFile } from 'obsidian';

/** The other plugins that are on, by their id. */
export const pluginsOf = (app: App) => (app as unknown as { plugins: { plugins: Record<string, { api?: unknown } | undefined> } }).plugins.plugins;
/** Events of Atlas's own on the workspace. */
export interface AtlasEvents { on(name: 'atlas-vtt:api-ready' | 'atlas-vtt:api-unload', heard: () => void): EventRef; trigger(name: 'atlas-vtt:refresh-assets'): void }
/** Atlas's view, to its drawing and its assets. */
export interface AtlasView { _serviceManager: { getRendererService(): { getRenderer(): AtlasRenderer }; getAssetService(): { setPlayerCharacters(ids: (string | undefined)[], on: boolean): Promise<unknown> } } }
export interface AtlasRenderer {
  getMapImage(): { deps: { service: { client: { prebuild(read: () => Promise<ArrayBuffer>, of: { path: string; size: number; mtime: number }): Promise<unknown> }; open(file: TFile): Promise<{ handle: unknown }>; close(handle: unknown): void } } };
  getAppInstance(): { ticker: { started: boolean; start(): void; stop(): void } };
  getViewportInstance(): { setZoom(zoom: number, centred: boolean): void; moveCenter(x: number, y: number): void };
  getGridSystem?(): { setGridType?(type: string): void } | null;
}
/** A scene's file. */
export interface SceneFile { state: { background?: string | null; grid: Record<string, unknown>; objects: { tokens: Record<string, unknown>; fog?: Record<string, unknown> }; levels?: { id: string; elevation?: { bottom: number } }[] } }
/** A note's properties. Anybody may have written them, so nothing is known of what they hold. */
export type Props = Record<string, unknown>;
