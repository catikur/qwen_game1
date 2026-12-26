/**
 * Eski Lite'tan gelen oyuncu (docs/LITE-2-TASARIMI.md §7). İki oyun aynı
 * adreste: eskinin kaydı, hesabı ve ayarları tarayıcıda duruyor. Yalnız
 * okunuyorlar: eski oyuna dönülürse yerinde olsunlar. Karşılaşma bir kez.
 */
import { MAX_PAST } from '@capital/lite2-model';
import { ACCOUNT, type Shelf } from './keep';
import type { Session, Settings } from './session';

/** Karşılama sayfasına: eski yıldızlar, verdikleri sermaye, ligdeki (adlı) hesap da geldi mi. */
export interface Old {
  stars: number;
  capital: number;
  account: boolean;
}

/** Bu cihaz eski oyunla karşılaştı. */
const MET = 'cf-lite2-met';
/** Yıldızı olmayan oyuncunun eski şehri bu kadar görevle anı oluyor: bir bakıp çıkanınki değil. */
const ENOUGH = 4;

type Json = Record<string, unknown>;
const parse = (text: string | null): Json => {
  try {
    const found: unknown = JSON.parse(text ?? 'null');
    return found && typeof found === 'object' ? (found as Json) : {};
  } catch {
    return {};
  }
};
const count = (x: unknown): number | null => (Number.isInteger(x) && (x as number) >= 0 && (x as number) <= MAX_PAST ? (x as number) : null);

/** Eski ayarların karşılığı; bilinmeyen değer yeni oyunun varsayılanında kalıyor. */
function settings({ language, textSize, palette, motion, sound, volume, haptics }: Json): Partial<Settings> {
  const level = ['low', 'medium', 'high'].indexOf(volume as string) + 1;
  const text = ['normal', 'large', 'larger'].indexOf(textSize as string);
  return {
    ...(language === 'tr' || language === 'en' || language === 'de' ? { lang: language } : {}),
    ...(text >= 0 ? { text: text as Settings['text'] } : {}),
    ...(sound === false ? { sound: 0 } : level ? { sound: level as Settings['sound'] } : {}),
    palette: palette === 'colorblind',
    calm: motion === 'reduce',
    buzz: haptics !== false,
  };
}

/** Eski oyuncu ilk kez açtıysa holdingi, hesabı ve (yeni oyunda daha bir şey yapmadıysa) ayarları geliyor. */
export function meetOld(session: Session, shelf: () => Shelf = () => localStorage): Old | null {
  try {
    const store = shelf();
    if (store.getItem(MET) !== null) return null;
    const { state } = parse(store.getItem('lite.save'));
    const { stars, goal } = (state ?? {}) as Json;
    const own = count(stars);
    const played = own !== null && (own > 0 || (count(goal) ?? 0) >= ENOUGH);
    const found = parse(store.getItem('lite.league.account'));
    // Kaydı yazılamamış önceki denemenin bıraktığı hesap da geliyor.
    const mine = JSON.stringify(found);
    const account = typeof found.id === 'string' && typeof found.token === 'string' && [null, mine].includes(store.getItem(ACCOUNT));
    if (!played && !account) return null;
    if (session.untouched) session.set(settings(parse(store.getItem('lite.settings'))));
    if (account) {
      store.setItem(ACCOUNT, mine);
      session.join(found.id as string);
    }
    const capital = played ? session.inherit(own) : 0;
    // Kayıt yazılamadıysa (depo dolu) sonraki açılışta yeniden.
    if (!session.trouble) store.setItem(MET, '1');
    return capital ? { stars: own!, capital, account: account && !!found.name } : null;
  } catch {
    // Depo kapalı: eski oyun da burada saklanmamış.
    return null;
  }
}
