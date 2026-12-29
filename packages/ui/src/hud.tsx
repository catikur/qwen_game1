import { useLayoutEffect, useRef, useState } from 'react';
import type { ReactElement, RefObject } from 'react';
import { CEO_BY_ID, CRISIS_BY_ID, ERA_BY_ID, EVENT_BY_ID, formatPercent } from '@capital/content';
import {
  LENSES,
  OFFER_LIFETIME_DAYS,
  agenda,
  companyRanking,
  contractProgress,
  formatDate,
  formatMoney,
  getPlayer,
  rivalProfile,
  scenarioResultPending,
} from '@capital/core';
import type { GameSpeed, GameState } from '@capital/core';
import { CeoPortrait } from './CeoPortrait';
import { CityChip, CityTypeChip, aliveDormant } from './HoldingPanel';
import { AuctionChip } from './AuctionPanel';
import { ghostValueAt, useGhost } from './LeaguePanel';
import { useCollapsible } from './collapse';
import { reopenDecisionCard } from './DecisionCard';
import { askSiege } from './siegeDesk';
import { askTakeover } from './TakeoverCard';
import { askWorks } from './WorksCard';
import { useGame, useGameState } from './useGame';
import type { ViewState } from './useGame';
import { t } from './i18n';
import './i18n/tradeTr';
import './i18n/playTr';
import { useLocale } from './i18n/locale';
import { useSettings } from './settings';
import { useWhatsNewUnseen } from './whatsNew';
import { CareerRunLine } from './CareerPanel';
import { WeatherChip } from './WeatherChip';
import { CashDelta, TweenMoney } from './MomentLayers';
import { CityCardButton } from './CityCard';
import type { MessageKey } from './i18n';

/**
 * Telefonda rıhtımın sekiz sütunu 320–412 px'de 31–42 px (Tur 50). Etiketler
 * metin boyutuyla büyüyor; en uzunu sütununa sığmazsa hepsi aynı oranla
 * küçülüyor (`--dock-fit`, styles.css). Tek tek küçülselerdi yan yana
 * etiketlerin boyu karışırdı. Masaüstünde etiket kesilmiyor, oran 1.
 *
 * Lens düğmeleri de aynı yolla (`--lens-fit`, Tur 69): masaüstünde üç
 * sütunun her biri ~85 px; Almancanın "Wettbewerb"i, İngilizcenin
 * "Competition"ı, Türkçenin "Arsa Değeri" de birkaç piksel taşıyordu.
 */
function useLabelFit(ref: RefObject<HTMLElement | null>, selector: string, property: string): void {
  const { textSize } = useSettings();
  const locale = useLocale();
  useLayoutEffect(() => {
    const nav = ref.current;
    if (!nav) return;
    const range = document.createRange();
    /** En uzun etiketin sığması için gereken oran; 1 = hepsi sığıyor. */
    const shortfall = () => {
      let ratio = 1;
      for (const label of nav.querySelectorAll<HTMLElement>(selector)) {
        // Kesirli genişlik: `scrollWidth` yuvarlıyor, 40,3 px'lik yazı 40 px'e
        // "sığıyor" görünürken tarayıcı üç nokta koyuyordu.
        range.selectNodeContents(label);
        const need = range.getBoundingClientRect().width;
        const room = label.getBoundingClientRect().width;
        // Gizli etiket (katlanmış lens çubuğu) ölçülmüyor.
        if (room > 0 && need > room) ratio = Math.min(ratio, room / need);
      }
      return ratio;
    };
    const fit = () => {
      nav.style.removeProperty(property);
      // Yazı küçülünce genişliği tam orantılı küçülmüyor; bazı tarayıcılarda
      // (CI'nin başsız Chromium'u) harf genişlikleri piksele yuvarlanıyor ve
      // genişlik basamak basamak iniyor. Sığana kadar, her geçişte en az %1.
      let scale = 1;
      for (let pass = 0; pass < 12; pass++) {
        const ratio = shortfall();
        if (ratio >= 1) break;
        scale = Math.min(scale - 0.01, Math.floor(scale * ratio * 100) / 100);
        nav.style.setProperty(property, String(scale));
      }
    };
    fit();
    // Yeniden ölç: ekran dönünce ya da rıhtımın genişliği değişince, her yazı
    // tipi inince (`ready` o an inen yoksa hemen çözülüyor; sonra inen yazı tipi
    // etiketi genişletiyordu) ve bir sonraki karede.
    let width = nav.getBoundingClientRect().width;
    const observer =
      typeof ResizeObserver === 'function'
        ? new ResizeObserver(() => {
            const next = nav.getBoundingClientRect().width;
            if (next === width) return;
            width = next;
            fit();
          })
        : null;
    observer?.observe(nav);
    window.addEventListener('resize', fit);
    document.fonts?.addEventListener?.('loadingdone', fit);
    void document.fonts?.ready.then(fit);
    const frame = requestAnimationFrame(fit);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', fit);
      document.fonts?.removeEventListener?.('loadingdone', fit);
      cancelAnimationFrame(frame);
    };
  }, [ref, selector, property, textSize, locale]);
}

