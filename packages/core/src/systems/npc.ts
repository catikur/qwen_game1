import {
  BUILDINGS,
  BUILDING_BY_ID,
  CATEGORIES,
  CONSUMER_CATEGORIES,
  RELATION,
  TOURISM,
} from '@capital/content';
import type { BuildingDef, CategoryId, NpcProfileDef } from '@capital/content';
import { build, buyTile, buyoutTile, demolish, sellTile } from '../actions';
import { chainCards } from '../chain';
import { competitionCards } from '../competition';
import { tc } from '../i18n';
import '../i18n/gameTr';
import { formatMoney } from '../selectors';
import { pushNews, takeNews } from '../news';
import { rivalProfiles } from '../profiles';
import { nextFloat } from '../rng';
import { SHELF_LIMITED, estimateInvestment, shelfUnmet } from './market';
import { cityHasHotel, isHotel } from './tourism';
import { stanceOf } from './relations';
import { isDistrictOpen, tilePrice } from './city';
import {
  blockTrade,
  buybackToLock,
  buyShares,
  controlReachable,
  freeFloat,
  sharePrice,
  sharesHeld,
  sharesOutstanding,
  TOTAL_SHARES,
} from './equity';
import { npcBorrow } from './credit';
import { npcDefensiveIssue, npcIssue } from './issuance';
import type { BuildingInstance, CompanyState, GameState } from '../types';
import { difficultyOf } from './rules';
import { besieges } from './siege';

/**
 * Rakip yapay zekâsı.
 *
 * NPC'ler haftada bir karar verir ve kararlarını oyuncuyla aynı
 * `actions.ts` fonksiyonlarıyla uygular — aynı fiyat, aynı nakit kısıtı,
 * aynı kilit kuralları. Zorluk, görünmez bonuslarla değil kişilik
 * ağırlıklarıyla ayarlanır.
 *
 * Kişilik, dört yerde kendini gösterir:
 *   - hangi fırsatı seçtiği (talep mi, marj mı),
 *   - nereye girdiği (gelir seviyesi tercihi),
 *   - fiyatı nasıl kurduğu,
 *   - zincire ne kadar meyilli olduğu.
 */

const DECISION_PERIOD_DAYS = 7;
/** Oyuncu bir kategoride bu payı geçerse rakipler oraya yönelir. */
const PLAYER_THREAT_SHARE = 0.4;
/**
 * Rakipler de kârlılığa bakar. Bu eşik olmadan NPC'ler her hafta bina dikip
 * pazarı doyuruyor ve ekonomi çöküyordu — oyuncu gibi onlar da geri ödemesi
 * makul olmayan yatırımdan kaçınır.
 */
const MAX_PAYBACK_DAYS = 170;
/**
 * Zincir yatırımı altyapıdır: outlet'ten yavaş döner, karşılığında kalıcı
 * bir maliyet avantajı bırakır. Rakipler bu kalemde daha sabırlı.
 */
const CHAIN_MAX_PAYBACK_DAYS = 220;
/**
 * Kol yatırımının amorti olduğu ölçek — kategorideki mağaza sayısı.
 *
 * Kolun getirisi bina başına değil, kategorideki BÜTÜN mağazalara
 * dağılır; yani değeri mağaza sayısıyla doğrusal artarken maliyeti
 * sabittir. Benchmark eşiği doğrudan ölçüyor:
 *
 *     Ar-Ge · 4 mağaza → %6 kâr, 622 gün geri ödeme
 *     Ar-Ge · 8 mağaza → %14 kâr, 140 gün geri ödeme
 *
 * Sekizin altında kol kurmak rakibi kendi büyümesinden ediyor; üstünde
 * kurmamak masada para bırakıyor.
 */
const ARM_SCALE_OUTLETS = 8;

interface Opportunity {
  districtId: number;
  category: CategoryId;
  score: number;
}

/**
 * Rakibin tedarik zincirine iştahı.
 *
 * Ucuzcunun tek silahı maliyet olduğu için zincir onun doğal hamlesidir;
 * kaliteyle yarışan premium rakip aynı parayı ürüne harcamayı tercih eder;
 * arsa spekülatörü hiç ilgilenmez. Böylece zincir, oyuncuya karşı tek
 * tip bir baskı değil, rakibin kim olduğuna göre değişen bir tehdit olur.
 */
function traitChainAppetite(profile: NpcProfileDef): number {
  switch (profile.trait) {
    case 'price_cutter':
      return 1.4;
    case 'expansionist':
      return 1;
    case 'tech':
      return 0.9;
    case 'premium':
      // Kaliteyle yarışır, maliyetle değil: yalnızca zincirin EN iyi
      // halkasını kurar, gerisini geçer. 0,6'da hiç kuramıyordu ve
      // şehrin en büyük şirketi maliyet oyununun tamamen dışında
      // kalıyordu — oyuncu için hedefsiz bir dev.
      return 0.8;
    case 'landlord':
      return 0.2;
    default:
      return 1;
  }
}

/**
 * Rakibin zincir hamlesi.
 *
 * Oyuncunun zincir kartını besleyen `chainCards` fonksiyonunun AYNISI
 * kullanılır — yani rakip, oyuncuya gösterilen tabloyu okuyup karar verir.
 * "NPC hile yapıyor" hissi burada da mimari olarak imkânsız: aynı hesap,
 * aynı fiyat, aynı imar kısıtı.
 *
 * Kartın "henüz erken" işareti rakip için de geçerli: ölçek yetmeden
 * fabrika kuran rakip, tıpkı oyuncu gibi boş kapasiteye para öder. Yalnızca
 * iştahı yüksek olanlar (ucuzcu) bu uyarıyı görmezden gelebilir.
 */
