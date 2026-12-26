/** Sesler ve titreşim. Ses dosyası yok, her biri birkaç kısa nota; ses açılamazsa oyun sessiz sürüyor. */
export type Sound = 'tap' | 'build' | 'grow' | 'coin' | 'link' | 'chain' | 'news' | 'rival' | 'night' | 'morning' | 'sold' | 'refuse';

/** [frekans, başlangıç sn, süre sn, ses, bitiş frekansı?] */
type Note = [number, number, number, number, number?];
const NOTES: Record<Sound, { wave: OscillatorType; notes: Note[] }> = {
  tap: { wave: 'triangle', notes: [[620, 0, 0.05, 0.07]] },
  build: { wave: 'sine', notes: [[175, 0, 0.17, 0.32, 62], [900, 0.02, 0.05, 0.05]] },
  grow: { wave: 'triangle', notes: [[392, 0, 0.09, 0.12], [587, 0.07, 0.16, 0.12]] },
  coin: { wave: 'triangle', notes: [[1180, 0, 0.08, 0.05]] },
  link: { wave: 'triangle', notes: [[523, 0, 0.12, 0.12], [784, 0.09, 0.2, 0.12]] },
  chain: { wave: 'triangle', notes: [[523, 0, 0.26, 0.13], [659, 0.08, 0.26, 0.13], [784, 0.16, 0.28, 0.13], [1047, 0.24, 0.42, 0.14]] },
  news: { wave: 'sine', notes: [[784, 0, 0.3, 0.14], [1175, 0.13, 0.42, 0.12]] },
  rival: { wave: 'sawtooth', notes: [[140, 0, 0.3, 0.08, 72]] },
  night: { wave: 'sine', notes: [[330, 0, 0.5, 0.1, 220], [494, 0.18, 0.5, 0.05, 330]] },
  morning: { wave: 'sine', notes: [[523, 0, 0.2, 0.08], [659, 0.12, 0.3, 0.08]] },
  sold: { wave: 'triangle', notes: [[392, 0, 0.4, 0.13], [523, 0.12, 0.4, 0.13], [659, 0.24, 0.4, 0.13], [784, 0.36, 0.5, 0.13], [1047, 0.48, 0.7, 0.14]] },
  refuse: { wave: 'square', notes: [[200, 0, 0.12, 0.05, 150]] },
};
const LEVEL = [0, 0.4, 0.75, 1.1] as const;

let context: AudioContext | null = null;

/** Tarayıcı sesi ilk dokunuşta açıyor; her dokunuşta denemek arka plandan dönüşü de kurtarıyor. */
export function unlock(): void {
  try {
    context ??= new AudioContext();
    if (context.state !== 'running') void context.resume().catch(() => undefined);
  } catch {
    // Ses yok.
  }
}

export function play(sound: Sound, level: 0 | 1 | 2 | 3): void {
  if (!context || !level || context.state !== 'running') return;
  const { wave, notes } = NOTES[sound];
  for (const [from, at, length, volume, to] of notes) {
    const start = context.currentTime + at;
    const tone = context.createOscillator();
    const gain = context.createGain();
    tone.type = wave;
    tone.frequency.setValueAtTime(from, start);
    if (to) tone.frequency.exponentialRampToValueAtTime(to, start + length);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume * LEVEL[level], start + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    tone.connect(gain).connect(context.destination);
    tone.start(start);
    tone.stop(start + length + 0.02);
  }
}

/** Titreyebilen cihaz: dokunmatik telefon. Masaüstü tarayıcı da `vibrate` tanıyor ama titremiyor. */
let buzzer: ((sound: Sound) => void) | null = null;
/** Telefon paketinin kendi titreşimi (iPhone: tarayıcısında `vibrate` yok). */
export const setBuzzer = (fn: typeof buzzer): void => void (buzzer = fn);
export const canBuzz = (): boolean => !!buzzer || (typeof navigator !== 'undefined' && 'vibrate' in navigator && matchMedia('(pointer: coarse)').matches);
/** Milisaniye: [titre, dur, titre …]. Dokunuş ve para sessiz: sürekli titreyen telefon yoruyor. */
const BUZZ: Partial<Record<Sound, number[]>> = { build: [14], grow: [10], link: [12], chain: [12, 50, 12, 50, 30], news: [18], rival: [26, 60, 26], sold: [16, 70, 16, 70, 45], refuse: [20, 40, 20] };

export function buzz(sound: Sound): void {
  const pattern = BUZZ[sound];
  if (!pattern) return;
  if (buzzer) buzzer(sound);
  else if (canBuzz()) navigator.vibrate(pattern);
}
