import { SCHEMA_VERSION } from '@capital/core';
import type { GameState } from '@capital/core';

import type { LoadOutcome, SaveMeta, SaveRecord } from './format';

export { BUG_REPORT_KIND } from './format';
export type { LoadOutcome, LoadProblem, SaveMeta, SaveRecord } from './format';
export { importFromJson } from './open';

/**
 * Kalıcılık katmanı.
 *
 * Önceki projede save sistemi oyunu kırmıştı: state içinde fonksiyon
 * taşındığı için JSON onları sessizce atıyordu. Burada bu sınıf mimari
 * olarak engelleniyor — `GameState` yalnızca veri taşır — ve üstüne
 * şu güvenceler ekleniyor:
 *   - şema sürümü ve migration zinciri,
 *   - her slot için okunabilir metadata,
 *   - bozuk kayıtta sessizce yeni oyuna düşme yerine NET hata,
 *   - JSON dışa/içe aktarma.
 */

const DB_NAME = 'capital-game';
const DB_VERSION = 1;
const STORE = 'saves';
const LS_PREFIX = 'capital-game:save:';

export const AUTOSAVE_SLOT = 0;
export const MAX_SLOTS = 6;

export function buildMeta(state: GameState, slot: number, name: string): SaveMeta {
  const player = state.companies[state.playerCompanyId]!;
  return {
    slot,
    name,
    companyName: player.name,
    day: state.time.day,
    netWorth: Math.round(player.netWorth),
    updatedAtIso: new Date().toISOString(),
    schemaVersion: state.meta.schemaVersion,
    gameVersion: state.meta.gameVersion,
    playTimeMs: state.meta.playTimeMs,
  };
}

// ------------------------------------------------------------- Depolar

/**
 * Kaydın yazıldığı yer (Tur 66).
 *
 * Tarayıcıda IndexedDB, olmazsa yerel depolama, o da olmazsa bellek.
 * Masaüstü sürümü (`apps/desktop`) açılışta kendi deposunu veriyor: her
 * slot bir dosya, oyuncu kaydını görüp yedekleyebiliyor, Steam Cloud
 * eşitleyebiliyor. Kaydın biçimi ve göçler iki yerde de aynı; depo yalnız
 * kaydı taşıyor.
 */
/**
 * Yazmadan hemen önce slotta duran kayda bakan denetim; hata atarsa depo
 * yazmıyor (Tur 75). Okunamayan kayıt `undefined`: kurtarılacak bir şey yok.
 */
export type SaveGuard = (existing: SaveRecord | undefined) => void;

export interface SaveBackend {
  /**
   * `guard` varsa depo onu slotta duran kayıtla, yazmadan hemen önce
   * çağırıyor. Tarayıcıda okuma, denetim ve yazma tek IndexedDB işleminde:
   * başka sekme arada yazamıyor (Codex #105).
   */
  put(record: SaveRecord, guard?: SaveGuard): Promise<void>;
  get(slot: number): Promise<SaveRecord | undefined>;
  /** Yalnız künyeler: listeyi açmak bütün şehirleri okumasın. */
  list(): Promise<SaveMeta[]>;
  remove(slot: number): Promise<void>;
}

let installed: SaveBackend | null = null;

/** Masaüstü kabuğu açılışta çağırıyor; `null` tarayıcının deposuna döner. */
export function setSaveBackend(backend: SaveBackend | null): void {
  installed = backend;
}

function backend(): SaveBackend {
  return installed ?? browserBackend;
}

// ---------------------------------------------------------------- IndexedDB

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    // `indexedDB.open` gizli sekmede ve bölümlenmiş (partitioned) bir
    // çerçevede SENKRON SecurityError atar — onerror'a hiç gelmez. Bu
    // yüzden çağrının kendisi de sarmalanmalı, yoksa açılıştaki
    // `loadGame` yakalanmamış bir reddetmeye düşer ve oyun boot olmaz.
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (error) {
      console.warn('IndexedDB açılamadı, yerel depolamaya düşülüyor.', error);
      resolve(null);
      return;
    }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'meta.slot' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      console.warn('IndexedDB açılamadı, yerel depolamaya düşülüyor.', request.error);
      resolve(null);
    };
  });

  return dbPromise;
}

// ------------------------------------------------------- Yerel depolama

/**
 * `localStorage` da her ortamda yok: gizli sekme kotayı sıfırlar,
 * bölümlenmiş çerçevede erişimin kendisi hata atar. İkisi de olmadığında
 * kayıt sessizce ölmesin diye bellek içi son bir kademe var — o oturum
 * boyunca kaydet/yükle çalışır, sekme kapanınca gider.
 */
const memoryStore = new Map<string, string>();
let localStorageOk: boolean | null = null;

function hasLocalStorage(): boolean {
  if (localStorageOk !== null) return localStorageOk;
  try {
    const probe = LS_PREFIX + 'probe';
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
    localStorageOk = true;
  } catch {
    console.warn('Yerel depolama kullanılamıyor; kayıtlar yalnızca bu oturumda tutulacak.');
    localStorageOk = false;
  }
  return localStorageOk;
}

function storeWrite(key: string, value: string): void {
  if (hasLocalStorage()) {
    try {
      localStorage.setItem(key, value);
      return;
    } catch {
      // kota doldu — bellek kademesine düş
      localStorageOk = false;
    }
  }
  memoryStore.set(key, value);
}

function storeRead(key: string): string | null {
  if (hasLocalStorage()) return localStorage.getItem(key);
  return memoryStore.get(key) ?? null;
}

function storeRemove(key: string): void {
  if (hasLocalStorage()) localStorage.removeItem(key);
  else memoryStore.delete(key);
}