function tryChainMove(state: GameState, profile: NpcProfileDef): boolean {
  const appetite = traitChainAppetite(profile);
  if (appetite <= 0.25) return false;

  const company = state.companies[profile.id];
  if (!company) return false;

  // Zincir, haftalık genişleme bütçesinden DEĞİL ayrı bir kalemden ödenir.
  // İlk denemede ucuzcu rakip hiç zincir kuramıyordu: fiyat kırdığı için
  // marjı ince, marjı ince olduğu için nakdi az, nakdi az olduğu için
  // haftalık bütçesi bir fabrikaya asla yetmiyordu. Yani maliyet silahına
  // en çok ihtiyacı olan kişilik, o silaha hiç ulaşamıyordu.
  const budget = company.cash * Math.min(0.85, profile.aggression + 0.3);
  const maxPayback = CHAIN_MAX_PAYBACK_DAYS * appetite;

  for (const card of chainCards(state, profile.id, { brake: false })) {
    const move = card.move;
    if (!move) continue;
    if (move.premature && appetite < 1.2) continue;
    // Erteleme freni (`move.deferred`) BİLEREK okunmuyor: o bir OYUNCU
    // tavsiye politikası. Rakipler 42-ünite sarmalını hiç yaşamadı —
    // iştah kapıları ve `CHAIN_MAX_PAYBACK` onları zaten sınırlıyor.
    // Denendi ve ölçüm reddetti: rakipler de frenlenince kalibre edilmiş
    // rakip üretimi düştü, şehrin spot dengesi kaydı ve zincir A/B'si
    // +%30'dan −%7'ye indi — fren, sahibi olmayan bir sorunu "çözmüştü".
    if (move.paybackDays > maxPayback) continue;
    if (move.cost > budget) continue;

    // Parseli kart zaten hesapladı; rakip aynı parseli kullanır.
    const acquired = move.needsBuyout
      ? buyoutTile(state, profile.id, move.tileId)
      : buyTile(state, profile.id, move.tileId);
    if (!acquired.ok) continue;
    if (!build(state, profile.id, move.tileId, move.defId).ok) continue;

    pushNews(
      state,
      'rival',
      tc('core.npc.chainTitle', { name: profile.name }),
      tc('core.npc.chainBody', { district: move.districtName, building: move.name, good: card.goodName }),
      { companyId: profile.id, tileId: move.tileId },
    );
    return true;
  }

  return false;
}

/**
 * Rakibin rekabet kollarına iştahı — doktrinin ikinci boyutu.
 *
 * Tur 1'de kişilikler yalnızca zincir iştahıyla ayrışıyordu. Kalite ve
 * marka kolları eklenince her doktrin kendi silahını seçebiliyor ve —
 * asıl kazanç bu — her doktrinin OKUNABİLİR bir karşı hamlesi oluyor:
 *
 *   Ucuzcu       maliyetle savaşır  → fiyatla yenilmez, KALİTEYLE yenilir
 *   Kalite avcısı Ar-Ge'ye yatırır  → kaliteyle yenilmez, FİYATLA yenilir
 *   Yayılmacı    markayla tutunur   → her yere girer, ARAZİDE durdurulur
 *   Teknoloji    dar ama derin      → kendi kategorisinde sert
 *   Toprak ağası tüketici pazarında rakip değil
 */
function traitArmAppetite(profile: NpcProfileDef, kind: 'research' | 'marketing'): number {
  switch (profile.trait) {
    case 'price_cutter':
      return kind === 'research' ? 0.2 : 0.4;
    case 'premium':
      return kind === 'research' ? 1.5 : 1;
    case 'expansionist':
      return kind === 'research' ? 0.7 : 1.3;
    case 'tech':
      return kind === 'research' ? 1.3 : 0.8;
    case 'landlord':
      return kind === 'research' ? 0.1 : 0.2;
    default:
      return 1;
  }
}

/**
 * Rakibin kol hamlesi.
 *
 * Oyuncunun rekabet kartını besleyen `competitionCards` fonksiyonunun
 * AYNISI kullanılır — yani rakip, oyuncuya gösterilen tabloyu okuyup
 * karar veriyor. Zincirde kurduğumuz kuralın aynısı: "NPC hile yapıyor"
 * hissi mimari olarak imkânsız.
 *
 * Kartın "henüz erken" işareti rakip için de geçerli; yalnızca iştahı çok
 * yüksek olan (kalite avcısı) onu görmezden gelebilir.
 */
function tryArmMove(state: GameState, profile: NpcProfileDef, stalled = false): boolean {
  const company = state.companies[profile.id];
  if (!company) return false;

  // Kol yatırımı da zincir gibi ayrı bir bütçeden ödenir. Haftalık
  // genişleme bütçesinden ödeseydi, marjı ince olan kişilikler kola hiç
  // ulaşamazdı — zincirde tam bu hatayı yapmıştık.
  const budget = company.cash * Math.min(0.7, profile.aggression + 0.2);

  for (const card of competitionCards(state, profile.id)) {
    const move = card.move;
    if (!move) continue;

    // ÖLÇEK KAPISI — kolun erken kurulmasını engelleyen asıl şey bu.
    // Eskiden bu işi "önce genişle, kol en son" sırası yapıyordu; o sıra
    // toprak kıt olduğu için çalışıyordu (genişleme er geç tıkanır,
    // sonra kol gelirdi). Tur 8 toprağı bollaştırınca sıra hiç kola
    // gelmedi ve rakipler 0/4 kol kurdu. Kapı artık ölçeğe bakıyor.
    if (!stalled && card.outlets < ARM_SCALE_OUTLETS) continue;

    const appetite = traitArmAppetite(profile, move.kind);
    if (appetite <= 0.25) continue;
    if (move.premature && appetite < 1.2) continue;

    // İştah, kolun ne kadar dolu olduğuyla birlikte azalır: doktrini
    // gereği kola meyilli olmayan rakip birinciden sonrasını kurmaz.
    const arm = card.arms.find((entry) => entry.kind === move.kind);
    if (arm && arm.count > 0 && arm.count >= Math.round(appetite * 2)) continue;

    const total = move.cost + tilePrice(state, move.tileId, profile.id);
    if (total > budget) continue;

    const acquired = move.needsBuyout
      ? buyoutTile(state, profile.id, move.tileId)
      : buyTile(state, profile.id, move.tileId);
    if (!acquired.ok) continue;
    if (!build(state, profile.id, move.tileId, move.defId).ok) continue;

    // Kart hangi kategoriye önerdiyse ona ata; varsayılan atama en çok
    // mağazası olan kategoriye gider ve o her zaman doğru olmaz.
    const tile = state.map.tiles[move.tileId];
    if (tile?.buildingId) state.buildings[tile.buildingId]!.focus = card.category;

    pushNews(
      state,
      'rival',
      move.kind === 'research'
        ? tc('core.npc.researchTitle', { name: profile.name })
        : tc('core.npc.marketingTitle', { name: profile.name }),
      tc('core.npc.armBody', { district: move.districtName, building: move.name, category: card.categoryName }),
      { companyId: profile.id, tileId: move.tileId },
    );
    return true;
  }

  return false;
}

