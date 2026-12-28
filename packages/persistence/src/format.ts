import type { GameState } from '@capital/core';

/*
 * Kaydın biçimi: depo (`index.ts`) ve kaydı açan göçler (`open.ts`) aynı
 * türleri kullanıyor. Ayrı dosya, çünkü göçler geç iniyor (Tur 138): ikisi
 * birbirini içe aktarsaydı parçaları da birbirine bağlanırdı.
 */

export interface SaveMeta {
  slot: number;
  name: string;
  companyName: string;
  day: number;
  netWorth: number;
  updatedAtIso: string;
  schemaVersion: number;
  gameVersion: string;
  playTimeMs: number;
}

export interface SaveRecord {
  meta: SaveMeta;
  state: GameState;
}

/**
 * Kaydın neden açılmadığı (Tur 75). Arayüz bunu oyuncunun dilinde söylüyor
 * (`app.load.problem.*`); `reason` geliştiricinin Türkçe açıklaması (günlük,
 * testler). İngilizce ve Almanca oyunda da Türkçe gerekçe görünüyordu.
 */
export type LoadProblem = 'notJson' | 'noVersion' | 'newer' | 'noMigration' | 'broken' | 'unreadable' | 'empty' | 'reportWithoutSave';

export type LoadOutcome =
  | { ok: true; state: GameState; migratedFrom?: number }
  | { ok: false; problem: LoadProblem; reason: string; version?: number };

/** Hata raporunun türü (`packages/ui/src/bugReport.ts`): içe aktarma raporun içindeki kaydı açıyor. */
export const BUG_REPORT_KIND = 'capitalforge-bug-report';
