/**
 * `node:test` ve `node:assert/strict` için asgari tipler.
 *
 * Proje bilinçli olarak `@types/node` taşımıyor (çekirdek tarayıcıda
 * koşuyor, Node API'sine dokunmamalı). Testlerin kullandığı yüzey küçük;
 * onu burada tarif etmek, bütün Node tiplerini çekirdeğin tip alanına
 * sokmaktan daha dürüst. Denge testinin bölüm paylaşımı (Tur 99) yalnız
 * `node:fs`'in dosya açıp kapatmasını, geç oyunun ölçümü (Tur 131) yalnız
 * işçi iş parçacığının ileti alışverişini kullanıyor.
 */
declare module 'node:test' {
  type TestFn = () => void | Promise<void>;
  export function test(name: string, fn: TestFn): void;
  export function describe(name: string, fn: () => void): void;
  export function afterEach(fn: TestFn): void;
  export function before(fn: TestFn): void;
  export default test;
}

declare module 'node:assert/strict' {
  interface Assert {
    (value: unknown, message?: string): asserts value;
    ok(value: unknown, message?: string): asserts value;
    equal<T>(actual: unknown, expected: T, message?: string): asserts actual is T;
    notEqual(actual: unknown, expected: unknown, message?: string): void;
    deepEqual<T>(actual: unknown, expected: T, message?: string): asserts actual is T;
    notDeepEqual(actual: unknown, expected: unknown, message?: string): void;
    match(value: string, pattern: RegExp, message?: string): void;
    rejects(promise: Promise<unknown>, message?: string): Promise<void>;
    /** Beklenen hata: sınıfı ya da doğrulayan işlev (Tur 75). */
    rejects(promise: Promise<unknown>, expected: (new (...args: never[]) => Error) | ((error: unknown) => boolean), message?: string): Promise<void>;
    fail(message?: string): never;
  }
  const assert: Assert;
  export default assert;
}

declare module 'node:fs' {
  /** `'wx'`: dosya varsa `EEXIST` hatası; bölümü ilk açan süreç alıyor. */
  export function openSync(path: string, flags: string): number;
  export function closeSync(fd: number): void;
}

declare module 'node:os' {
  export function availableParallelism(): number;
}

declare module 'node:worker_threads' {
  export const isMainThread: boolean;
  interface MessagePort {
    on(event: 'message', listener: (value: any) => void): void;
    postMessage(value: unknown): void;
  }
  export const parentPort: MessagePort | null;
  export class Worker {
    constructor(file: URL);
    on(event: 'message', listener: (value: any) => void): this;
    on(event: 'error', listener: (error: Error) => void): this;
    postMessage(value: unknown): void;
    terminate(): Promise<number>;
  }
}