function traitDistrictFit(profile: NpcProfileDef, incomeLevel: number): number {
  switch (profile.trait) {
    case 'premium':
      return 0.35 + incomeLevel * 1.3;
    case 'price_cutter':
      return 1.35 - incomeLevel * 0.7;
    case 'tech':
      return 0.6 + incomeLevel * 0.9;
    default:
      return 1;
  }
}

function findOpportunities(state: GameState, profile: NpcProfileDef): Opportunity[] {
  const player = state.companies[state.playerCompanyId];
  const opportunities: Opportunity[] = [];
  // Oyuncuya karşı duruş (Tur 59): husumetli oyuncunun rafına yöneliyor, müttefik kaçınıyor.
  const stance = stanceOf(state, profile.id);
  const turf = new Set<string>();
  if (stance) {
    for (const building of Object.values(state.buildings)) {
      const def = BUILDING_BY_ID[building.defId];
      if (building.companyId === state.playerCompanyId && def?.role === 'outlet') turf.add(`${building.districtId}|${def.category}`);
    }
  }

  /*
   * Rafı kısıtlı kategoride boşluk, kurabileceği binaların rafından (Tur 101).
   * Hastanesiz şehirde tedavinin hepsi boş; kilidi açılmamış rakip için o
   * talep klinikle alınamayan hayalet bir fırsat. Ölçüm: kategorinin
   * oranıyla her bölgenin ilk fırsatı sağlık çıkıyordu ve kapıdan dönen
   * klinik haftalık hamleyi yakıyordu.
   */
  const company = state.companies[profile.id];
  const shelves = new Map<CategoryId, BuildingDef[]>();
  for (const category of SHELF_LIMITED) {
    shelves.set(
      category,
      BUILDINGS.filter(
        (def) =>
          def.role === 'outlet' &&
          def.category === category &&
          !def.buildDays &&
          !def.playerOnly &&
          (!company || company.netWorth >= def.unlockNetWorth),
      ),
    );
  }

  for (const district of state.districts) {
    // Kilitli bölge fırsat değil: köyün %100 boş talebi puanı şişirir,
    // NPC oraya yönelir ve alım kapıda reddedilir — haftalık hamlesi
    // boşa yanardı. Kural oyuncuyla aynı, sadece NPC bunu "bilerek"
    // oynuyor.
    if (!isDistrictOpen(state, district.id)) continue;
    for (const category of CONSUMER_CATEGORIES) {
      const demand = district.demand[category] ?? 0;
      if (demand <= 0) continue;

      const defs = shelves.get(category);
      let gap = district.unmet[category] ?? 0;
      if (defs) {
        gap = 0;
        for (const def of defs) gap = Math.max(gap, shelfUnmet(district, def));
      }
      const unmetUnits = demand * gap;
      const def = CATEGORIES[category];
      const marginPerUnit = def.basePrice * (1 - def.costRatio) * profile.priceMultiplier;

      // Karşılanmamış talep ve birim marj; üstüne kalabalık cezası.
      let score =
        Math.pow(unmetUnits, 0.75) * profile.demandWeight +
        marginPerUnit * profile.marginWeight * 0.6;
      score *= traitDistrictFit(profile, district.incomeLevel);
      score /= 1 + (district.outletCount[category] ?? 0) * 0.35;

      // Oyuncu bir kategoriyi domine ediyorsa rakip oraya baskı yapar.
      if (player && (player.marketShare[category] ?? 0) > PLAYER_THREAT_SHARE) {
        score *= 1.4;
      }
      if (stance && turf.has(`${district.id}|${category}`)) {
        score *= stance === 'hostile' ? RELATION.spiteExpansion : RELATION.allyExpansion;
      }

      opportunities.push({ districtId: district.id, category, score });
    }
  }

  opportunities.sort((a, b) => b.score - a.score);
  return opportunities;
}

/**
 * Bütçeye ve kilide uyan, kârlılık kapısından geçen en büyük bina.
 *
 * GERİ DÖNÜŞLÜ (Tur 25). Eskiden yalnızca kapasitesi en yüksek aday
 * soruluyordu; kapıdan dönerse kategori bütünüyle atlanıyordu. Tahmin
 * kendi şubelerinden çalınan satışı düşmeye başlayınca bu bir kör nokta
 * oldu: rakibin üçüncü süpermarketi kendi iki süpermarketini yediği için
 * kapıdan dönüyor, ama aynı bölgeye bir bakkal hâlâ kâr ediyordu — rakip
 * onu hiç sormuyor ve nakdi boşta biriktiriyordu (bir tohumda 900. günde
 * net değerin %60'ı nakit). Sıra aynı (büyükten küçüğe), yalnızca ilk
 * geçen seçiliyor; erken oyunda en büyük zaten geçtiği için davranış
 * birebir eskisi.
 */
function chooseBuilding(
  state: GameState,
  company: CompanyState,
  districtId: number,
  category: CategoryId,
  budget: number,
  wantRental: boolean,
): BuildingDef | null {
  const candidates = BUILDINGS.filter((def) => {
    if (wantRental ? def.role !== 'rental' : def.role !== 'outlet') return false;
    // Rakipler proje kurmuyor (Tur 58): geliştirici yolu oyuncunun.
    // Hastane de (Tur 101): sağlık yolu oyuncunun, rakip klinikle yarışıyor.
    if (def.buildDays || def.playerOnly) return false;
    if (!wantRental && def.category !== category) return false;
    if (def.cost > budget) return false;
    if (company.netWorth < def.unlockNetWorth) return false;
    return true;
  });
  candidates.sort((a, b) => b.capacity - a.capacity);

  for (const def of candidates) {
    if (recentlyPruned(state, company, districtId, def.id)) continue;
    // Kârlılık kapısı: oyuncuya gösterilen tahminin aynısı.
    const estimate = estimateInvestment(state, districtId, def.id, company.id);
    if (estimate && estimate.paybackDays <= MAX_PAYBACK_DAYS) return def;
  }
  return null;
}

