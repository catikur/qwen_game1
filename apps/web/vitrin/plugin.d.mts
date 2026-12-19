import type { Plugin } from 'vite';
import type { StoreLinks, VitrinLang, ShotName } from './content.mjs';

export const FONTS: readonly string[];
export function langPath(lang: VitrinLang): string;
export function pageFile(lang: VitrinLang): string;
export function pageUrl(lang: VitrinLang): string;
export function cardFile(lang: VitrinLang): string;
export function shotFile(lang: VitrinLang, name: ShotName): string;
export function escapeHtml(text: string): string;
export function renderPage(lang: VitrinLang, links?: StoreLinks): string;
export function vitrinFiles(read?: (path: string) => Uint8Array | string): { fileName: string; source: string | Uint8Array }[];
export function vitrin(): Plugin;