/** Üst bar: oyuncunun her an görmesi gereken beş sayı ve zaman kontrolü. */
export function TopBar(): ReactElement {
  const { run, view, setView, audio } = useGame();
  const whatsNew = useWhatsNewUnseen();
  const dock = useRef<HTMLElement>(null);
  useLabelFit(dock, '.dock-label', '--dock-fit');
  const state = useGameState();
  const player = getPlayer(state);
  const ceo = player.ceoId ? CEO_BY_ID[player.ceoId] : undefined;
  const rank = companyRanking(state).find((row) => row.company.isPlayer)?.rank ?? 1;
  const profit = player.today.profit;

  const speeds: Array<{ value: GameSpeed; label: string }> = [
    { value: 0, label: '❚❚' },
    { value: 1, label: '▶' },
    { value: 2, label: '▶▶' },
    { value: 3, label: '▶▶▶' },
  ];

  return (
    <header className="topbar">
      <div className="brand">
        {ceo ? (
          <span className="brand-ceo" title={`${ceo.name} · ${ceo.title}`}>
            <CeoPortrait portrait={ceo.portrait} size={38} />
          </span>
        ) : (
          <span className="brand-mark" />
        )}
        {/*
         * CEO adı ve tarih AYRI kaplarda duruyor, tek bir metin değil.
         *
         * Dar ekranda ikisinin değeri aynı değil: tarihe her gün bakılır
         * (kredi vadesi, sözleşme günü), CEO'nun adı ise oyun başında bir
         * kez seçilip bir daha değişmez. Tek bir dizge olsalardı CSS
         * birini tutup diğerini atamaz, ya ikisi de kalır ya ikisi de
         * giderdi.
         */}
        <div className="brand-text">
          <div className="brand-name">{player.name}</div>
          <div className="brand-sub">
            <CityChip />
            <CityTypeChip />
            {ceo && <span className="brand-ceo-name">{ceo.name} · </span>}
            <span className="brand-date">{formatDate(state.time.day)}</span>
            <WeatherChip state={state} />
          </div>
        </div>
      </div>

      {/*
       * Metrikler dar ekranda İKON + DEĞER, geniş ekranda etiket + değer.
       *
       * Ölçüm: üst bar 177 px, yani 664 px'lik ekranın %27'si — kalan en
       * büyük sabit blok oydu. Yerin çoğunu değerler değil ETİKETLER
       * yiyordu: "ŞİRKET DEĞERİ" 13 karakter, gösterdiği sayı 8.
       *
       * Etiket silinmiyor, ikona dönüşüyor: `title` ve `aria-label` tam
       * adı taşımaya devam ediyor, yani ekran okuyucu ve uzun basma
       * ipucu bir şey kaybetmiyor.
       */}
      <div className="metrics">
        <Metric icon="cash" label={t('hud.topbar.cash')} value={formatMoney(player.cash)} tone="accent" live={{ value: player.cash, source: state }} />
        <Metric
          icon="profit"
          label={t('hud.topbar.dailyProfit')}
          value={formatMoney(profit)}
          tone={profit >= 0 ? 'good' : 'bad'}
        />
        <Metric icon="worth" label={t('hud.topbar.netWorth')} value={formatMoney(player.netWorth)} />
        {player.debt > 0 && (
          <Metric icon="debt" label={t('hud.topbar.debt')} value={formatMoney(player.debt)} tone="bad" />
        )}
        <Metric icon="rank" label={t('hud.topbar.rank')} value={t('hud.topbar.rankValue', { rank })} tone={rank === 1 ? 'good' : 'plain'} />
      </div>

      {/*
       * Hız kontrolü ve panel düğmeleri AYRI kaplar.
       *
       * Dar ekranda ikisi farklı yere gidiyor: hız üst barda kalıyor (zamanı
       * durdurmak her an gerekir), panel düğmeleri ise alt rıhtıma iniyor —
       * başparmağın ulaştığı yer orası. Tek kapta olsalardı ikisini ayıramaz,
       * ya da düğmeleri iki kez çizmek zorunda kalırdık; aynı düğmeyi iki
       * yerde çizmek hem erişilebilirlik hem test tarafında karışıklık olurdu.
       */}
      <div className="speeds" role="group" aria-label={t('hud.speed.group')}>
        {speeds.map((speed) => (
          <button
            key={speed.value}
            type="button"
            className={state.time.speed === speed.value ? 'speed active' : 'speed'}
            onClick={() => run({ type: 'SET_SPEED', speed: speed.value })}
            aria-pressed={state.time.speed === speed.value}
            title={speed.value === 0 ? t('hud.speed.pause') : t('hud.speed.rate', { speed: speed.value })}
          >
            {speed.label}
          </button>
        ))}
        {/*
          Ses düğmesi hız grubunda: ikisi de "oyunun akışını" yönetiyor ve
          dar ekranda üst barda kalan tek grup bu.
        */}
        <button
          type="button"
          className={audio.muted ? 'speed sound-toggle muted' : 'speed sound-toggle'}
          onClick={audio.toggle}
          aria-pressed={!audio.muted}
          aria-label={audio.muted ? t('hud.sound.unmute') : t('hud.sound.mute')}
          title={audio.muted ? t('hud.sound.unmute') : t('hud.sound.mute')}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
            <path d="M4 10v4h3l5 4V6L7 10z" />
            {audio.muted ? <path d="M16 9l5 6M21 9l-5 6" /> : <path d="M16 9.5a3.5 3.5 0 0 1 0 5M18.5 7a7 7 0 0 1 0 10" />}
          </svg>
        </button>
        {/*
          Ayarlar (Tur 47) sesin yanında: rıhtım sekiz sekmeyle dar ekrana
          ancak sığıyor, bu grup ise telefonda da üst barda kalıyor. Dar
          telefonda ses düğmesi gizleniyor, anahtarı Ayarlar'da (styles.css).
        */}
        <button
          type="button"
          className={view.openPanel === 'settings' ? 'speed settings-toggle active' : 'speed settings-toggle'}
          data-panel="settings"
          data-whats-new={whatsNew || undefined}
          aria-pressed={view.openPanel === 'settings'}
          aria-label={t(whatsNew ? 'hud.settings.openNew' : 'hud.settings.open')}
          title={t(whatsNew ? 'hud.settings.openNew' : 'hud.settings.open')}
          onClick={() => setView({ openPanel: view.openPanel === 'settings' ? 'none' : 'settings' })}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
            <circle cx="12" cy="12" r="3" />
            <path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" />
          </svg>
          {/* Yeni sürüm (Tur 74): "Yenilikler" açılana kadar nokta. */}
          {whatsNew && <span className="whats-new-dot" aria-hidden="true" />}
        </button>
      </div>

      <nav ref={dock} className="topbar-actions" aria-label={t('hud.dock.label')}>
        {PANEL_TABS.map((tab) => {
          const open = view.openPanel === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              className={open ? 'dock-tab active' : 'dock-tab'}
              /*
               * Kimlik etiketten ayrı duruyor. Testler eskiden görünen
               * yazıya göre seçiyordu ("Rakipler"); etiket dar ekrana
               * sığsın diye kısalınca sessizce başka bir düğmeyi tıklamaya
               * başlarlardı. Yazı bir sunum ayrıntısı, `data-panel` ise
               * sözleşme.
               */
              data-panel={tab.id}
              onClick={() => setView({ openPanel: open ? 'none' : tab.id })}
              aria-pressed={open}
              /*
               * `aria-label` BİLEREK yok. Koysaydık erişilebilir ad görünen
               * yazının yerine geçerdi: ekranda "Yardım" yazarken ad "Nasıl
               * oynanır" olurdu ve sesle kontrol eden biri gördüğü kelimeyi
               * söyleyince eşleşme olmazdı (WCAG 2.5.3). Ad görünen
               * etiketten geliyor; `title` yalnızca ek bağlam veriyor.
               */
              title={t(tab.title)}
            >
              <PanelIcon name={tab.id} />
              <span className="dock-label">{t(tab.label)}</span>
            </button>
          );
        })}
      </nav>
    </header>
  );
}