/**
 * Hedef district'te alınabilecek en uygun parseli bulur.
 *
 * Rakipler de oyuncuyla aynı kısıtla yaşar: sokağa ve kamu alanına
 * giremezler. Boş parsel kalmadıysa mevcut yapıyı primli devralmayı
 * değerlendirirler — tıpkı oyuncunun yapabildiği gibi.
 */
function findTile(
  state: GameState,
  districtId: number,
  cash: number,
  preferExpensive: boolean,
): { tileId: number; needsBuyout: boolean } | null {
  const candidates: Array<{ tileId: number; needsBuyout: boolean; price: number }> = [];

  for (const tile of state.map.tiles) {
    if (tile.districtId !== districtId) continue;
    if (tile.kind !== 'plot' || tile.ownerId || tile.buildingId) continue;

    const price = tilePrice(state, tile.id);
    if (price <= 0 || price > cash) continue;
    candidates.push({ tileId: tile.id, needsBuyout: tile.structureId !== null, price });
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    // Boş parsel her zaman önce; devralma pahalı bir son çaredir.
    if (a.needsBuyout !== b.needsBuyout) return a.needsBuyout ? 1 : -1;
    return preferExpensive ? b.price - a.price : a.price - b.price;
  });

  return candidates[0]!;
}

/**
 * Zarar eden şubeyi kapatma.
 *
 * Ölçüm (Tur 17 değerlendirmesi): oyuncu baskısı altında geç oyunda
 * rakipler süreğen zarar eden mağazaları sonsuza dek açık tutuyordu —
 * 900. günde bir tohumda 21 zararda outlet, 14'ü 60 gündür hiç kâr
 * görmemiş, günde ~8.000 ₺ kanama. Rakip oyuncuyla aynı fiyatı ödüyor
 * ama oyuncunun yapabildiği en basit şeyi yapamıyordu: hatasını kapatmak.
 *
 * Kural üç parça:
 *   - yalnızca satış yapan binalar (outlet, kiralık) — üretim ünitesi ve
 *     Ar-Ge/pazarlama kendi defterinde zaten "zarar" gösterir, değerleri
 *     başka binaların satırında,
 *   - kâr EĞİLİMİ (30 günlük ortalama) bakım giderinin %5'inden fazla
 *     ekside ve bina en az 120 günlük — açılışın ilk aylarında müşteri
 *     tabanı oturuyor, erken kesmek sabırsızlık olurdu,
 *   - kapanan şube hafızada: aynı bölgeye aynı türü 180 gün açmıyor.
 *     Hafıza olmasaydı tahmin "kârlı" dediği için aynı yere ertesi hafta
 *     yeniden kurar, döngü kurulurdu.
 *
 * Arsa spekülatörü binayı yıkar ama arsayı tutar; diğerleri arsayı da
 * satar ve parsel şehre — oyuncuya — geri döner. Haber bunu söylüyor:
 * rakibin hatası oyuncunun fırsatı.
 */
const PRUNE_MIN_AGE_DAYS = 120;
const PRUNE_LOSS_FLOOR = 0.05;
export const PRUNE_MEMORY_DAYS = 180;

export function isPrunable(state: GameState, building: BuildingInstance): boolean {
  const def = BUILDING_BY_ID[building.defId];
  if (!def || (def.role !== 'outlet' && def.role !== 'rental')) return false;
  if (state.time.day - building.builtDay < PRUNE_MIN_AGE_DAYS) return false;
  return (building.profitTrend ?? 0) < -def.upkeepPerDay * PRUNE_LOSS_FLOOR;
}

/** Bu şirket bu bölgede bu türü yakın zamanda kapattı mı? */
export function recentlyPruned(
  state: GameState,
  company: CompanyState,
  districtId: number,
  defId: string,
): boolean {
  return (company.pruned ?? []).some(
    (entry) =>
      entry.districtId === districtId &&
      entry.defId === defId &&
      state.time.day - entry.day < PRUNE_MEMORY_DAYS,
  );
}

function tryPruneMove(state: GameState, profile: NpcProfileDef): boolean {
  const company = state.companies[profile.id];
  if (!company) return false;

  let worst: BuildingInstance | null = null;
  for (const building of Object.values(state.buildings)) {
    if (building.companyId !== profile.id || !isPrunable(state, building)) continue;
    if (!worst || (building.profitTrend ?? 0) < (worst.profitTrend ?? 0)) worst = building;
  }
  if (!worst) return false;

  const def = BUILDING_BY_ID[worst.defId]!;
  const district = state.districts[worst.districtId];
  const trend = worst.profitTrend ?? 0;
  const { tileId, districtId, defId } = worst;
  if (!demolish(state, profile.id, tileId).ok) return false;

  const keepsLand = profile.trait === 'landlord';
  if (!keepsLand) sellTile(state, profile.id, tileId);

  company.pruned = [
    ...(company.pruned ?? []).filter((entry) => state.time.day - entry.day < PRUNE_MEMORY_DAYS),
    { districtId, defId, day: state.time.day },
  ];

  pushNews(
    state,
    'rival',
    tc('core.npc.pruneTitle', { name: profile.name }),
    tc(keepsLand ? 'core.npc.pruneBodyKeep' : 'core.npc.pruneBodySell', {
      district: district?.name ?? tc('core.npc.pruneCity'),
      building: def.name,
      loss: formatMoney(Math.round(-trend * 30)),
    }),
    { companyId: profile.id, tileId },
  );
  return true;
}

