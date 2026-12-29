import { app } from './tr/app';
import { appPlay } from './tr/appPlay';
import { finance } from './tr/finance';
import { trade } from './tr/trade';
import { hud } from './tr/hud';
import { hudPlay } from './tr/hudPlay';
import { panels } from './tr/panels';
import { panelsPlay } from './tr/panelsPlay';

/**
 * Türkçe sözlük: grup modüllerinin birleşimi. Her modül anahtarlarını kendi
 * önekiyle yazar (`panels.`, `hud.`, `finance.`, `trade.`, `app.`), çakışma olmaz.
 * `panelsPlay`, `hudPlay` (Tur 80) ve `appPlay` (Tur 138) aynı öneklerin oyunun
 * içindeki anahtarları.
 */
export const tr = { ...panels, ...panelsPlay, ...hud, ...hudPlay, ...finance, ...trade, ...app, ...appPlay } as const;
