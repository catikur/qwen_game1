import { test } from 'node:test';
import assert from 'node:assert/strict';
import { commonWonMeans, mostlyWon, noneEarlier, pairedWonMeans, pathWins, rivalsLeftAt, type Outcome } from './claims';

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

test('her yol kazanıyor: açık bulgu olan yol da tohumlarının çoğunda kazanmalı (Bugbot #128: kayıpları hiç sayılmıyordu)', () => {
  assert.equal(pathWins([600, 650, 700], false), true);
  assert.equal(pathWins([600, null, 700], false), false);
  // Liman kentinin enerji yolu: bir kayıp açık bulgu, iki kayıp değil.
  assert.equal(pathWins([600, null, 700], true), true);
  assert.equal(pathWins([null, null, 700], true), false);
});
