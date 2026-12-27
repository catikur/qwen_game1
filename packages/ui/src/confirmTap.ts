/** İlk dokunuşu alan yol. */
export interface Armed<Choice extends string = string> {
  /** Hangi soru: başka bir sorunun onayı geçmesin. */
  key: string;
  choice: Choice;
  /** Dokunuşun anı (ms). */
  at: number;
}

/** Çift dokunuş onay değil: ikinci dokunuş bu kadar sonra gelmeli. */
const CONFIRM_AFTER_MS = 350;

/** Dönüşü olmayan seçim (Tur 132): ilk dokunuş soruyor, onay ayrı bir dokunuş. */
export function confirmTap(armed: Armed | null, key: string, choice: string, now: number): 'arm' | 'wait' | 'go' {
  if (armed?.key !== key || armed.choice !== choice) return 'arm';
  return now - armed.at < CONFIRM_AFTER_MS ? 'wait' : 'go';
}
