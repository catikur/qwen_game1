/**
 * Arayüz parçaları (iOS `Theme.swift` karşılıkları): cam kart, parlak düğme,
 * ikon karosu, sikke, hap, dolum çubuğu, hap seçici, alt pencere.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import {
  Car,
  Coffee,
  Cpu,
  Croissant,
  Plane,
  Shirt,
  ShoppingBag,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { ChainId } from '@capital/lite-model';
import { useNight } from './hooks';
import { chainColors, css, type GlossName, type Rgb } from './theme';

export const CHAIN_ICONS: Record<ChainId, LucideIcon> = {
  bakery: Croissant,
  coffee: Coffee,
  fashion: Shirt,
  leather: ShoppingBag,
  tech: Cpu,
  energy: Zap,
  auto: Car,
  aviation: Plane,
};

/** Düğümün düz metni (dize, sayı ya da dizi). */
function textOf(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  return '';
}

/**
 * Metnin kesirli genişliğinin (Range) kutununkine oranı. scrollWidth tam
 * sayı: yarım piksel taşma da üç nokta koyuyor. Kutu metne göre daralıyorsa
 * ikisi eşit, oran 1.
 */
function overflow(el: HTMLElement): number {
  const range = document.createRange();
  range.selectNodeContents(el);
  return range.getBoundingClientRect().width / Math.max(1, el.getBoundingClientRect().width);
}

/**
 * Tur 84: tek satıra sığmayan metin önce küçülüyor, en çok `min` oranına
 * kadar (iOS'un `minimumScaleFactor`'ı); yine sığmazsa üç nokta. Almancanın
 * uzun birimleri ("30,50 Tsd. ₺") ve dar telefonlar için.
 *
 * Baştan ölçüm (ölçeği 1'e alıp küçültmek) metnin uzunluğu ya da kutunun
 * genişliği değişince. Öbür değişimlerde (kasa her karede) yalnız taşma
 * okunuyor: tarayıcının zaten yapacağı düzen, yazma yok; aynı uzunlukta
 * daha geniş rakamlar ("11,11" → "88,88") taşırsa yine küçülüyor.
 */
export function Fit({ children, size, min = 0.7, className = '', style, testId }: { children: ReactNode; size: number | string; min?: number; className?: string; style?: CSSProperties; testId?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const text = textOf(children);
  const measured = useRef(-1);
  const fit = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    let scale = 1;
    el.style.setProperty('--fit', '1');
    // Yazı boyu genişlikle tam orantılı değil (harf aralığı): birkaç adımda otur.
    for (let step = 0, ratio = overflow(el); step < 4 && ratio > 1.001 && scale > min; step += 1, ratio = overflow(el)) {
      scale = Math.max(min, Math.floor((scale / ratio) * 0.995 * 1000) / 1000);
      el.style.setProperty('--fit', String(scale));
    }
  }, [min]);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (text.length !== measured.current) {
      measured.current = text.length;
      fit();
    } else if (overflow(el) > 1.001) fit();
  }, [fit, text]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let width = el.clientWidth;
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      fit();
    });
    observer?.observe(el);
    void document.fonts?.ready.then(fit);
    return () => observer?.disconnect();
  }, [fit]);
  const base = typeof size === 'number' ? `${size}px` : size;
  return (
    <span ref={ref} className={`nowrap ${className}`} style={{ ...style, fontSize: `calc(${base} * var(--fit, 1))` }} data-testid={testId}>
      {children}
    </span>
  );
}

export function Glass({ children, className = '', padding, style, id }: { children: ReactNode; className?: string; padding?: number; style?: CSSProperties; id?: string }) {
  return (
    <div id={id} className={`glass ${className}`} style={{ ...(padding !== undefined ? { padding } : {}), ...style }}>
      {children}
    </div>
  );
}

export function Gloss({
  gloss = 'orange',
  radius = 14,
  edge = 4,
  onClick,
  disabled,
  children,
  className = '',
  style,
  label,
  testId,
}: {
  gloss?: GlossName | null;
  radius?: number;
  edge?: number;
  onClick?: () => void;
  disabled?: boolean;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  label?: string;
  testId?: string;
}) {
  return (
    <button
      type="button"
      className={`gloss ${gloss ?? 'off'} ${className}`}
      style={{ ['--radius' as string]: `${radius}px`, ['--edge-size' as string]: `${edge}px`, ...style }}
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      data-testid={testId}
    >
      {children}
    </button>
  );
}

