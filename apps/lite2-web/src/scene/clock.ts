/** Sahnenin saati: süren hareketler ve karelerin geçirdiği süre. Çizimi bilmiyor. */
interface Tween {
  age: number;
  ms: number;
  step: (t: number) => void;
  ease: (t: number) => number;
  done: () => void;
}
const HURRY = 4;
/**
 * Bir karenin hareketi en çok ilerleteceği süre, ms. Yeni başlayanın ilk karesi
 * kısa: sahne o ana kadar durmuş olabilir. Sonrakiler uzun: yavaş çizen cihazda
 * gösteri ağır çekime dönmüyor (hepsi 50 iken, karesi 100 ms süren telefonda
 * 1,5 saniyelik akşam 3 saniyeydi). Donan kare yine de sonuna sıçratmıyor.
 */
const STEP = { first: 50, next: 250 } as const;

export class Clock {
  #tweens = new Set<Tween>();
  #last = 0;
  #speed = 1;

  get running(): boolean {
    return this.#tweens.size > 0;
  }

  add(ms: number, step: (t: number) => void, ease: (t: number) => number): Promise<void> {
    return new Promise((done) => {
      this.#tweens.add({ age: 0, ms: Math.max(1, ms), step, ease, done });
      step(0);
    });
  }

  /** Bir kare. Dönen: arka plandaki hareketin (araç, pervane) adımı, saniye. */
  tick(now: number): number {
    const took = Math.max(0, now - this.#last);
    this.#last = now;
    for (const tw of [...this.#tweens]) {
      tw.age += Math.min(tw.age ? STEP.next : STEP.first, took) * this.#speed;
      const t = Math.min(1, tw.age / tw.ms);
      tw.step(tw.ease(t));
      if (t === 1) {
        this.#tweens.delete(tw);
        tw.done();
      }
    }
    if (!this.running) this.#speed = 1;
    return Math.min(STEP.first, took) / 1000;
  }

  /** Süren gösteriyi hızlandır: beklemek istemeyen oyuncu dokunuyor. */
  hurry(): void {
    this.#speed = this.running ? HURRY : 1;
  }

  /** Hepsi sonuna atlıyor. */
  finish(): void {
    for (const tw of [...this.#tweens]) {
      this.#tweens.delete(tw);
      tw.step(tw.ease(1));
      tw.done();
    }
  }
}