/**
 * Rıhtımın sekmeleri.
 *
 * Yazı yerine ikon + minik etiket taşıyorlar ve sebebi ölçüm: yalnızca
 * yazıyla yedi düğme 516 px yer istiyordu, dar ekran 390 px. Son iki
 * düğme ("Kayıt", "?") ekranın DIŞINDA kalıyordu ve rıhtımın yatay
 * kaydırılabildiğini gösteren hiçbir işaret yoktu — yani o iki panele
 * ulaşmanın görünür bir yolu yoktu.
 *
 * Etiket tamamen atılmadı: ikon tek başına ne olduğunu söylemiyor.
 * Rıhtım eşit sütunlu bir ızgara olduğu için 320 px'de bile taşmıyor.
 */
const PANEL_TABS: Array<{
  id: 'chain' | 'rivalry' | 'bourse' | 'council' | 'company' | 'rivals' | 'saves' | 'help';
  /** Sözlük anahtarları — metin çizim anında `t()` ile çözülür. */
  label: MessageKey;
  title: MessageKey;
}> = [
  { id: 'chain', label: 'hud.dock.chain.label', title: 'hud.dock.chain.title' },
  { id: 'rivalry', label: 'hud.dock.rivalry.label', title: 'hud.dock.rivalry.title' },
  { id: 'bourse', label: 'hud.dock.bourse.label', title: 'hud.dock.bourse.title' },
  { id: 'council', label: 'hud.dock.council.label', title: 'hud.dock.council.title' },
  { id: 'company', label: 'hud.dock.company.label', title: 'hud.dock.company.title' },
  { id: 'rivals', label: 'hud.dock.rivals.label', title: 'hud.dock.rivals.title' },
  { id: 'saves', label: 'hud.dock.saves.label', title: 'hud.dock.saves.title' },
  { id: 'help', label: 'hud.dock.help.label', title: 'hud.dock.help.title' },
];

/** Rıhtımın panelleri sırayla (Tur 72): kumandanın LB/RB'si bu sırada geziyor. */
export const DOCK_PANELS: ReadonlyArray<(typeof PANEL_TABS)[number]['id']> = PANEL_TABS.map((tab) => tab.id);

/** Rıhtım ikonları — `currentColor` ile çizilir, iki temada da çalışır. */
function PanelIcon({ name }: { name: string }): ReactElement {
  const paths: Record<string, ReactElement> = {
    chain: (
      <>
        <path d="M10.6 13.4a3.8 3.8 0 0 0 5.4 0l2.2-2.2a3.8 3.8 0 0 0-5.4-5.4l-1.1 1.1" />
        <path d="M13.4 10.6a3.8 3.8 0 0 0-5.4 0l-2.2 2.2a3.8 3.8 0 0 0 5.4 5.4l1.1-1.1" />
      </>
    ),
    rivalry: (
      <>
        <path d="M4 20V10" />
        <path d="M10 20V5" />
        <path d="M16 20v-7" />
        <path d="M3 20h18" />
      </>
    ),
    bourse: (
      <>
        <path d="M3 16l5-5 4 3 8-8" />
        <path d="M15 6h5v5" />
      </>
    ),
    council: (
      <>
        <path d="M3 9.5L12 4l9 5.5" />
        <path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8" />
        <path d="M3 20h18" />
      </>
    ),
    company: (
      <>
        <path d="M4 20V6l7-3v17" />
        <path d="M11 10h8v10" />
        <path d="M3 20h18" />
        <path d="M7 9v0M7 13v0M15 14v0" />
      </>
    ),
    rivals: (
      <>
        <circle cx="8.5" cy="8" r="2.8" />
        <path d="M3.5 19a5 5 0 0 1 10 0" />
        <path d="M16 6.2a2.8 2.8 0 0 1 0 5.6" />
        <path d="M16.5 14.4A5 5 0 0 1 20.5 19" />
      </>
    ),
    saves: (
      <>
        <path d="M5 4h11l3 3v13H5z" />
        <path d="M8 4v5h7V4" />
        <path d="M8 20v-6h8v6" />
      </>
    ),
    help: (
      <>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M9.6 9.4a2.5 2.5 0 1 1 3.3 2.4c-.6.2-.9.7-.9 1.3v.6" />
        <path d="M12 17v0" />
      </>
    ),
  };
  return (
    <svg
      className="dock-icon"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {paths[name]}
    </svg>
  );
}

function Metric({
  icon,
  label,
  value,
  tone = 'plain',
  live,
}: {
  icon: string;
  label: string;
  value: string;
  tone?: 'plain' | 'accent' | 'good' | 'bad';
  /** Kasa (Tur 63): değer sayarak değişiyor, altında son değişim. */
  live?: { value: number; source: GameState };
}): ReactElement {
  return (
    <div className={`metric metric-${tone}`} title={label}>
      <MetricIcon name={icon} />
      <span className="metric-label">{label}</span>
      <span className="metric-value" aria-label={`${label}: ${value}`}>
        {live ? <TweenMoney value={live.value} source={live.source} /> : value}
      </span>
      {live && <CashDelta value={live.value} source={live.source} />}
    </div>
  );
}

/** Metrik ikonları — dar ekranda etiketin yerini alırlar. */
function MetricIcon({ name }: { name: string }): ReactElement {
  const paths: Record<string, ReactElement> = {
    cash: (
      <>
        <rect x="2.5" y="6" width="19" height="12" rx="2" />
        <circle cx="12" cy="12" r="2.6" />
        <path d="M6 12v0M18 12v0" />
      </>
    ),
    profit: (
      <>
        <path d="M3 17l6-6 4 3 8-8" />
        <path d="M16 6h5v5" />
      </>
    ),
    worth: (
      <>
        <path d="M4 20V7l8-3v16" />
        <path d="M12 11h8v9" />
        <path d="M3 20h18" />
      </>
    ),
    debt: (
      <>
        <path d="M12 3.8 21 19.5H3L12 3.8Z" />
        <path d="M12 10v4" />
        <path d="M12 17v0" />
      </>
    ),
    rank: (
      <>
        <path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" />
        <path d="M7 6H4.5V8a3 3 0 0 0 3 3M17 6h2.5V8a3 3 0 0 1-3 3" />
        <path d="M9.5 20h5M12 14v6" />
      </>
    ),
  };
  return (
    <svg
      className="metric-icon"
      viewBox="0 0 24 24"
      width="15"
      height="15"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {paths[name]}
    </svg>
  );
}