function actFor(state: GameState, profile: NpcProfileDef): void {
  const company = state.companies[profile.id];
  if (!company) return;

  // Önce kanayan yara: kapatma haftanın hamlesini harcamıyor — kapanan
  // şubenin nakdi aynı hafta daha iyi bir yere gidebilir.
  tryPruneMove(state, profile);
  // Finansman bütçeden ÖNCE: ihraç ve kredi bu haftanın yatırımına girsin.
  // İhraç önce — primli piyasada büyüme şirketi borçtan önce ortak alır.
  npcIssue(state, profile);
  npcBorrow(state, profile);

  // Zorluk rakibin cesaretini ölçekliyor, nakdini değil: tavan nakdin
  // tamamı — rakip olmayan parayı harcamaz.
  const nerve = profile.aggression * difficultyOf(state).rivalBudgetMultiplier;
  const budget = company.cash * Math.min(1, nerve);
  const isLandlord = profile.trait === 'landlord';

  // Arsa spekülatörü: bazen sadece arsa toplar, bina kurmaz.
  if (isLandlord && nextFloat(state.rng) < 0.45) {
    const target = state.districts
      .filter((district) => isDistrictOpen(state, district.id))
      .sort((a, b) => b.incomeLevel - a.incomeLevel)[0];
    if (target) {
      const spot = findTile(state, target.id, budget, true);
      if (spot) {
        if (spot.needsBuyout) buyoutTile(state, profile.id, spot.tileId);
        else buyTile(state, profile.id, spot.tileId);
      }
    }
    return;
  }

  // Zincir hamlesi önce değerlendirilir ama kart "henüz erken" dediği
  // sürece geçmez; yani rakipler de doğal olarak önce mağaza açıp ölçek
  // kurar, zinciri sonra kapatır. Ayrı bir sıralama kuralına gerek yok.
  // Rakip oteli (Tur 93): yalnız oyuncunun oteli varken; yoksa zar ve nakit eskisi.
  if (tryHotelMove(state, profile, budget)) return;

  if (tryChainMove(state, profile)) return;

  // Kol hamlesi genişlemeden ÖNCE, ama yalnızca ölçek kapısını geçenler.
  //
  // İlk sürümde kol kapısızca öndeydi ve rakipleri çökertiyordu (aynı
  // tohumda toplam değer 160 M ₺ → 85 M ₺). Çare olarak sıraya alınmıştı:
  // "kârlı genişleme bulunamadığı haftalarda kol". O çare toprağın
  // kıtlığına yaslanıyordu — genişleme er geç tıkanıyor, sıra kola
  // geliyordu. Tur 8'de toprak bollaşınca sıra hiç gelmedi.
  //
  // Koruma artık sıradan değil ölçek kapısından geliyor: mağaza 60–110
  // günde döner, kol ancak sekiz mağazaya dağıldığında 140 günde döner.
  // Kapı bunu doğrudan söylüyor, dolaylı olarak değil.
  if (tryArmMove(state, profile)) return;

  /*
   * Tempo (Tur 21): büyük şehirde rakip karar başına iki mağaza kurabiliyor.
   * Standart şehirde 1 — döngü bir kez döner, davranış ve zar tüketimi
   * birebir eskisi. Her turda fırsatlar ve bütçe yeniden okunuyor: ilk
   * mağaza nakdi ve bölgenin boş talebini değiştirdi.
   */
  const tempo = state.rivalTempo ?? 1;
  let built = 0;
  for (let round = 0; round < Math.max(tempo, idleCash(company) ? 2 : 1); round++) {
    if (!buildOnce(state, profile, round === 0 ? budget : company.cash * Math.min(1, nerve), isLandlord)) break;
    built++;
  }
  // Ölçek kapısını geçemeyen kol, kârlı genişleme de bulunamadıysa yine
  // de denenir: büyüme tıkandığında verimliliğe dönmek doğru hamle.
  if (built === 0) tryArmMove(state, profile, true);
}

/**
 * Boşta nakit eşiği: nakdi net değerinin bu payını aşan rakip karar
 * gününde ikinci bir mağaza dener (Tur 25).
 *
 * Yatırım tahmini kendi şubelerinden çalınan satışı düşmeye başlayınca
 * rakip yamyam mağazayı reddetti ama haftada tek karar temposu yerinde
 * kaldı: reddedilen yatırımın parası boşta birikti (bir tohumda 800.
 * günde net değerin %47'si nakit). Aynı tahminle oyuncu ise %50 hızlı
 * büyüdü ve zorluk eğrisi kaydı — 15 günde bir oynayan savunmasız oyuncu
 * Dengeli'de artık düşmüyordu (tohum 7/42/5/31'in dördünde de ayakta,
 * 112-133 M ₺).
 *
 * Eşik taraması (denge bölümleri; sistem kaotik, eşik tek tek tohumları
 * oynatıyor — o yüzden kayıt tam):
 *   %30  yavaş oyuncu düşüyor · zincir 2/3 tohumda önde
 *   %35  yavaş oyuncu Dengeli 761 / Acımasız 447 · zincir 3/3 · kredi eriyor
 *   %40  zincir 3/3 · kredinin avantajı bir tohumda erimiyor (%26 → %15)
 *   %45  savunmasız yavaş oyuncu dört tohumda da ayakta (kalkan ölçülemez)
 *   %50  kredi bir tohumda erimiyor (%29 → %21)
 * Erken oyunda rakip nakit sıkıntısında olduğundan kural uyumuyor;
 * davranış oradan değişmiyor.
 */
const IDLE_CASH_SHARE = 0.35;

function idleCash(company: CompanyState): boolean {
  return company.netWorth > 0 && company.cash > IDLE_CASH_SHARE * company.netWorth;
}

/** Bir mağaza kurma denemesi; kurduysa true. */
/**
 * Rakibin yeni binası haber akışında (Tur 38).
 *
 * Ölçüm: "X genişliyor" akışın %41'iydi, büyük şehirde %58'i (720 günde
 * 732 haber, günde bir). Kart, kriz ve baskın uyarısı bu kalabalığın içinde
 * kayboluyordu. Oyuncunun aynı kategoride mağazası olan bölgedeki açılış
 * doğrudan rekabet: tek başına haber. Gerisi haftanın özetine giriyor —
 * ilk açılış tek haber, ikincisinden itibaren "Rakipler genişliyor · bu
 * hafta N yeni işletme" (şirket başına sayım, son açılışın yeri).
 */
