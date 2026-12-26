/** Arsanın üstündeki çerçevelerin rengi; `safe` renk körlüğü paletinde. Zararın çerçevesi ayrıca kesik çizgili (stage.ts). */
import type { Mark } from '../pick';

export type Shade = Mark | 'glow' | 'bad';
const plain: Record<Shade, string> = { open: '#ffffff', grow: '#ffd23d', chosen: '#ffe45c', helps: '#19d873', hurts: '#ff5142', glow: '#ffd23d', bad: '#ff5142' };
export const MARK_COLORS = { plain, safe: { ...plain, helps: '#2f9dff', hurts: '#ff8a00', bad: '#ff8a00' } satisfies Record<Shade, string> };
