/**
 * Yeni açılan panel ve sayfa bir an dokunuşa kapalı. Düğmeler hep aynı yerde:
 * çift dokunuşun ikincisi ya da gösteriyi hızlandıran dokunuş, daha görülmemiş
 * bir kararı (zamanı ilerletmek, gazeteden seçmek, gece planı) veriyordu.
 */
export const QUIET = { panel: 350, sheet: 600 } as const;
/** Parmağın inişinden sonra tıklaması en geç bu kadar sonra geliyor: daha uzun basış tıklama sayılmıyor. */
const PRESS = 1000;

export class Quiet {
  #until = 0;
  /** Bu ana kadarki tıklamalar, kabul edilmemiş bir inişin. */
  #swallow = 0;

  constructor(private readonly now: () => number = () => performance.now()) {}

  /** Parmak o an ekrandaysa kalkışının tıklaması da yeni panele düşüyor: bir sonraki inişe kadar hiçbiri geçmiyor. */
  open(kind: keyof typeof QUIET): void {
    this.#swallow = this.now() + PRESS;
    this.#until = Math.max(this.#until, this.now() + QUIET[kind]);
  }

  /**
   * Parmak indi: kabul mü? `at` olayın kendi saati: ağır bir karede biriken dokunuş
   * geç işleniyor, ama oyuncu ona panel açılmadan dokunmuştu. Reddedilen dokunuş
   * bekleyişi uzatıyor, durmadan dokunan hiçbir şey seçmiyor.
   */
  down(at: number): boolean {
    const ok = at >= this.#until;
    this.#swallow = ok ? 0 : at + PRESS;
    if (!ok) this.#until = Math.max(this.#until, at + QUIET.panel);
    return ok;
  }

  /** Tıklama kabul mü? `detail` 0: klavye ya da ekran okuyucu, onlar beklemiyor. */
  click(detail: number, at: number): boolean {
    return !detail || at >= this.#swallow;
  }

  /** Açılmasına kalan süre, ms. */
  get left(): number {
    return Math.max(0, this.#until - this.now());
  }
}
