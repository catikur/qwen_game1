import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { CAMPAIGN_CHAPTERS, SCENARIOS, campaignChapterOf } from '@capital/content';
import { campaignNewsBetween, campaignProgress, campaignUnlockStars, campaignUnlockedBetween } from '../src/campaign';

const ids = (list: readonly { def: { id: string } }[]) => list.map((chapter) => chapter.def.id);
const open = (stars: Record<string, number>) => ids(campaignProgress(stars).chapters.filter((chapter) => chapter.unlocked));

/** Kampanya (Tur 105): beş bölüm, yıldızla açılan kilit, senaryo kaydından ilerleme; Tur 108'den beri altıncı bölüm final. */
describe('kampanya', () => {
  test('on yedi hazır senaryonun her biri tam bir bölümde; paket senaryosu kampanyada değil', () => {
    const listed = CAMPAIGN_CHAPTERS.flatMap((chapter) => [...chapter.scenarios]);
    assert.equal(CAMPAIGN_CHAPTERS.length, 6);
    assert.equal(new Set(listed).size, listed.length, 'bir senaryo iki bölümde');
    assert.deepEqual([...listed].sort(), SCENARIOS.map((def) => def.id).sort());
    for (const id of listed) assert.equal(campaignChapterOf(id)?.scenarios.includes(id as never), true, id);
    assert.equal(campaignChapterOf('paket/senaryo'), undefined);
    // Kurtarma başında; holding (iki şehir) beşinci bölümün sonunda, üç şehrin
    // holdingi (Tur 108) kampanyanın sonunda, tek başına bir bölüm.
    assert.equal(listed[0], 'rescue');
    assert.equal(CAMPAIGN_CHAPTERS[4]!.scenarios.at(-1), 'holding');
    assert.deepEqual([...CAMPAIGN_CHAPTERS[5]!.scenarios], ['finale']);
    assert.equal(listed[listed.length - 1], 'finale');
  });

  test('yıldızsız oyuncuda yalnız ilk bölüm açık, sırada kurtarma', () => {
    const progress = campaignProgress({});
    assert.deepEqual(open({}), ['turnaround']);
    assert.equal(progress.next, 'rescue');
    assert.equal(progress.current, 'turnaround');
    assert.equal(progress.stars, 0);
    assert.equal(progress.maxStars, 17 * 3);
    assert.equal(progress.complete, false);
    assert.deepEqual(
      progress.chapters.map((chapter) => chapter.need),
      [0, 3, 3, 3, 4, 3],
      'eşik önceki bölümün senaryo sayısı',
    );
    assert.equal(campaignUnlockStars(4), CAMPAIGN_CHAPTERS[3]!.scenarios.length);
  });

  test('eşik yıldızla: iki yıldız yetmiyor, tek senaryonun üç yıldızı yetiyor; sırada kazanılmamış ilki', () => {
    assert.deepEqual(open({ rescue: 1, crisis: 1 }), ['turnaround']);
    const three = campaignProgress({ rescue: 3 });
    assert.deepEqual(open({ rescue: 3 }), ['turnaround', 'rivalry']);
    assert.equal(three.current, 'rivalry');
    // Takılınan senaryo atlanabiliyor ama sırada o duruyor.
    assert.equal(three.next, 'crisis');
    assert.equal(campaignProgress({ rescue: 1, crisis: 1, consortium: 1 }).next, 'chain');
  });

  test('kilit zincir gibi: önceki bölüm kapalıysa yıldızı olan bölüm de kapalı', () => {
    // Kampanyadan önce serbestçe kazanılan sponsor ve yenileme: III'ün yıldızı var ama II kapalı.
    const stars = { rescue: 1, sponsor: 3, renewal: 3 };
    const progress = campaignProgress(stars);
    assert.deepEqual(open(stars), ['turnaround']);
    assert.equal(progress.chapters[2]!.stars, 6, 'yıldız sayılıyor');
    assert.equal(progress.chapters[2]!.unlocked, false);
    // II açılınca III de hemen açık: kampanyadan önceki kazanç boşa gitmiyor.
    assert.deepEqual(open({ ...stars, crisis: 2, chain: 3 }), ['turnaround', 'rivalry', 'city', 'trade']);
  });

  test('hepsi kazanıldı: kampanya tam, sırada üç yıldızı eksik ilki; hepsi üç yıldızsa sıra yok', () => {
    const allOne = Object.fromEntries(SCENARIOS.map((def) => [def.id, 1]));
    const done = campaignProgress(allOne);
    assert.equal(done.complete, true);
    assert.equal(done.current, 'finale');
    assert.equal(done.next, 'rescue');
    const allThree = Object.fromEntries(SCENARIOS.map((def) => [def.id, 3]));
    const perfect = campaignProgress(allThree);
    assert.equal(perfect.next, undefined);
    assert.equal(perfect.stars, perfect.maxStars);
    // Son bölümde bir senaryo eksikse tam değil.
    assert.equal(campaignProgress({ ...allOne, finale: 0 }).complete, false);
    assert.equal(campaignProgress({ ...allOne, holding: 0 }).complete, false);
  });

  test('bozuk kayıt: yıldız 0..3 aralığına kırpılıyor', () => {
    const progress = campaignProgress({ rescue: 9, crisis: -2, consortium: 1.7 });
    assert.equal(progress.chapters[0]!.stars, 4);
    assert.equal(progress.chapters[0]!.won, 2);
  });

  test('sonuç ekranı için: iki durum arasında açılan bölümler', () => {
    const before = campaignProgress({ rescue: 1, crisis: 1 });
    const after = campaignProgress({ rescue: 1, crisis: 1, consortium: 1 });
    assert.deepEqual(ids(campaignUnlockedBetween(before, after)), ['rivalry']);
    assert.deepEqual(campaignUnlockedBetween(after, after), []);
  });

  test('sonuç ekranı için: son kazanılan senaryo kampanyayı bitiriyor; yeniden kazanmak haberi tekrarlamıyor (Tur 109)', () => {
    const allTwo = Object.fromEntries(SCENARIOS.map((def) => [def.id, 2]));
    // Krizden başka hepsi iki yıldızla kazanılmış: bütün bölümler açık, kampanya tam değil.
    const before = campaignProgress({ ...allTwo, crisis: 0 });
    assert.equal(before.complete, false);
    assert.equal(before.next, 'crisis');
    const after = campaignProgress(allTwo);
    const news = campaignNewsBetween(before, after);
    assert.equal(news.complete, true);
    assert.deepEqual(news.unlocked, [], 'bölümler zaten açıktı');
    // Aynı senaryoyu daha çok yıldızla yeniden kazanmak: kampanya zaten tamdı, haber yok.
    const again = campaignNewsBetween(after, campaignProgress({ ...allTwo, crisis: 3 }));
    assert.deepEqual(again, { unlocked: [], complete: false });
    // Bitiren sonuç aynı anda kilitleri de açabiliyor: I'in eşiği son yıldızla geçiliyor.
    const allOne = Object.fromEntries(SCENARIOS.map((def) => [def.id, 1]));
    const locked = campaignProgress({ ...allOne, crisis: 0 });
    assert.deepEqual(open({ ...allOne, crisis: 0 }), ['turnaround']);
    const both = campaignNewsBetween(locked, campaignProgress(allOne));
    assert.deepEqual(ids(both.unlocked), ['rivalry', 'city', 'trade', 'health', 'finale']);
    assert.equal(both.complete, true);
    // Bitmeyen sonuç: yalnız açılan bölüm.
    assert.deepEqual(campaignNewsBetween(campaignProgress({ rescue: 2 }), campaignProgress({ rescue: 2, crisis: 1 })).complete, false);
  });
});