/** Renkli ikon karosu: degrade, üstte ışık çizgisi, altta ince kenar. */
export function IconTile({ icon: Icon, colors, size = 34 }: { icon: LucideIcon; colors: [Rgb, Rgb]; size?: number }) {
  return (
    <span
      className="tile-icon"
      style={{ width: size, height: size, borderRadius: size * 0.35, background: `linear-gradient(180deg, ${css(colors[0])}, ${css(colors[1])})` }}
    >
      <Icon size={size * 0.5} strokeWidth={2.6} />
    </span>
  );
}

export function ChainTile({ chain, size = 34 }: { chain: ChainId; size?: number }) {
  const night = useNight();
  return <IconTile icon={CHAIN_ICONS[chain]} colors={chainColors(chain, night)} size={size} />;
}

/** Kasa yanındaki altın para. */
export function Coin({ size = 30 }: { size?: number }) {
  return (
    <span className="coin" style={{ width: size, height: size, fontSize: size * 0.55 }} aria-hidden>
      ₺
    </span>
  );
}

export function Pill({ text, icon: Icon, size = 8.5 }: { text: string; icon?: LucideIcon; size?: number }) {
  return (
    <span className="pill" style={{ fontSize: size }}>
      {Icon && <Icon size={size * 0.9} strokeWidth={3.5} />}
      {text}
    </span>
  );
}

/** Yuvarlak dolum çubuğu. */
export function ProgressBar({ value, colors, height = 8, track }: { value: number; colors: [Rgb, Rgb]; height?: number; track?: string }) {
  const v = Math.min(1, Math.max(0, value));
  return (
    <span className="bar" style={{ height, background: track }}>
      <i style={{ width: v > 0 ? `max(${height}px, ${v * 100}%)` : 0, background: `linear-gradient(90deg, ${css(colors[0])}, ${css(colors[1])})` }} />
    </span>
  );
}

export function PillPicker<T extends string>({ value, options, label, onChange }: { value: T; options: readonly T[]; label: (option: T) => string; onChange: (option: T) => void }) {
  return (
    <div className="picker" role="radiogroup">
      {options.map((option) => (
        <button key={option} type="button" role="radio" aria-checked={option === value} className={option === value ? 'on' : ''} onClick={() => onChange(option)}>
          {label(option)}
        </button>
      ))}
    </div>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (on: boolean) => void; label: string }) {
  return (
    <label className="switch">
      <input type="checkbox" role="switch" checked={checked} aria-label={label} onChange={(event) => onChange(event.target.checked)} />
      <span />
    </label>
  );
}

/** Açık pencereler (en üstteki son): Android'in geri tuşu en üsttekini kapatıyor. */
const openSheets: Array<() => void> = [];

export function closeTopSheet(): boolean {
  const close = openSheets[openSheets.length - 1];
  if (!close) return false;
  close();
  return true;
}

/** Alt pencere: gökyüzü zeminli, başlık ve "Tamam"; Escape, geri tuşu ve arka plana dokunma kapatıyor. */
export function Sheet({ title, onClose, children, center, done, testId }: { title?: string; onClose: () => void; children: ReactNode; center?: boolean; done: string; testId?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    addEventListener('keydown', key);
    openSheets.push(onClose);
    ref.current?.focus();
    return () => {
      removeEventListener('keydown', key);
      openSheets.splice(openSheets.lastIndexOf(onClose), 1);
    };
  }, [onClose]);
  return (
    <div className="sheet-backdrop" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div ref={ref} className={`sheet ${center ? 'center' : ''}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} data-testid={testId}>
        {title !== undefined && (
          <div className="sheet-head">
            <span className="display grow" style={{ fontSize: 22 }}>
              {title}
            </span>
            <Gloss gloss="blue" radius={12} edge={3} onClick={onClose} style={{ fontSize: 14, padding: '0 14px', minHeight: 34 }}>
              {done}
            </Gloss>
          </div>
        )}
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}