function tx<T>(db: IDBDatabase, mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, mode);
    const request = run(transaction.objectStore(STORE));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// ----------------------------------------------------- Tarayıcının deposu

const browserBackend: SaveBackend = {
  async put(record, guard) {
    const db = await openDb();
    if (db) {
      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction(STORE, 'readwrite');
        const store = transaction.objectStore(STORE);
        let refused: unknown = null;
        transaction.oncomplete = () => resolve();
        transaction.onabort = () => reject(refused ?? transaction.error);
        if (!guard) {
          store.put(record);
          return;
        }
        const read = store.get(record.meta.slot);
        read.onsuccess = () => {
          try {
            guard(read.result as SaveRecord | undefined);
          } catch (error) {
            refused = error;
            transaction.abort();
            return;
          }
          store.put(record);
        };
        // Okunamayan kayıt: işlem düşmesin, üstüne yazılsın.
        read.onerror = (event) => {
          event.preventDefault();
          guard(undefined);
          store.put(record);
        };
      });
      return;
    }
    const key = LS_PREFIX + record.meta.slot;
    if (guard) {
      let existing: SaveRecord | undefined;
      try {
        const raw = storeRead(key);
        existing = raw ? (JSON.parse(raw) as SaveRecord) : undefined;
      } catch {
        existing = undefined;
      }
      guard(existing);
    }
    storeWrite(key, JSON.stringify(record));
  },

  async get(slot) {
    const db = await openDb();
    if (db) return tx<SaveRecord | undefined>(db, 'readonly', (store) => store.get(slot) as IDBRequest<SaveRecord | undefined>);
    const raw = storeRead(LS_PREFIX + slot);
    return raw ? (JSON.parse(raw) as SaveRecord) : undefined;
  },

  async list() {
    const db = await openDb();
    let records: SaveRecord[] = [];
    if (db) {
      records = await tx<SaveRecord[]>(db, 'readonly', (store) => store.getAll() as IDBRequest<SaveRecord[]>);
    } else {
      for (let slot = 0; slot < MAX_SLOTS; slot++) {
        const raw = storeRead(LS_PREFIX + slot);
        if (!raw) continue;
        try {
          records.push(JSON.parse(raw) as SaveRecord);
        } catch {
          /* bozuk kaydı listeye alma */
        }
      }
    }
    return records.map((record) => record.meta);
  },

  async remove(slot) {
    const db = await openDb();
    if (db) await tx(db, 'readwrite', (store) => store.delete(slot));
    else storeRemove(LS_PREFIX + slot);
  },
};

// ------------------------------------------------------------- Genel API

/**
 * Slotta oyunun daha yeni bir sürümünün kaydı var; üstüne yazılmadı (Tur 75).
 *
 * Steam Cloud kaydı cihazlar arasında taşıyor. Steam'in beta dalındaki ya da
 * güncellenmiş öbür cihazdaki oyunun kaydı bu sürüme gelince bu sürüm onu
 * açamıyor (`newer`). Yeni oyunun otomatik kaydı onun üstüne yazıyordu;
 * eşitlenince ilerleme iki cihazda birden gidiyordu. Tarayıcıda da: yeni
 * sürüm başka bir sekmede açılıp yazarken eski sürümün sekmesi açık kalabiliyor.
 */
export class NewerSaveError extends Error {
  constructor(
    readonly slot: number,
    readonly schemaVersion: number,
  ) {
    super(`Slot ${slot}: oyunun daha yeni bir sürümünün kaydı var (v${schemaVersion}), üstüne yazılmadı.`);
    this.name = 'NewerSaveError';
  }
}

function savedSchemaVersion(record: SaveRecord | undefined): number | undefined {
  const version = record?.state?.meta?.schemaVersion ?? record?.meta?.schemaVersion;
  return typeof version === 'number' ? version : undefined;
}

export async function saveGame(state: GameState, slot: number, name?: string): Promise<SaveMeta> {
  const meta = buildMeta(state, slot, name ?? (slot === AUTOSAVE_SLOT ? 'Otomatik kayıt' : `Kayıt ${slot}`));
  // Her yazışta, yazmanın içinde (Codex #105): yeni sürümün sekmesi ya da Steam
  // Cloud oturum sürerken yazmış olabilir.
  await backend().put({ meta, state }, (existing) => {
    const version = savedSchemaVersion(existing);
    if (version !== undefined && version > SCHEMA_VERSION) throw new NewerSaveError(slot, version);
  });
  return meta;
}

export async function listSaves(): Promise<SaveMeta[]> {
  const metas = await backend().list();
  return metas.filter(Boolean).sort((a, b) => a.slot - b.slot);
}

export async function loadGame(slot: number): Promise<LoadOutcome> {
  let record: SaveRecord | undefined;
  try {
    record = await backend().get(slot);
  } catch (error) {
    return { ok: false, problem: 'unreadable', reason: `Kayıt okunamadı: ${(error as Error).message}` };
  }

  if (!record?.state) return { ok: false, problem: 'empty', reason: 'Bu slotta kayıt yok.' };
  // Göçler ve okudukları tablolar geç iniyor (Tur 138): kaydı olmayan oyuncu
  // onları indirmiyor. Parça inmezse söz reddediliyor; kayıt yok sayılmıyor.
  const { openState } = await import('./open');
  return openState(record.state as unknown as Record<string, unknown>);
}

export async function deleteSave(slot: number): Promise<void> {
  await backend().remove(slot);
}

export function exportToJson(state: GameState): string {
  return JSON.stringify({ meta: buildMeta(state, -1, 'Dışa aktarım'), state }, null, 2);
}