function reportExpansion(
  state: GameState,
  profile: NpcProfileDef,
  def: BuildingDef,
  districtId: number,
  tileId: number,
  buyout: boolean,
): void {
  const districtName = state.districts[districtId]?.name ?? tc('core.npc.expandCity');
  const body = tc(buyout ? 'core.npc.expandBuyoutBody' : 'core.npc.expandBody', { district: districtName, building: def.name });
  const rivalsPlayer =
    def.role === 'outlet' &&
    Object.values(state.buildings).some(
      (building) =>
        building.companyId === state.playerCompanyId &&
        building.districtId === districtId &&
        BUILDING_BY_ID[building.defId]?.role === 'outlet' &&
        BUILDING_BY_ID[building.defId]?.category === def.category,
    );
  if (rivalsPlayer) {
    /*
     * Tur 44: oyuncu büyüdükçe neredeyse her açılış doğrudan rekabet oluyor;
     * büyük şehirde görünen 60 haberin 10–20'si buydu. Haftanın ilki tek
     * haber, ikincisinden itibaren bölge başına sayımlı özet.
     */
    const group = `near:${Math.floor(state.time.day / 7)}`;
    const previous = takeNews(state, group);
    const tally = { ...(previous?.tally ?? {}) };
    tally[districtId] = (tally[districtId] ?? 0) + 1;
    const total = Object.values(tally).reduce((sum, count) => sum + count, 0);
    if (total === 1) {
      pushNews(state, 'rival', tc('core.npc.expandTitle', { name: profile.name }), body, { companyId: profile.id, tileId, group, tally });
      return;
    }
    const list = Object.entries(tally)
      .sort((a, b) => b[1] - a[1] || Number(a[0]) - Number(b[0]))
      .map(([id, count]) => `${state.districts[Number(id)]?.name ?? id} ${count}`)
      .join(' · ');
    pushNews(
      state,
      'rival',
      tc('core.npc.nearDigestTitle', { count: total }),
      tc('core.npc.expandDigestBody', { list, name: profile.name, latest: body }),
      { companyId: profile.id, tileId, group, tally },
    );
    return;
  }
  const group = `expand:${Math.floor(state.time.day / 7)}`;
  const previous = takeNews(state, group);
  const tally = { ...(previous?.tally ?? {}) };
  tally[profile.id] = (tally[profile.id] ?? 0) + 1;
  const total = Object.values(tally).reduce((sum, count) => sum + count, 0);
  if (total === 1) {
    pushNews(state, 'rival', tc('core.npc.expandTitle', { name: profile.name }), body, { companyId: profile.id, tileId, group, tally });
    return;
  }
  const list = Object.entries(tally)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .map(([companyId, count]) => `${state.companies[companyId]?.name ?? companyId} ${count}`)
    .join(' · ');
  pushNews(
    state,
    'rival',
    tc('core.npc.expandDigestTitle', { count: total }),
    tc('core.npc.expandDigestBody', { list, name: profile.name, latest: body }),
    { companyId: profile.id, tileId, group, tally },
  );
}

/**
 * Rakip oteli (Tur 93): oyuncu otel açınca rakipler de turizme giriyor.
 * Oyuncunun oteli yokken hiç çalışmıyor (zar çekmiyor, nakde dokunmuyor):
 * otelsiz koşu eskisiyle aynı. Rakibin en çok `TOURISM.rivalHotels`
 * oteli; izinli bölgelerde, yılın talebiyle geri ödemesi
 * `rivalMaxPayback` günün altındaki en kârlı parsel. Oda fiyatı piyasanın.
 */
export function tryHotelMove(state: GameState, profile: NpcProfileDef, budget: number): boolean {
  const company = state.companies[profile.id];
  if (!company || !cityHasHotel(state, state.playerCompanyId)) return false;
  let own = 0;
  for (const building of Object.values(state.buildings)) {
    if (building.companyId === company.id && isHotel(BUILDING_BY_ID[building.defId])) own++;
  }
  if (own >= TOURISM.rivalHotels) return false;
  let best: { def: BuildingDef; districtId: number; spot: { tileId: number; needsBuyout: boolean }; profit: number } | null = null;
  for (const def of BUILDINGS) {
    if (!isHotel(def) || def.cost > budget || company.netWorth < def.unlockNetWorth) continue;
    for (const district of state.districts) {
      if (!isDistrictOpen(state, district.id)) continue;
      if (def.zones && !def.zones.includes(district.archetype)) continue;
      const spot = findTile(state, district.id, budget - def.cost, false);
      if (!spot) continue;
      const estimate = estimateInvestment(state, district.id, def.id, company.id, spot.tileId);
      if (!estimate || estimate.paybackDays > TOURISM.rivalMaxPayback) continue;
      if (!best || estimate.dailyProfit > best.profit) best = { def, districtId: district.id, spot, profit: estimate.dailyProfit };
    }
  }
  if (!best) return false;
  const acquired = best.spot.needsBuyout ? buyoutTile(state, profile.id, best.spot.tileId) : buyTile(state, profile.id, best.spot.tileId);
  if (!acquired.ok || !build(state, profile.id, best.spot.tileId, best.def.id).ok) return false;
  pushNews(
    state,
    'rival',
    tc('core.tourism.rivalHotelTitle', { name: profile.name }),
    tc('core.tourism.rivalHotelBody', { name: profile.name, building: best.def.name, district: state.districts[best.districtId]?.name ?? '' }),
    { companyId: profile.id, tileId: best.spot.tileId },
  );
  return true;
}

function buildOnce(state: GameState, profile: NpcProfileDef, budget: number, isLandlord: boolean): boolean {
  const company = state.companies[profile.id];
  if (!company) return false;
  const opportunities = findOpportunities(state, profile);

  for (const opportunity of opportunities.slice(0, 6)) {
    const def = chooseBuilding(state, company, opportunity.districtId, opportunity.category, budget, isLandlord);
    if (!def) continue;

    const spot = findTile(state, opportunity.districtId, budget - def.cost, isLandlord);
    if (!spot) continue;

    const acquired = spot.needsBuyout
      ? buyoutTile(state, profile.id, spot.tileId)
      : buyTile(state, profile.id, spot.tileId);
    if (!acquired.ok) continue;
    if (!build(state, profile.id, spot.tileId, def.id).ok) continue;

    // Fiyat politikası kişilikten gelir.
    const tile = state.map.tiles[spot.tileId];
    const buildingId = tile?.buildingId;
    const building = buildingId ? state.buildings[buildingId] : undefined;
    if (building && profile.priceMultiplier !== 1) {
      building.autoPrice = false;
      building.priceMultiplier = profile.priceMultiplier;
    }

    reportExpansion(state, profile, def, opportunity.districtId, spot.tileId, spot.needsBuyout);
    return true;
  }
  return false;
}


/*
 * Baskının ısınma süresi (erken oyun inşaatın) ve günlük tavanı zorluktan
 * okunur: Dengeli'de 160 gün ve 450 hisse (%4,5; Tur 38'e kadar 350).
 */