/**
 * Veri lensleri.
 *
 * Oyunun "sofistike simülasyon, basit oynanış" sözünü tutan yer burası:
 * oyuncu tablo okumak yerine haritayı renklendirip nereye yatırım yapacağını
 * görüyor.
 */
export function LensBar(): ReactElement {
  const { view, setView } = useGame();
  const active = LENSES.find((lens) => lens.id === view.lens);
  const { open, toggle, setOpen } = useCollapsible();
  const buttons = useRef<HTMLDivElement>(null);
  useLabelFit(buttons, '.lens-name', '--lens-fit');

  return (
    <div className={open ? 'lensbar' : 'lensbar closed'}>
      {/*
       * Katlama başlığı yalnızca dar ekranda görünüyor (CSS).
       *
       * Kapalıyken bile AKTİF LENSİ yazıyor: bir kontrolü katlamak onun
       * ne durumda olduğunu gizlemeyi gerektirmiyor. Harita renkleri
       * lense göre değiştiği için "hangi lens açık" sorusunun cevabı her
       * an görünür kalmalı — yoksa oyuncu renkleri yanlış okur.
       */}
      <button
        type="button"
        className="collapse-head"
        onClick={toggle}
        aria-expanded={open}
        data-collapse="lens"
      >
        <LensIcon name={active?.id ?? 'none'} />
        <span className="collapse-title">{t('hud.lens.title', { name: active?.name ?? t('hud.lens.none') })}</span>
        <span className="collapse-chevron" aria-hidden="true" />
      </button>

      <div className="lens-body">
        <div className="lens-buttons" ref={buttons}>
          {LENSES.map((lens) => (
            <button
              key={lens.id}
              type="button"
              className={view.lens === lens.id ? 'lens active' : 'lens'}
              data-lens={lens.id}
              onClick={() => {
                setView({ lens: lens.id });
                // Seçim yapıldı — katman kendini kapatsın ki harita
                // hemen görünsün. Dar ekranda seçtikten sonra elle
                // kapatmak zorunda bırakmak fazladan bir dokunuş.
                if (window.matchMedia?.('(max-width: 860px)').matches) setOpen(false);
              }}
              aria-pressed={view.lens === lens.id}
              title={lens.hint}
            >
              <LensIcon name={lens.id} />
              <span className="lens-name">{lens.name}</span>
            </button>
          ))}
        </div>
        {active && <p className="lens-hint">{active.hint}</p>}
      </div>
    </div>
  );
}

/** Lens ikonları — `currentColor` ile çizilir, iki temada da çalışır. */
function LensIcon({ name }: { name: string }): ReactElement {
  const paths: Record<string, ReactElement> = {
    none: (
      <>
        <path d="M4 20V9l6-4v15" />
        <path d="M10 12h9v8" />
        <path d="M3 20h18" />
      </>
    ),
    opportunity: (
      <>
        <path d="M12 3.5c2.6 3 4 5.2 4 7.3a4 4 0 0 1-8 0c0-2.1 1.4-4.3 4-7.3Z" />
        <path d="M9.5 20.5h5" />
      </>
    ),
    landValue: (
      <>
        <path d="M20 12.5 12.5 20a1.6 1.6 0 0 1-2.3 0l-6.2-6.2a1.6 1.6 0 0 1 0-2.3L11.5 4H19a1 1 0 0 1 1 1v7.5Z" />
        <path d="M16 8v0" />
      </>
    ),
    competition: (
      <>
        <path d="M8 21V10" />
        <path d="M16 21V4" />
        <path d="M4 21h16" />
        <path d="M8 10 4.5 6.5M16 4l3.5 3.5" />
      </>
    ),
    income: (
      <>
        <ellipse cx="12" cy="7" rx="7" ry="3" />
        <path d="M5 7v10c0 1.7 3.1 3 7 3s7-1.3 7-3V7" />
        <path d="M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3" />
      </>
    ),
    ownership: (
      <>
        <circle cx="8.5" cy="9.5" r="3.5" />
        <path d="M11 12l7 7" />
        <path d="M16 17l2-2" />
      </>
    ),
  };
  return (
    <svg
      className="lens-icon"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {paths[name] ?? paths.none}
    </svg>
  );
}

/** Haber akışının katlama ikonu — megafon. */
function NewsIcon(): ReactElement {
  return (
    <svg
      className="collapse-icon"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M4 10v4a1 1 0 0 0 1 1h3l6 4V5L8 9H5a1 1 0 0 0-1 1Z" />
      <path d="M18 9.5a3.5 3.5 0 0 1 0 5" />
    </svg>
  );
}

const TONE_LABEL: Record<string, MessageKey> = {
  good: 'hud.news.tone.good',
  bad: 'hud.news.tone.bad',
  rival: 'hud.news.tone.rival',
  neutral: 'hud.news.tone.neutral',
};

/**
 * Bir haberin taşıdığı yüz.
 *
 * Portre rakibin kendi profilinden geliyor (`rivalProfile`: katalog ya da
 * katalog bitince üretilen profil, Tur 22), oyuncunun
 * CEO kataloğundan değil: rakiplere `ceoId` vermek onlara CEO
 * perk'lerini de vermek olurdu. Yüz var, görünmez avantaj yok.
 */
function RivalFace({ companyId }: { companyId: string }): ReactElement | null {
  const state = useGameState();
  const company = state.companies[companyId];
  const profile = rivalProfile(state, company?.profileId);
  if (!profile) return null;
  return (
    <span className="news-portrait" title={`${profile.ceoName} · ${profile.name}`}>
      <CeoPortrait portrait={profile.portrait} size={34} />
    </span>
  );
}


/**
 * Oyun sonu ekranı — düşmanca devralma imparatorluğu aldığında.
 *
 * Motor `gameOver` doluyken günü ilerletmeyi bırakıyor; bu ekran da
 * sahnenin üstüne iniyor. Kapatılamaz ve bu bilinçli: kaybetmek bir
 * bildirim değil bir SON. Oyuncunun iki çıkışı var — son duruma bakmak
 * (arka plandaki şehir ve paneller hâlâ okunuyor, ekran haritayı
 * örtmüyor) ya da yeni imparatorluk kurmak.
 *
 * Devralanın yüzü burada büyük: kaybettiğin kişinin kim olduğunu görmek,
 * "tekrar dene" düğmesine basmanın sebebi.
 */
