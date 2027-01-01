import type { Plugin } from 'vite';
export const files: () => URL[];
export const fingerprint: (read?: (f: URL) => string) => string;
export const land: () => Plugin;