/** Baskın bütçesine dokunulmayan nakit tabanı. */
const RAID_CASH_RESERVE = 320_000;

/**
 * Düşmanca hisse baskını — borsanın İKİNCİ yönü.
 *
 * Borsa bugüne kadar tek yönlüydü: oyuncu rakip hissesi toplayabiliyor,
 * tersi olmuyordu (DURUM.md §4.2). Yani baskı tek taraflıydı ve oyunun
 * kaybetme riski yoktu — benchmark her koşuda "batan şirket 0/5" diyor.
 *
 * Kurallar:
 *
 * - KUYUNUN DİBİNDEKİNE VURULUR: hedef, baskıncıdan belirgin küçük
 *   şirketler (net değer < baskıncının %90'ı). Güçlüyken saldırıya
 *   uğramazsın; düşerken uğrarsın. "Rakip seni geçince hırslan" döngüsünün
 *   devamı bu — geride kalmak artık yalnızca bir sıra numarası değil,
 *   somut bir tehdit.
 *
 * - GÜNLÜK TAVAN VAR (Dengeli'de 450 hisse, %4,5): baskın bir anda değil dalga
 *   dalga gelir. Bu bir merhamet değil OKUNABİLİRLİK kuralı — motor
 *   eşiklerde haber düşürüyor (%10/%25/%40) ve tek günde %0'dan %50'ye
 *   sıçrayan bir baskın o uyarıların hepsini atlardı.
 *
 * - BAŞLADIĞI İŞİ BİTİRİR: elinde payı olduğu hedefi yeni hedefe tercih
 *   eder. Dağınık beş küçük pay değil, büyüyen tek bir tehdit.
 *
 * - Isınma süresi ve nakit tabanı, baskının inşaat bütçesini yememesini
 *   sağlıyor: rakipler önce şehir kurar, artan parayla avlanır.
 */
function tryRaidMove(state: GameState, profile: NpcProfileDef): void {
  if (state.flags.raids === false) return;
  const difficulty = difficultyOf(state);
  if (state.time.day < difficulty.raidWarmupDays) return;

  const raider = state.companies[profile.id];
  if (!raider || besieges(state, raider.id)) return;

  const budget = (raider.cash - RAID_CASH_RESERVE) * 0.5;
  if (budget <= 0) return;

  /*
   * Zar HER GÜN atılır, karar gününde değil — tempo ölçümden çıktı.
   *
   * İlk sürüm baskını 7 günlük karar döngüsüne bağlamıştı: zar oradan
   * geçince etkin baskın sıklığı ~27 güne düşüyor, 350'lik günlük tavanla
   * tek bir küçük hedefi yutmak 500+ gün sürüyordu. Sondajda Nova 161.
   * günden itibaren Kilit Market'i kemiriyor ama 900. günde bile işi
   * bitmemişti — oyuncuya sıra hiç gelmiyordu ve "kaybedilebilir oyun"
   * kâğıt üstünde kalıyordu.
   *
   * Günlük zarla (agresyon × 0,12) baskıncı ortalama 3-4 günde bir alım
   * yapar: bir hedefi kontrol etmek ~2 ay — görülür, tepki verilebilir,
   * ama sonsuza kadar sürmez.
   */
  if (nextFloat(state.rng) > profile.aggression * 0.12) return;

  if (resolveStalemate(state, raider, budget, difficulty.raidDailyCap)) return;

  // Hedef: kendinden küçükler. Elinde payı olduğu varsa önce o.
  const candidates = Object.values(state.companies).filter(
    (c) =>
      c.id !== raider.id &&
      c.netWorth < raider.netWorth * 0.9 &&
      // Kilitli yeni gelen hedef değil: zarı ona harcamak baskını boşa yakar.
      !(c.lockedUntilDay !== undefined && state.time.day < c.lockedUntilDay) &&
      /*
       * Piyasada hissesi kalmamış şirket de hedef değil. Ölçüm bir kilit
       * buldu: üç baskıncı küçük bir rakibin hisselerinin TAMAMINI
       * aralarında bölüşüyor (%38 + %25 + %37), kimse %50'yi geçemiyor
       * ve "başladığı işi bitirir" kuralı yüzünden üçü de 400 gün aynı
       * hedefe çakılı kalıyordu. Baskın fiilen duruyor, oyuncu hiç
       * hedef olmuyordu. Alınacak hisse yoksa avcı sıradakine geçer.
       */
      freeFloat(state, c.id) > 0 &&
      /*
       * Kontrolü artık alınamayacak hedef de değil (Tur 28): yatırımcı ve
       * hazine payı yarıyı bulduysa serbest hissenin hepsi bile yetmiyor.
       * Geri alım piyasadan yapılınca bu kalıcı bir durum; avcı o hedefe
       * nakit gömmek yerine sıradakine geçer.
       */
      controlReachable(state, raider.id, c.id),
  );
  if (candidates.length === 0) return;

  candidates.sort((a, b) => {
    const stakeA = sharesHeld(state, raider.id, a.id);
    const stakeB = sharesHeld(state, raider.id, b.id);
    if (stakeA !== stakeB) return stakeB - stakeA;
    return a.netWorth - b.netWorth;
  });
  const target = candidates[0]!;

  const price = sharePrice(state, target.id);
  if (price <= 0) return;

  // Günlük tavan bir PAY (Dengeli %4,5): sermaye artırımı yapmış hedefte adet büyür.
  const cap = Math.floor((difficulty.raidDailyCap * sharesOutstanding(state, target.id)) / TOTAL_SHARES);
  const wanted = Math.min(cap, Math.floor(budget / price), freeFloat(state, target.id));
  if (wanted <= 0) return;

  buyShares(state, raider.id, target.id, wanted);
}