export function GameOverScreen({ onNewGame }: { onNewGame: () => void }): ReactElement | null {
  const state = useGameState();
  const { run } = useGame();
  const over = state.gameOver;
  // Senaryoda önce senaryonun sonuç ekranı (Tur 39).
  if (!over || scenarioResultPending(state)) return null;
  // Holding'de bir şehri kaybetmek oyunun sonu değil (Tur 22).
  const alive = aliveDormant(state);

  const raider = state.companies[over.byCompanyId];
  const profile = rivalProfile(state, raider?.profileId);
  const player = getPlayer(state);

  return (
    <div className="gameover" role="alertdialog" aria-label={t('hud.gameOver.label')}>
      <div className="gameover-card">
        {profile && (
          <span className="gameover-face">
            <CeoPortrait portrait={profile.portrait} size={72} />
          </span>
        )}
        <h2>{t('hud.gameOver.title')}</h2>
        <p>
          {t('hud.gameOver.body', {
            day: over.day,
            raider: raider?.name ?? t('hud.gameOver.someRival'),
            raiderCeo: profile ? t('hud.gameOver.raiderCeo', { ceo: profile.ceoName }) : '',
            player: player.name,
          })}
        </p>
        <p className="muted">{alive.length > 0 ? t('hud.gameOver.holdingNote') : t('hud.gameOver.note')}</p>
        <CareerRunLine state={state} />
        <div className="gameover-actions">
          {alive.map((city) => (
            <button
              key={city.index}
              type="button"
              className="primary"
              data-switch-city={city.name}
              onClick={() => run({ type: 'SWITCH_CITY', index: city.index })}
            >
              {t('hud.gameOver.otherCity', { city: city.name })}
            </button>
          ))}
          <CityCardButton />
          <button type="button" className={alive.length > 0 ? 'ghost-invert' : 'primary'} onClick={onNewGame}>
            {t('hud.gameOver.newEmpire')}
          </button>
        </div>
      </div>
    </div>
  );
}

