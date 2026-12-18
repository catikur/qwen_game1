import { test } from 'node:test';
import assert from 'node:assert/strict';
import { commonWonMeans, median, mostlyWon, noneEarlier, pairedWonMeans, pairedWonRatios, pathHolds, rivalsLeftAt, wonMedian, type Outcome } from './claims';

const won = (day: number): Outcome => ({ won: true, score: day, day });
const time = (left: number): Outcome => ({ won: false, reason: 'time', score: left, day: 400 });
const takeover = (day: number): Outcome => ({ won: false, reason: 'takeover', score: 0, day });

test('fetih: devralınan koşu hiçbir rakibi yutmamış sayılıyor (Bugbot #128: büyüyen devralınınca kıyas boşa düşüyordu)', () => {
  assert.equal(rivalsLeftAt(won(300), 4), 0);
  assert.equal(rivalsLeftAt(time(3), 4), 3);
  // Devralınan büyüyen sonsuz sayılınca avcının her sonlu ortalaması ondan
  // "ileride" çıkıyordu; hiç rakip yutmamış avcı bile.
  assert.equal(rivalsLeftAt(takeover(250), 4), 4);
  const hunterLeft = [time(4), time(4), time(4)].reduce((sum, run) => sum + rivalsLeftAt(run, 4), 0) / 3;
  assert.equal(hunterLeft < rivalsLeftAt(takeover(250), 4), false);
});

test('fetih: payı toplayıp vuranı tekele ondan önce ulaşan bir avcı geçerse iddia düşüyor (Bugbot #128: ortanca sonsuzken sınanmıyordu)', () => {
  // İki avcı tekele ulaşmadı, biri 250. günde ulaştı; öncü 260. günde.
  assert.equal(noneEarlier(won(260), [time(3), won(250), time(3)]), false);
  assert.equal(noneEarlier(won(240), [time(3), won(250), time(3)]), true);
  assert.equal(noneEarlier(won(260), [time(3), time(1), time(3)]), true);
  assert.equal(noneEarlier(time(1), [time(3), time(1), time(3)]), false);
  // Aynı gün "önce" değil.
  assert.equal(noneEarlier(won(250), [won(250)]), false);
});

test('fetih: bir haftalık pay öncüden birkaç gün önce ulaşanı geçiriyor, bir hafta önce ulaşanı geçirmiyor (Tur 101)', () => {
  // Sarsıntı 2: dört günde bir avlanan 228., payı toplayan 230. günde.
  assert.equal(noneEarlier(won(230), [won(228), time(3), won(235)]), false);
  assert.equal(noneEarlier(won(230), [won(228), time(3), won(235)], 7), true);
  assert.equal(noneEarlier(won(230), [won(224), time(3), won(235)], 7), true);
  assert.equal(noneEarlier(won(230), [won(223), time(3), won(235)], 7), false);
  // Pay öncünün kendisi tekele ulaşmadıysa iddiayı kurtarmıyor.
  assert.equal(noneEarlier(time(1), [time(3), time(3)], 7), false);
});

test('yolların hızı: iki şehrin ortalaması yalnız ikisinin de kazandığı tohumlardan (Bugbot #128: farklı tohumlar kıyaslanıyordu)', () => {
  // Liman 2. tohumu kaybetti; dengeli onu en yavaş koşusuyla kazandı.
  const port = [600, null, 700];
  const balanced = [620, 900, 690];
  const paired = pairedWonMeans(port, balanced);
  assert.equal(paired.seeds, 2);
  assert.equal(paired.a, 650);
  assert.equal(paired.b, 655);
  // Hiç ortak zafer yoksa ortalama yok.
  assert.equal(pairedWonMeans([null, 600], [600, null]).seeds, 0);
  assert.ok(Number.isNaN(pairedWonMeans([null, 600], [600, null]).a));
});

test('türün içindeki yollar: ortalamalar yalnız bütün yolların kazandığı tohumlardan', () => {
  // Üçüncü yol 1. tohumu kaybetti: kıyas 0. ve 2. tohumdan.
  const { means, seeds } = commonWonMeans([
    [600, 900, 640],
    [620, 700, 660],
    [610, null, 650],
  ]);
  assert.equal(seeds, 2);
  assert.deepEqual(means, [620, 640, 630]);
  assert.equal(commonWonMeans([[600], [null]]).seeds, 0);
});

test('çoğunluk: koşuların yarıdan çoğu kazanılmış', () => {
  assert.equal(mostlyWon([600, null, 700]), true);
  assert.equal(mostlyWon([600, null, null]), false);
  assert.equal(mostlyWon([600, null, 700, null]), false);
  assert.equal(mostlyWon([]), false);
});

test('yol işliyor: tohumların çoğunda zafer, kazanılamayan koşu eşiği geçmiş (Tur 104: önündeki rakip kaçıyor)', () => {
  const won = (day: number) => ({ day, reachedDay: day - 10, lost: false });
  assert.equal(pathHolds([won(600), won(650), won(700)]), true);
  // Eşiği geçmiş, zaferi önündeki rakip almış: yol işliyor.
  assert.equal(pathHolds([won(600), { day: null, reachedDay: 700, lost: false }, won(700)]), true);
  // Eşiğe varmamış: yol işlemiyor.
  assert.equal(pathHolds([won(600), { day: null, reachedDay: null, lost: false }, won(700)]), false);
  // Şirketini kaybetmiş: eşiği geçmiş olsa da işlemiyor.
  assert.equal(pathHolds([won(600), { day: null, reachedDay: 500, lost: true }, won(700)]), false);
  // Kayıplar sayılıyor (Bugbot #128): tohumların çoğunda kazanmalı.
  assert.equal(pathHolds([won(600), { day: null, reachedDay: 700, lost: false }, { day: null, reachedDay: 720, lost: false }]), false);
});

test('ortanca: tek bir başa baş yarış türün kıyasını kaydırmıyor (Tur 100: liman kentinde turizm, sarsıntı 2)', () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.ok(Number.isNaN(median([])));
  // Liman kenti, altı yolun üç tohumu: turizmin 42. tohumu 575 yerine 1.327.
  const port = [640, 681, 625, 550, 609, 569, 607, 640, 583, 567, 657, 1327, 602, null, 619, 568, 632, 528];
  const balanced = [606, 686, 592, 549, 598, 551, 630, 639, 580, 552, 595, 575, 670, 658, 627, 560, 585, 548];
  const ratios = pairedWonRatios(port, balanced);
  // Kayıp koşu (enerji, 7. tohum) kıyasa girmiyor.
  assert.equal(ratios.length, 17);
  const mean = ratios.reduce((sum, r) => sum + r, 0) / ratios.length;
  assert.ok(mean > 1.06, `ortalama ×${mean.toFixed(3)}: tek koşu ±%6 bandını aşıyor`);
  assert.ok(Math.abs(median(ratios) - 1) < 0.03, `ortanca ×${median(ratios).toFixed(3)}`);
});

test('yolun ortancası: yalnız kazanılan koşulardan', () => {
  assert.equal(wonMedian([600, null, 700]), 650);
  assert.equal(wonMedian([567, 657, 1327]), 657);
  assert.ok(Number.isNaN(wonMedian([null, null])));
});