/**
 * KİLİTLENEN YARIŞ ÇÖZÜLÜYOR (Tur 25).
 *
 * Birden çok baskıncı aynı hedefin serbest hissesini bitirip hiçbiri %50'yi
 * geçemezse yarış sonsuza dek kilitleniyordu: tohum 41'de Meridyen %48,
 * Nova %39, Veri %14 — serbest hisse sıfır, 450. günden 900. güne hiçbir şey
 * değişmedi. Oyuncu hedefse bu bir "zombi oyun": kaybetmiş ama bitmemiş.
 * Kural 'kuyunun dibindekine vurulur' ilkesinin karşılığı: en büyük paya
 * sahip baskıncı, yarışı kaybeden EN KÜÇÜK paylı rakipten blok satışla
 * alır (piyasa fiyatı, aynı günlük tavan). Oyuncu hissedar olarak zorla
 * satıcı yapılmaz; kendi payını satıp satmamak onun kararı.
 *
 * SAVUNMA İHRACI YAPMIŞ HEDEFTE YOK. Ölçüm: kural her hedefe uygulanınca
 * ihraç kalkanı çöktü — ihraç baskıncıları seyreltiyor, ama birbirinden
 * blok alan iki baskıncı yine %50'yi geçiyordu (üç tohumda da ihraçla
 * düşüyordu, eskiden üçü de ayaktaydı). İhraçla gelen yatırımcı payı
 * kalkanın kendisi: o hedefte kilit bir kaza değil, savunmanın sonucu.
 */
function resolveStalemate(state: GameState, raider: CompanyState, budget: number, dailyCap: number): boolean {
  for (const target of Object.values(state.companies)) {
    if (target.id === raider.id || (target.investorShares ?? 0) > 0) continue;
    const mine = sharesHeld(state, raider.id, target.id);
    if (mine <= 0 || freeFloat(state, target.id) > 0) continue;

    let leader = true;
    let seller: CompanyState | null = null;
    for (const other of Object.values(state.companies)) {
      if (other.id === raider.id || other.id === target.id) continue;
      const held = sharesHeld(state, other.id, target.id);
      if (held >= mine) {
        leader = false;
        break;
      }
      if (held > 0 && !other.isPlayer && (!seller || held < sharesHeld(state, seller.id, target.id))) seller = other;
    }
    if (!leader || !seller) continue;

    const price = sharePrice(state, target.id);
    if (price <= 0) continue;
    const cap = Math.floor((dailyCap * sharesOutstanding(state, target.id)) / TOTAL_SHARES);
    const count = Math.min(cap, sharesHeld(state, seller.id, target.id), Math.floor(budget / price));
    if (count > 0 && blockTrade(state, raider.id, seller.id, target.id, count)) return true;
  }
  return false;
}

/**
 * Geri alım savunması — oyuncuya verilen kalkanın aynısı rakiplere de.
 *
 * Bir baskıncı payın %30'unu geçtiyse ve hedefin nakdi varsa hedef kendi
 * hissesini toplamaya başlar. Bu olmadan rakipler birbirine karşı
 * savunmasız kalırdı ve borsa "ilk saldıran kazanır" oyununa dönerdi.
 * Oyuncuyla aynı araç, aynı fiyat — görünmez kalkan yok.
 */
function tryBuybackDefense(state: GameState, profile: NpcProfileDef): void {
  if (state.flags.raids === false) return;
  const company = state.companies[profile.id];
  if (!company || besieges(state, company.id)) return;

  let threat = 0;
  let threatId: string | null = null;
  for (const other of Object.values(state.companies)) {
    if (other.id === company.id) continue;
    const held = sharesHeld(state, other.id, company.id);
    if (held > threat) {
      threat = held;
      threatId = other.id;
    }
  }
  const outstanding = sharesOutstanding(state, company.id);
  if (threat / outstanding < 0.3) return;
  // Kilitli şirket (Tur 28): kimse %50'yi geçemiyorsa geri alım boşa nakit.
  const toLock = buybackToLock(state, company.id);
  if (toLock === 0) return;

  const budget = (company.cash - RAID_CASH_RESERVE) * 0.6;
  const price = sharePrice(state, company.id);
  if (budget <= 0 || price <= 0) return;

  const cap = Math.floor((difficultyOf(state).raidDailyCap * outstanding) / TOTAL_SHARES);
  const wanted = Math.min(cap, Math.floor(budget / price), freeFloat(state, company.id), toLock);
  if (wanted <= 0) return;

  buyShares(state, company.id, company.id, wanted);

  /*
   * Saldıran oyuncuysa savunma GÖRÜNÜR olmalı (Tur 20). Devralma emri
   * günlerce sürüyor; hedefin hisselerini hazinesine çektiğini haber
   * akışından okuyamayan oyuncu, emrin neden düştüğünü anlayamaz. Ayda
   * bir haber yeter: savunma her gün sürüyor ama haberi her gün değil.
   */
  if (threatId === state.playerCompanyId && (company.defenseNewsDay === undefined || state.time.day - company.defenseNewsDay >= 30)) {
    company.defenseNewsDay = state.time.day;
    pushNews(
      state,
      'rival',
      tc('core.npc.buybackTitle', { name: company.name }),
      tc('core.npc.buybackBody', { percent: Math.round((threat / outstanding) * 100), name: company.name }),
      company.id,
    );
  }
}

export function runNpcTick(state: GameState): void {
  if (!state.flags.npcCompetition) return;

  // Katalog + üretilmiş rakipler (Tur 22); üretilmiş yokken katalogun kendisi.
  rivalProfiles(state).forEach((profile, index) => {
    if (!state.companies[profile.id]) return;

    /*
     * Baskın ve savunma GÜNLÜK, inşaat karar gününde.
     *
     * İnşaat 7 günlük döngüye bağlı çünkü pahalı: fırsat taraması ve
     * yatırım tahmini her ada için hesap ister. Baskın ise tek zar ve en
     * fazla tek alım — her gün değerlendirilecek kadar ucuz, ve ölçüm
     * bunu şart koştu: karar gününe bağlıyken etkin baskın sıklığı ~27
     * güne düşüyor, tek bir hedefi yutmak 500 günü aşıyor ve oyuncuya
     * baskı hiç ulaşmıyordu. Savunma da günlük — kalkan, saldırıdan
     * yavaş kalkarsa kalkan değildir.
     */
    tryRaidMove(state, profile);
    // Doktrini olan rakip önce ihraçla savunur; ihraç soğumadaysa geri alım.
    npcDefensiveIssue(state, profile);
    tryBuybackDefense(state, profile);

    // Kararları güne yay: hepsi aynı gün hamle yapmasın.
    if ((state.time.day + index * 2) % DECISION_PERIOD_DAYS !== 0) return;
    actFor(state, profile);
  });
}
