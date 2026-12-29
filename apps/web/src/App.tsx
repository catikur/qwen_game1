import { useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import type { GameEngine, GameState, LeagueBoardKind } from '@capital/core';
import type { CitySizeId, CityTypeId, DifficultyId, ModifierId, ScenarioDef } from '@capital/content';
import { AUTOSAVE_SLOT, loadGame } from '@capital/persistence';
import type { LoadOutcome, LoadProblem } from '@capital/persistence';
import { NewGameScreen, bootLoadNotice, isCampaignRun, markCampaignRun, t, useLocale } from '@capital/ui';

type GameModule = typeof import('./GameRoot');

/*
 * Oyun ekranı ayrı parça (Tur 46): three, şehir çizimi, HUD ve paneller
 * kurulum ekranının yolunda değil. İndirme açılışın ilk anında başlıyor;
 * kayıtla dönen oyuncu da, kurulumu dolduran yeni oyuncu da beklemiyor.
 * Bir kez istenir, sonra aynı söz döner.
 */
let gameModule: Promise<GameModule> | null = null;
function requestGame(): Promise<GameModule> {
  gameModule ??= import('./GameRoot').catch((error: unknown) => {
    // Yayından sonra eski sayfa eski parçayı bulamayabilir; yeniden denenebilsin.
    gameModule = null;
    throw error;
  });
  return gameModule;
}

/**
 * Açılış akışı.
 *
 * Devam eden bir oyun varsa doğrudan oraya döneriz; yoksa oyuncuyu boş bir
 * haritanın ortasına bırakmak yerine önce şirketini kurdururuz.
 */
export function App(): ReactElement {
  // Dil değişince bütün ağaç yeniden çiziliyor (bileşenler memo'lu değil);
  // oyun durumu ve sahne olduğu gibi kalıyor.
  useLocale();
  const [phase, setPhase] = useState<'loading' | 'menu' | 'preparing' | 'playing'>('loading');
  // Senaryonun ön tarihi parça parça koşuyor (Tur 39): ekran donmasın, ilerleme görünsün.
  const [preparing, setPreparing] = useState<{ title: string; done: number; total: number } | null>(null);
  const [engine, setEngine] = useState<GameEngine | null>(null);
  const [game, setGame] = useState<GameModule | null>(null);
  const [bootMessage, setBootMessage] = useState<string | null>(null);
  // Otomatik kayıt açılmadıysa neden (Tur 75): metin çizimde, oyuncu dili değiştirirse o dilde.
  const [bootProblem, setBootProblem] = useState<{ problem: LoadProblem; version?: number } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const module = requestGame();
    void module.then((loaded) => {
      if (!cancelled) setGame(loaded);
    }, () => undefined);
    void (async () => {
      /*
       * Kayıt var ama oyunun dosyaları inmedi (kopan bağlantı, yayından sonra
       * eski sayfa): kurulum değil, yenile düğmesi. Kurulum açılıyordu; orada
       * kurulan yeni şirket duran kaydın üstüne yazıyordu (Tur 138). Kayıt
       * yoksa kurulum açılıyor, dosyalar başlatırken yeniden isteniyor.
       */
      let outcome: LoadOutcome;
      let loaded: GameModule | null = null;
      try {
        outcome = await loadGame(AUTOSAVE_SLOT);
        if (outcome.ok) loaded = await module;
      } catch {
        if (!cancelled) setFailed(true);
        return;
      }
      if (cancelled) return;
      if (!outcome.ok || !loaded) {
        if (!outcome.ok) setBootProblem({ problem: outcome.problem, ...(outcome.version !== undefined ? { version: outcome.version } : {}) });
        setPhase('menu');
        return;
      }
      try {
        setEngine(new loaded.GameEngine(outcome.state));
      } catch {
        // Motorun kaldıramadığı kayıt açılışı durdurmuyor: kurulum açılıyor.
        setPhase('menu');
        return;
      }
      setBootMessage(
        outcome.migratedFrom
          ? t('app.boot.migrated', { version: outcome.migratedFrom })
          : t('app.boot.resumed'),
      );
      setPhase('playing');
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  /** Oyun parçası gerekince: inmişse hemen, değilse inince; inmezse açıkça söyle. */
  const withGame = (use: (loaded: GameModule) => void) => {
    if (game) {
      use(game);
      return;
    }
    setPhase('loading');
    void requestGame().then(
      (loaded) => {
        setGame(loaded);
        use(loaded);
      },
      () => setFailed(true),
    );
  };

  const begin = (loaded: GameModule, next: GameState) => {
    if (engine) engine.replaceState(next);
    else setEngine(new loaded.GameEngine(next));
    setBootMessage(null);
    setBootProblem(null);
    setPreparing(null);
    setPhase('playing');
  };

  // Kampanyadan kurulan koşu işaretleniyor (Tur 105): menüye dönen oyuncu kampanyaya düşsün.
  // Taşınan miras (Tur 107): kampanyanın önceki senaryosunun en iyi yıldızı; açılış ekranı sunuyor.
  const launchScenario = (scenario: string | ScenarioDef, companyName: string, ceoId: string | null, campaign = false) => withGame((loaded) => {
    const legacy = campaign ? loaded.campaignLegacyFor(loaded.bestStars(), typeof scenario === 'string' ? scenario : scenario.id) : null;
    const builder = loaded.startScenario(scenario, { companyName, ceoId, legacy });
    setPreparing({ title: builder.def.title, done: 0, total: builder.totalDays });
    setPhase('preparing');
    const tick = () => {
      const finished = builder.step(10);
      setPreparing({ title: builder.def.title, done: builder.daysDone(), total: builder.totalDays });
      if (finished) {
        const next = builder.finish();
        if (campaign) markCampaignRun(next);
        begin(loaded, next);
      }
      else setTimeout(tick, 0);
    };
    setTimeout(tick, 0);
  });

  const start = (
    companyName: string,
    ceoId: string,
    difficulty: DifficultyId,
    league: LeagueBoardKind | null,
    citySize: CitySizeId,
    tutorial: boolean,
    scenario: string | ScenarioDef | null,
    modifiers: ModifierId[],
    cityType: CityTypeId,
    campaign: boolean,
  ) => {
    if (scenario) {
      launchScenario(scenario, companyName, ceoId, campaign);
      return;
    }
    withGame((loaded) => {
      // Haftanın tohumu ya da günün koşusu (Tur 53): kimlik oyunu kuruyor.
      const next = league
        ? loaded.createLeagueGame(league === 'day' ? loaded.leagueDayId() : loaded.leagueWeekId(), companyName, ceoId)
        : loaded.createNewGame({ companyName, ceoId, difficulty, citySize, modifiers, cityType });
      if (tutorial) loaded.startTutorial(next);
      begin(loaded, next);
    });
  };

  if (failed) {
    return (
      <div className="loading" data-boot-failed>
        <div className="boot-failed-card">
          <p>{t('app.boot.failed')}</p>
          <button type="button" className="primary" onClick={() => window.location.reload()}>
            {t('app.boot.reload')}
          </button>
        </div>
      </div>
    );
  }

  if (phase === 'loading') return <div className="loading">{t('app.boot.loading')}</div>;

  if (phase === 'preparing' && preparing) {
    const percent = Math.round((preparing.done / Math.max(1, preparing.total)) * 100);
    return (
      <div className="loading scenario-preparing" data-scenario-preparing={percent}>
        <div className="scenario-preparing-card">
          <p className="newgame-eyebrow">{t('hud.newGame.preparing')}</p>
          <p>{t('hud.newGame.preparingBody', { title: preparing.title, days: preparing.done, percent })}</p>
          <div className="goal-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={preparing.title}>
            <span style={{ width: `${percent}%` }} />
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'menu' || !engine) {
    const notice = bootProblem ? bootLoadNotice(bootProblem) : null;
    return (
      <NewGameScreen
        onStart={start}
        {...(notice ? { notice } : {})}
        deliverFile={(filename, text) => import('./host').then((host) => host.deliverTextFile(filename, text))}
        {...(engine?.getState().scenario
          ? { initialScenario: engine.getState().scenario!.id, initialCampaign: isCampaignRun(engine.getState()) }
          : {})}
        {...(engine ? { onCancel: () => setPhase('playing') } : {})}
      />
    );
  }

  if (!game) return <div className="loading">{t('app.boot.loading')}</div>;
  return (
    <game.GameRoot
      engine={engine}
      bootMessage={bootMessage}
      onRequestNewGame={() => setPhase('menu')}
      onReplayScenario={launchScenario}
    />
  );
}