export function NewsFeed(): ReactElement {
  const state = useGameState();
  const { focusOn } = useGame();
  const { open, toggle } = useCollapsible();
  const latest = state.news[0];

  return (
    <section className={open ? 'news' : 'news closed'} aria-label={t('hud.news.label')}>
      {/*
       * Haber akışı da dar ekranda katlanıyor. Lens ve yapı menüsü
       * katlandıktan sonra boşalan yeri BU yutuyordu: 102 px'den 153 px'e
       * büyüyüp haritaya kalan payı %38'de bırakmıştı.
       *
       * Kapalıyken en son haberin başlığı görünüyor — akış bir bildirim
       * kanalı, tamamen susturmak yeni bir olayı kaçırmak demek olurdu.
       */}
      <button
        type="button"
        className="collapse-head"
        onClick={toggle}
        aria-expanded={open}
        data-collapse="news"
      >
        <NewsIcon />
        <span className="collapse-title">
          {latest ? latest.title : t('hud.news.title')}
          {latest && <span className="collapse-badge">{t('hud.news.day', { day: latest.day })}</span>}
        </span>
        <span className="collapse-chevron" aria-hidden="true" />
      </button>

      <h2>{t('hud.news.title')}</h2>
      <ul>
        {state.news.slice(0, 8).map((item) => (
          <li key={item.id} className={`news-item news-${item.tone}`}>
            <div className="news-head">
              <span className="news-tag">{t(TONE_LABEL[item.tone] ?? 'hud.news.tone.neutral')}</span>
              <span className="news-day">{t('hud.news.day', { day: item.day })}</span>
              {/*
                Yeri olan haber bir kapı: "Liman imara açıldı" okunup
                geçilmesin, bir dokunuşla oraya gidilsin. Yalnızca yeri
                bilinen haberlerde var — boş bir "Git" yalan söylerdi.
              */}
              {(item.tileId !== undefined || item.districtId !== undefined) && (
                <button
                  type="button"
                  className="news-goto"
                  onClick={() =>
                    focusOn(item.tileId !== undefined ? { tileId: item.tileId } : { districtId: item.districtId! })
                  }
                  title={t('hud.news.gotoTitle')}
                >
                  {t('hud.news.goto')}
                </button>
              )}
            </div>
            {/*
             * Yüzü olan haberler farklı dizilir: portre solda, metin
             * sağda. Bu ayrım süs değil — bir RAKİBİN hamlesiyle piyasa
             * olayı arasındaki farkı, okumadan önce görünür kılıyor.
             */}
            <div className={item.companyId ? 'news-face' : undefined}>
              {item.companyId && <RivalFace companyId={item.companyId} />}
              <div>
                <div className="news-title">{item.title}</div>
                <p className="news-body">{item.body}</p>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Toasts(): ReactElement {
  const { toasts } = useGame();
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast toast-${toast.tone}`}>
          {toast.text}
        </div>
      ))}
    </div>
  );
}

/** Aktif ekonomik olaylar — piyasanın neden değiştiğini gösterir. */

/**
 * Sözleşme çipi — teklif ve aktif hâl aynı yerde.
 *
 * Teklif MASADA görünür durur (yalnızca haberde kalsaydı akışta kaybolur,
 * "teklif geldi mi" sorusunun cevabı bir kaydırma olurdu) ve kabul/geç
 * düğmeleri çipin üstünde: karar iki dokunuş, panel açmak yok.
 *
 * Aktif sözleşme ilerlemeyi motorla AYNI seçiciden okur
 * (`contractProgress`) — çip %100 derken motorun "bitmedi" demesi diye
 * bir durum olamaz.
 */
function ContractChip(): ReactElement | null {
  const { run } = useGame();
  const state = useGameState();

  const offer = state.contractOffer;
  if (offer) {
    const left = Math.max(0, offer.offeredDay + OFFER_LIFETIME_DAYS - state.time.day);
    return (
      <span
        className="event-chip contract-chip"
        title={t('hud.contract.offerTitle', {
          reward: formatMoney(offer.reward),
          penalty: formatMoney(offer.penalty),
          days: offer.durationDays,
        })}
      >
        <span className="contract-label">{t('hud.contract.offer')}</span>
        {offer.title}
        <span className="contract-days">{t('hud.agenda.daysShort', { days: left })}</span>
        <button type="button" onClick={() => run({ type: 'ACCEPT_CONTRACT' })}>{t('hud.contract.accept')}</button>
        <button type="button" onClick={() => run({ type: 'DECLINE_CONTRACT' })}>{t('hud.contract.decline')}</button>
      </span>
    );
  }

  const contract = state.contract;
  if (!contract) return null;
  const progress = contractProgress(state, contract);
  const left = Math.max(0, contract.deadlineDay - state.time.day);
  return (
    <span
      className="event-chip contract-chip active"
      title={t('hud.contract.activeTitle', { reward: formatMoney(contract.reward), penalty: formatMoney(contract.penalty) })}
    >
      <span className="contract-label">{t('hud.contract.active')}</span>
      {contract.title}
      <span className="contract-days">{formatPercent(Math.round(progress * 100))} · {t('hud.agenda.daysShort', { days: left })}</span>
    </span>
  );
}

/**
 * Gündem şeridi.
 *
 * Çekirdeğin `agenda()` listesini aciliyet sırasıyla çiziyor. İhale ve
 * sözleşme kendi etkileşimli çiplerini taşıyor (teklif ver, kabul et);
 * diğerleri tıklanınca ilgili paneli açıyor ya da kamerayı olay yerine
 * götürüyor.
 *
 * Dar ekranda ilk üç kalem görünür, kalanı "+N" ile açılır. Şerit iki
 * satıra taşsaydı haritanın payını yiyordu; yatay kaydırma da yok —
 * gizli kaydırma keşfedilmeyen bir arayüz (rıhtımın dersi).
 */
const AGENDA_VISIBLE_NARROW = 3;

/**
 * Şeridin alt kenarı `--agenda-end`'de: karar kartları onun altında başlıyor
 * (styles.css, Tur 139). Yeri üst barın boyuna da bağlı. `offsetTop`, çünkü
 * telefonda HUD kaydırılınca şerit ekrandan çıkıyor ama kart yerinde.
 */
function trackAgendaEnd(strip: HTMLElement | null): (() => void) | undefined {
  if (!strip) return undefined;
  const root = document.documentElement;
  const measure = (): void => root.style.setProperty('--agenda-end', `${strip.offsetTop + strip.offsetHeight}px`);
  measure();
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
  observer?.observe(strip);
  const bar = strip.parentElement?.querySelector('.topbar');
  if (bar) observer?.observe(bar);
  return () => {
    observer?.disconnect();
    root.style.removeProperty('--agenda-end');
  };
}

export function ActiveEvents(): ReactElement | null {
  const state = useGameState();
  const { view, setView, focusOn } = useGame();
  const [expanded, setExpanded] = useState(false);
  const ghost = useGhost(state);
  const items = agenda(state);
  if (items.length === 0) return null;

  const extra = Math.max(0, items.length - AGENDA_VISIBLE_NARROW);
  const togglePanel = (panel: ViewState['openPanel']) =>
    setView({ openPanel: view.openPanel === panel ? 'none' : panel });

  let contractDrawn = false;
  const chips = items.map((item, index) => {
    const className = index >= AGENDA_VISIBLE_NARROW && !expanded ? 'agenda-extra' : undefined;
    const days =
      item.daysLeft !== null ? <span className="agenda-days">{t('hud.agenda.daysShort', { days: item.daysLeft })}</span> : null;
    let chip: ReactElement | null = null;

    switch (item.kind) {
      case 'auction':
        chip = <AuctionChip />;
        break;
      case 'contract':
      case 'contractOffer':
        if (contractDrawn) return null;
        contractDrawn = true;
        chip = <ContractChip />;
        break;
      case 'freightOffer':
        // Taşıma teklifi (Tur 56): karar terminalin panelinde; çip oraya götürüyor.
        chip = (
          <button
            type="button"
            className={`event-chip contract-chip urgency-${item.urgency}`}
            onClick={() => item.tileId !== undefined && focusOn({ tileId: item.tileId })}
            title={t('hud.freight.offerTitle')}
            data-agenda-freight={item.key}
          >
            <span className="contract-label">{t('hud.freight.offer')}</span>
            {item.label}
            {days}
          </button>
        );
        break;
      case 'tradeLoss':
        // Zarar eden hat (Tur 79): kamyon ve kapatma Şehirler panelinin Hatlar bölümünde.
        chip = (
          <button
            type="button"
            className={`event-chip contract-chip tone-bad urgency-${item.urgency}`}
            onClick={() => setView({ openPanel: 'cities' })}
            title={t('trade.agenda.lossTitle')}
            data-agenda-trade-loss={item.key}
          >
            <span className="contract-label">{t('trade.agenda.loss')}</span>
            {item.label}
          </button>
        );
        break;
      case 'fuelLock':
        // Enerji krizi geliyor (Tur 57): yakıtı sabitleme düğmesi santralin panelinde.
        chip = (
          <button
            type="button"
            className={`event-chip contract-chip urgency-${item.urgency}`}
            onClick={() => item.tileId !== undefined && focusOn({ tileId: item.tileId })}
            title={t('hud.fuel.lockTitle')}
            data-agenda-fuel
          >
            <span className="contract-label">{t('hud.fuel.lock')}</span>
            {item.label}
            {days}
          </button>
        );
        break;
      case 'renewal':
        // Kentsel dönüşüm (Tur 58): bekleyen başvuru ya da proje bekleyen dönüşüm parseli.
        chip = (
          <button
            type="button"
            className={`event-chip contract-chip urgency-${item.urgency}`}
            onClick={() => item.tileId !== undefined && focusOn({ tileId: item.tileId })}
            title={t('hud.renewal.title')}
            data-agenda-renewal={item.key}
          >
            <span className="contract-label">{t('hud.renewal.label')}</span>
            {item.label}
            {days}
          </button>
        );
        break;
      case 'crisis': {
        // Kriz (Tur 37a): uyarıda ne yapılacağını, krizde etkisini söylüyor.
        const def = CRISIS_BY_ID[state.crisis?.defId ?? ''];
        chip = (
          <span
            className={`event-chip crisis-chip tone-bad${state.crisis?.phase === 'warning' ? ' warning' : ''}`}
            data-crisis={state.crisis?.phase}
            title={state.crisis?.phase === 'warning' ? def?.warningBody : def?.body}
          >
            {item.label} · {t('hud.agenda.eventDays', { days: item.daysLeft ?? '' })}
          </span>
        );
        break;
      }
      case 'era':
        chip = (
          <span className={`event-chip era-chip tone-${item.tone}`} title={ERA_BY_ID[state.era?.defId ?? '']?.body}>
            {item.label}
          </span>
        );
        break;
      case 'event':
        chip = (
          <span
            className={`event-chip tone-${item.tone}`}
            title={EVENT_BY_ID[item.key.replace(/^event:/, '')]?.body}
          >
            {item.label} · {t('hud.agenda.eventDays', { days: item.daysLeft ?? '' })}
          </span>
        );
        break;
      case 'raid':
        chip = (
          <button
            type="button"
            className={`event-chip raid-chip urgency-${item.urgency}`}
            onClick={() => togglePanel('bourse')}
            title={t('hud.agenda.raidTitle')}
          >
            <span className="agenda-label">{t('hud.agenda.raid')}</span>
            {item.label}
          </button>
        );
        break;
      case 'consortium':
        // Rakip konsorsiyumu (Tur 37d-3): savunma araçları borsa panelinde.
        chip = (
          <button
            type="button"
            className={`event-chip raid-chip consortium-chip urgency-${item.urgency}`}
            onClick={() => togglePanel('bourse')}
            title={t('hud.agenda.consortiumTitle')}
          >
            <span className="agenda-label">{t('hud.agenda.consortium')}</span>
            {item.label}
            {days}
          </button>
        );
        break;
      case 'siege':
        // Kuşatma (Tur 136): küçültülmüş kartı yeniden açıyor; çubuk rakibin payı, dolunca şirket onun.
        chip = (
          <button
            type="button"
            className={`event-chip raid-chip${item.tone === 'good' ? ' siege-open-chip' : ''} urgency-${item.urgency}`}
            onClick={() => {
              setView({ selectedTileId: null, ghostDefId: null, openPanel: 'none' });
              askSiege(state);
            }}
            title={t('hud.agenda.siegeTitle')}
            data-agenda-siege
          >
            <span className="agenda-label">{t('hud.agenda.siege')}</span>
            {item.label}
            {days}
            {item.progress !== undefined && (
              <span className="goal-chip-bar" aria-hidden="true">
                <span style={{ width: `${Math.round(item.progress * 100)}%` }} />
              </span>
            )}
          </button>
        );
        break;
      case 'claim':
        // Zaferi ilan etme hakkı (Tur 137): düğmesi Hedefler panelinin başında.
        chip = (
          <button
            type="button"
            className={`event-chip card-chip work-chip urgency-${item.urgency}`}
            onClick={() => setView({ selectedTileId: null, ghostDefId: null, openPanel: 'goals' })}
            title={t('hud.agenda.claimTitle')}
            data-agenda-claim
          >
            <span className="agenda-label">{t('hud.agenda.claim')}</span>
            {item.label}
          </button>
        );
        break;
      case 'chase':
        // Zaferin tek eksiği birincilik (Tur 118): Borsa önündeki rakibin satırında açılıyor.
        chip = (
          <button
            type="button"
            className={`event-chip chase-chip urgency-${item.urgency}`}
            onClick={() => setView({ openPanel: 'bourse', focusCompanyId: item.companyId ?? null })}
            title={t('hud.agenda.chaseTitle')}
          >
            <span className="agenda-label">{t('hud.agenda.chase')}</span>
            {item.label}
            <span className="goal-chip-bar" aria-hidden="true">
              <span style={{ width: `${Math.round((item.progress ?? 0) * 100)}%` }} />
            </span>
          </button>
        );
        break;
      case 'target':
        // Parasının yettiği rakip (Tur 132): Borsa o şirketin satırında açılıyor.
        chip = (
          <button
            type="button"
            className={`event-chip target-chip urgency-${item.urgency}`}
            onClick={() => setView({ openPanel: 'bourse', focusCompanyId: item.companyId ?? null })}
            title={t('hud.agenda.targetTitle')}
          >
            <span className="agenda-label">{t('hud.agenda.target')}</span>
            {item.label}
          </button>
        );
        break;
      case 'unit':
        // Devralınan şirketin sorusu (Tur 132): küçültülmüş kartı yeniden açıyor.
        chip = (
          <button
            type="button"
            className={`event-chip card-chip unit-chip urgency-${item.urgency}`}
            onClick={() => {
              setView({ selectedTileId: null, ghostDefId: null, openPanel: 'none' });
              askTakeover(state, item.companyId!);
            }}
            title={t('hud.agenda.unitTitle')}
            data-agenda-unit={item.companyId}
          >
            <span className="agenda-label">{t('hud.agenda.unit')}</span>
            {item.label}
          </button>
        );
        break;
      case 'manager':
        // İnşaat müdürü teklifi (Tur 134): şirket panelinin bölümünü açıyor.
        chip = (
          <button
            type="button"
            className={`event-chip card-chip work-chip urgency-${item.urgency}`}
            onClick={() => setView({ selectedTileId: null, ghostDefId: null, openPanel: 'company', focusManager: true })}
            title={t('hud.agenda.managerTitle')}
            data-agenda-manager
          >
            <span className="agenda-label">{t('hud.agenda.manager')}</span>
            {item.label}
          </button>
        );
        break;
      case 'work':
        // Büyük yatırımın hakkı (Tur 133): kartı açıyor; para yetmiyorsa ne kadarı hazır.
        chip = (
          <button
            type="button"
            className={`event-chip card-chip work-chip urgency-${item.urgency}`}
            onClick={() => {
              setView({ selectedTileId: null, ghostDefId: null, openPanel: 'none' });
              askWorks(state);
            }}
            title={t('hud.agenda.workTitle')}
            data-agenda-work
          >
            <span className="agenda-label">{t('hud.agenda.work')}</span>
            {item.label}
            {item.progress !== undefined && (
              <span className="goal-chip-bar" aria-hidden="true">
                <span style={{ width: `${Math.round(item.progress * 100)}%` }} />
              </span>
            )}
          </button>
        );
        break;
      case 'order':
        chip = (
          <button
            type="button"
            className={`event-chip order-chip urgency-${item.urgency} tone-${item.tone}`}
            onClick={() => togglePanel('bourse')}
            title={t('hud.agenda.orderTitle')}
          >
            <span className="agenda-label">{t('hud.agenda.order')}</span>
            {item.label}
            {item.progress !== undefined && (
              <span className="goal-chip-bar" aria-hidden="true">
                <span style={{ width: `${Math.round(item.progress * 100)}%` }} />
              </span>
            )}
            {days}
          </button>
        );
        break;
      case 'card':
        // Karar kartı (Tur 37b): küçültülmüş kartı yeniden açıyor.
        chip = (
          <button
            type="button"
            className={`event-chip card-chip urgency-${item.urgency}`}
            onClick={() => {
              // Kartı gizleyen işi bırak (seçili arsa, yerleştirme, açık panel), sonra aç.
              setView({ selectedTileId: null, ghostDefId: null, openPanel: 'none' });
              reopenDecisionCard(state);
            }}
            title={t('hud.agenda.cardTitle')}
          >
            <span className="agenda-label">{t('hud.agenda.card')}</span>
            {item.label}
            {days}
          </button>
        );
        break;
      case 'rival':
        // Husumet (Tur 59): rakibin dosyası rakipler panelinde; geri sayım rövanşa.
        chip = (
          <button
            type="button"
            className={`event-chip campaign-chip tone-bad urgency-${item.urgency}`}
            onClick={() => togglePanel('rivals')}
            title={t('hud.agenda.hostileTitle')}
            data-agenda-rival={item.key}
          >
            <span className="agenda-label">{t('hud.agenda.hostile')}</span>
            {item.label}
            {days}
          </button>
        );
        break;
      case 'campaign':
        // Rakip kampanyası (Tur 37b): cevap rekabet kollarında (pazarlama, Ar-Ge).
        chip = (
          <button
            type="button"
            className="event-chip campaign-chip tone-bad"
            onClick={() => togglePanel('rivalry')}
            title={t('hud.agenda.campaignTitle')}
          >
            <span className="agenda-label">{t('hud.agenda.campaign')}</span>
            {item.label}
            {days}
          </button>
        );
        break;
      case 'union':
      case 'bank':
        chip = (
          <button
            type="button"
            className={`event-chip ${item.kind}-chip urgency-${item.urgency} tone-${item.tone}`}
            onClick={() => togglePanel('company')}
            title={item.kind === 'union' ? t('hud.agenda.unionTitle') : t('hud.agenda.bankTitle')}
          >
            <span className="agenda-label">{item.kind === 'union' ? t('hud.agenda.union') : t('hud.agenda.bank')}</span>
            {item.label}
            {item.progress !== undefined && (
              <span className="goal-chip-bar" aria-hidden="true">
                <span style={{ width: `${Math.round(item.progress * 100)}%` }} />
              </span>
            )}
            {days}
          </button>
        );
        break;
      case 'unlock':
        chip = (
          <button
            type="button"
            className="event-chip unlock-chip"
            onClick={() => item.districtId !== undefined && focusOn({ districtId: item.districtId })}
            title={t('hud.agenda.unlockTitle')}
          >
            {item.label}
            {days}
          </button>
        );
        break;
      case 'council':
        chip = (
          <button
            type="button"
            className="event-chip council-chip"
            onClick={() => togglePanel('council')}
            title={t('hud.agenda.councilTitle')}
          >
            {item.label}
            {days}
          </button>
        );
        break;
      case 'league': {
        // Hayalet: tablodaki en iyi koşu bu gün neredeydi? Fark yeşil/kırmızı.
        const ghostNow = ghost ? ghostValueAt(ghost, state.time.day) : null;
        const gap = ghostNow !== null ? getPlayer(state).netWorth - ghostNow : null;
        chip = (
          <button
            type="button"
            className="event-chip league-chip"
            onClick={() => togglePanel('league')}
            title={t('hud.agenda.leagueTitle')}
          >
            <span className="agenda-label">{t('hud.agenda.league')}</span>
            {days}
            {gap !== null && (
              <span className={gap >= 0 ? 'pos' : 'neg'}>
                {gap >= 0 ? '+' : '−'}
                {t('hud.agenda.ghostGap', { amount: formatMoney(Math.abs(gap)) })}
              </span>
            )}
          </button>
        );
        break;
      }
      case 'quests':
        // Ayın görev panosu (Tur 37c): hedef merdiveniyle aynı pencerede.
        chip = (
          <button
            type="button"
            className={`event-chip quests-chip tone-${item.tone}`}
            onClick={() => togglePanel('goals')}
            title={t('hud.agenda.questsTitle')}
          >
            <span className="agenda-label">{t('hud.agenda.quests')}</span>
            {item.label}
            <span className="goal-chip-bar" aria-hidden="true">
              <span style={{ width: `${Math.round((item.progress ?? 0) * 100)}%` }} />
            </span>
            {days}
          </button>
        );
        break;
      case 'project':
        // Şehir projesi (Tur 37d): katkı tablosu ve düğmeler panelde.
        chip = (
          <button
            type="button"
            className={`event-chip project-chip urgency-${item.urgency} tone-${item.tone}`}
            onClick={() => togglePanel('project')}
            title={t('hud.agenda.projectTitle')}
          >
            <span className="agenda-label">{t('hud.agenda.project')}</span>
            {item.label}
            {days}
          </button>
        );
        break;
      case 'fad':
        // Ürün modası (Tur 37d): rekabet panelindeki pazar nabzı ayrıntıyı veriyor.
        chip = (
          <button
            type="button"
            className="event-chip fad-chip tone-good"
            onClick={() => togglePanel('rivalry')}
            title={t('hud.agenda.fadTitle')}
          >
            <span className="agenda-label">{t('hud.agenda.fad')}</span>
            {item.label}
            {days}
          </button>
        );
        break;
      case 'scenario':
        // Senaryo (Tur 39): hedef, ilerleme ve geri sayım; tıklayınca hedef paneli.
        chip = (
          <button
            type="button"
            className={`event-chip scenario-chip urgency-${item.urgency} tone-${item.tone}`}
            onClick={() => togglePanel('goals')}
            title={t('hud.agenda.scenarioTitle')}
          >
            <span className="agenda-label">{t('hud.agenda.scenario')}</span>
            {item.label}
            <span className="goal-chip-bar" aria-hidden="true">
              <span style={{ width: `${Math.round((item.progress ?? 0) * 100)}%` }} />
            </span>
            {days}
          </button>
        );
        break;
      case 'goal':
        chip = (
          <button
            type="button"
            className="event-chip goal-chip"
            onClick={() => togglePanel('goals')}
            title={t('hud.agenda.goalTitle')}
          >
            <span className="agenda-label">{t('hud.agenda.goal')}</span>
            {item.label}
            <span className="goal-chip-bar" aria-hidden="true">
              <span style={{ width: `${Math.round((item.progress ?? 0) * 100)}%` }} />
            </span>
            <span className="agenda-days">{formatPercent(Math.round((item.progress ?? 0) * 100))}</span>
          </button>
        );
        break;
    }
    if (!chip) return null;
    return (
      <span key={item.key} className={className} data-agenda={item.kind}>
        {chip}
      </span>
    );
  });

  return (
    <div ref={trackAgendaEnd} className="active-events agenda" aria-label={t('hud.agenda.label')}>
      {chips}
      {extra > 0 && (
        <button
          type="button"
          className="event-chip agenda-more"
          onClick={() => setExpanded((open) => !open)}
          aria-expanded={expanded}
        >
          {expanded ? t('hud.agenda.collapse') : `+${extra}`}
        </button>
      )}
    </div>
  );
}
