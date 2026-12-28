import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CITY, SECONDS, selection, shardPlan } from '../../../tools/playtest-shards.mjs';

/**
 * Tarayıcı testinin parçaları (Tur 138). CI'da tam koşu birkaç makineye
 * bölünüyor; bölümün hiçbiri iki kez koşmuyor ve hiçbiri arada kaybolmuyor.
 */

const playtest = readFileSync('tools/playtest.mjs', 'utf8');
const workflow = readFileSync('.github/workflows/ci.yml', 'utf8');
/** Testin kendi sayfasını açan bölümleri, dosyadaki sırayla. */
const parts = [...playtest.matchAll(/^ {2}if \(part\('((?:[^'\\]|\\.)+)'\)\) \{$/gm)].map((match) => match[1]!.replace(/\\'/g, "'"));
/** CI'daki makine sayısı. */
const machines = Number(workflow.match(/--shard=\$\{\{ matrix\.shard \}\}\/(\d+)/g)?.map((text) => text.split('/').at(-1)).at(-1));

describe('Tarayıcı testinin parçaları', () => {
  test('tablo testteki bölümlerle birebir: yeni bölüm ve değişen ad kırmızı', () => {
    assert.ok(parts.length > 40, `${parts.length} bölüm okundu`);
    assert.equal(new Set(parts).size, parts.length, 'aynı adlı iki bölüm');
    assert.deepEqual(Object.keys(SECONDS), [CITY, ...parts]);
  });

  test('her makine sayısında her bölüm tam bir parçada', () => {
    for (const n of [1, 2, 3, 6, 9]) {
      const plan = shardPlan(n);
      assert.equal(plan.length, n);
      assert.deepEqual(plan.flat().sort(), Object.keys(SECONDS).sort(), `${n} makine`);
    }
  });

  test('CI: PR\'da ve ana dalda aynı tam koşu; matris bütün parçaları koşuyor, yük dengeli', () => {
    assert.ok(machines >= 2, `makine: ${machines}`);
    const matrix = workflow.match(/name: Tarayıcıda oynanış · [\s\S]*?shard: \[([\d, ]+)\]/)?.[1]?.split(', ').map(Number);
    assert.deepEqual(matrix, Array.from({ length: machines }, (_, index) => index + 1));
    assert.doesNotMatch(workflow, /playtest\.mjs.*--smoke/);
    const loads = shardPlan(machines).map((names) => names.reduce((sum, name) => sum + SECONDS[name]!, 0));
    const mean = loads.reduce((sum, load) => sum + load, 0) / machines;
    assert.ok(Math.max(...loads) <= mean * 1.2, loads.join(', '));
  });

  test('seçim: hepsi, parça, duman, adla süzgeç', () => {
    assert.deepEqual(selection([]), { names: new Set(Object.keys(SECONDS)), shard: null });
    assert.deepEqual(selection(['--shard=2/6']), { names: new Set(shardPlan(6)[1]), shard: { k: 2, n: 6 } });
    assert.deepEqual(selection(['--smoke']).names, new Set([CITY]));
    assert.deepEqual(selection(['mobil', 'Şehir kartı']).names, new Set(['Şehir kartı', 'Mobil']));
  });

  test('yanlış bağımsız değişken açık hata: "0 geçti" ile yeşil bitmiyor', () => {
    for (const wrong of ['--shard=7/6', '--shard=0/6', '--shard=2', '--shard=', '--shrad=1/6']) assert.throws(() => selection([wrong]), /Kullanım/, wrong);
    assert.throws(() => selection(['böyle bir bölüm yok']), /eşleşen bölüm yok/);
    // Adlardan biri yanlış yazılmışsa öbürü koşup yeşil bitmesin.
    assert.throws(() => selection(['Şehir kartı', 'Lonca yok']), /"Lonca yok" ile eşleşen bölüm yok/);
  });
});
