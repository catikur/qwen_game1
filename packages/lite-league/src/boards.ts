/**
 * Haftalık ligin tabloları: 30 kişilik gruplar, bölüm geçişi, özel ligler ve
 * yıldızlar. Bugünkü Lite ile Lite 2 aynı kuralları (`LEAGUE`) ayrı tablolarda
 * çalıştırıyor (Tur 128'de `app.ts`'ten ayrıldı); oyuncunun bölümü ortak.
 */
import { DIVISION_KEYS, LEAGUE, divisionMoves, weekId, weekStart } from '../../lite-model/src/index';
import type { Player } from './accounts';
import type { Db, Statement } from './db';

const WEEK_MS = 7 * 86_400_000;

/** Bir oyunun ligi: tabloları ve eşit puanda önce gelen (`r`: puan satırı; gerisi ortak sıra). */
export interface Board {
  groups: 'groups' | 'city_groups';
  scores: 'reports' | 'city_scores';
  rollovers: 'rollovers' | 'city_rollovers';
  stars: 'profiles' | 'city_holdings';
  tie: string;
}
export const LITE: Board = { groups: 'groups', scores: 'reports', rollovers: 'rollovers', stars: 'profiles', tie: '' };
/** Lite 2: eşit değerde önce yapan önde (hiç yapmayan en sonda). */
export const CITY: Board = { groups: 'city_groups', scores: 'city_scores', rollovers: 'city_rollovers', stars: 'city_holdings', tie: 'COALESCE(r.at, 9e15) ASC, ' };

// ------------------------------------------------------------ yıldızlar

/** Holding yıldızı tablosu: bütün platformlar, dünya ilk 50 ve özel lig arkadaşları. */
export async function starsBoard(db: Db, board: Board, me: Player) {
  const top = await db.all<{ id: string; name: string; stars: number; platform: string | null }>(
    `SELECT p.id AS id, p.name AS name, s.stars AS stars, f.platform AS platform
       FROM ${board.stars} s JOIN players p ON p.id = s.player_id
       LEFT JOIN profiles f ON f.player_id = p.id
      WHERE p.name <> ''
      ORDER BY s.stars DESC, p.created_at ASC, p.id ASC
      LIMIT 50`,
  );
  const mine = await db.first<{ stars: number; platform: string | null }>(
    `SELECT s.stars AS stars, f.platform AS platform FROM ${board.stars} s LEFT JOIN profiles f ON f.player_id = s.player_id WHERE s.player_id = ?`,
    me.id,
  );
  const stars = mine?.stars ?? 0;
  // Sıram: listedeki sırayla aynı (eşit yıldızda önce katılan, sonra kimlik).
  const above = await db.first<{ n: number }>(
    `SELECT COUNT(*) AS n FROM ${board.stars} s JOIN players p ON p.id = s.player_id
      WHERE p.name <> '' AND p.id <> ?
        AND (s.stars > ? OR (s.stars = ? AND (p.created_at < ? OR (p.created_at = ? AND p.id < ?))))`,
    me.id,
    stars,
    stars,
    me.created_at,
    me.created_at,
    me.id,
  );
  const friends = await db.all<{ id: string; name: string; stars: number | null; platform: string | null }>(
    `SELECT DISTINCT p.id AS id, p.name AS name, s.stars AS stars, f.platform AS platform
       FROM league_members a
       JOIN league_members b ON b.code = a.code
       JOIN players p ON p.id = b.player_id
       LEFT JOIN ${board.stars} s ON s.player_id = p.id
       LEFT JOIN profiles f ON f.player_id = p.id
      WHERE a.player_id = ? AND p.name <> ''
      ORDER BY COALESCE(s.stars, 0) DESC, p.created_at ASC
      LIMIT 100`,
    me.id,
  );
  const row = (r: { id: string; name: string; stars: number | null; platform: string | null }, index: number) => ({
    rank: index + 1,
    name: r.name,
    stars: r.stars ?? 0,
    platform: r.platform ?? 'ios',
    me: r.id === me.id,
  });
  return {
    top: top.map(row),
    me: { rank: me.name === '' ? null : (above?.n ?? 0) + 1, stars, platform: mine?.platform ?? 'ios' },
    friends: friends.map(row),
  };
}

// ------------------------------------------------------------ haftalık gruplar

/** Bu haftanın grubuna yerleş: bölümündeki ilk dolmamış grup, yoksa yenisi. */
export async function joinGroup(db: Db, board: Board, me: Player, week: string): Promise<void> {
  if (me.name === '') return;
  if (await db.first(`SELECT 1 AS x FROM ${board.groups} WHERE week = ? AND player_id = ?`, week, me.id)) return;
  // Grup seçimi ve yerleşme tek ifadede: aynı anda katılanlar aynı boş yeri görüp grubu taşırmasın.
  // Hesap bu arada silindiyse yer tutmuyor (`deleteAccount`).
  await db.run(
    `INSERT OR IGNORE INTO ${board.groups} (week, player_id, division, group_no)
     SELECT ?, ?, ?, COALESCE(
       (SELECT group_no FROM ${board.groups} WHERE week = ? AND division = ? GROUP BY group_no HAVING COUNT(*) < ? ORDER BY group_no LIMIT 1),
       (SELECT COALESCE(MAX(group_no), -1) + 1 FROM ${board.groups} WHERE week = ? AND division = ?))
      WHERE EXISTS (SELECT 1 FROM players WHERE id = ?)`,
    week,
    me.id,
    me.division,
    week,
    me.division,
    LEAGUE.groupSize,
    week,
    me.division,
    me.id,
  );
}

interface Row {
  rank: number;
  name: string;
  score: number;
  me: boolean;
}

export async function groupRows(db: Db, board: Board, week: string, division: number, groupNo: number): Promise<Array<{ id: string; name: string; score: number; platform: string | null }>> {
  return db.all(
    `SELECT p.id AS id, p.name AS name, COALESCE(r.score, 0) AS score, f.platform AS platform
       FROM ${board.groups} g JOIN players p ON p.id = g.player_id
       LEFT JOIN ${board.scores} r ON r.player_id = g.player_id AND r.week = g.week
       LEFT JOIN profiles f ON f.player_id = g.player_id
      WHERE g.week = ? AND g.division = ? AND g.group_no = ?
      ORDER BY score DESC, ${board.tie}p.created_at ASC, p.id ASC`,
    week,
    division,
    groupNo,
  );
}

/**
 * Hafta dönümünün bütün bölüm değişiklikleri tek ifadede: her grup kendi
 * içinde sıralanıyor (`groupRows` ile aynı sıra), kurallar `divisionMoves`
 * ile aynı. Oyuncu sayısı ne olursa olsun tek sorgu (D1 ücretsiz katmanında
 * istek başına en çok 50 sorgu; toplu yazımdaki her ifade de sayılıyor).
 * Değerler: hafta, çıkan, en üst bölüm, inme için en küçük grup, inen.
 */
const rolloverMoves = (board: Board): string => `
  WITH ranked AS (
    SELECT g.player_id AS player_id, g.division AS division, COALESCE(r.score, 0) AS score,
           ROW_NUMBER() OVER (
             PARTITION BY g.division, g.group_no
             ORDER BY COALESCE(r.score, 0) DESC, ${board.tie}p.created_at ASC, p.id ASC
           ) - 1 AS rank,
           COUNT(*) OVER (PARTITION BY g.division, g.group_no) AS size
      FROM ${board.groups} g
      JOIN players p ON p.id = g.player_id
      LEFT JOIN ${board.scores} r ON r.player_id = g.player_id AND r.week = g.week
     WHERE g.week = ?
  ),
  moves AS (
    SELECT player_id,
           CASE
             WHEN rank < ? AND score > 0 AND division < ? THEN division + 1
             WHEN size >= ? AND rank >= size - ? AND division > 0 THEN division - 1
             ELSE division
           END AS target,
           division
      FROM ranked
  )
  UPDATE players
     SET division = (SELECT target FROM moves WHERE moves.player_id = players.id)
   WHERE id IN (SELECT player_id FROM moves WHERE target <> division)`;

export async function standings(db: Db, board: Board, me: Player, now: number) {
  const week = weekId(now);
  const endsAt = weekStart(week) + WEEK_MS;
  const mine = await db.first<{ division: number; group_no: number }>(`SELECT division, group_no FROM ${board.groups} WHERE week = ? AND player_id = ?`, week, me.id);
  const division = mine?.division ?? me.division;
  const base = { week, endsAt, division, divisionKey: DIVISION_KEYS[division], promote: LEAGUE.promote, demote: LEAGUE.demote, name: me.name };
  if (!mine) return { ...base, group: [] as Array<Row & { move: number; platform: string }> };
  const rows = await groupRows(db, board, week, mine.division, mine.group_no);
  const moves = divisionMoves(
    rows.map((row) => row.score),
    mine.division,
  );
  return {
    ...base,
    group: rows.map((row, index) => ({
      rank: index + 1,
      name: row.name,
      score: row.score,
      me: row.id === me.id,
      move: moves[index] ?? 0,
      platform: row.platform ?? 'ios',
    })),
  };
}

/** Geçen haftanın bölüm değişimi; hafta başına bir kez (tablo satırıyla kilitli). `moves` değilse yalnız işareti. */
export async function turnWeek(db: Db, board: Board, now: number, moves = true): Promise<boolean> {
  const previous = weekId(weekStart(weekId(now)) - 1);
  if (await db.first(`SELECT 1 AS x FROM ${board.rollovers} WHERE week = ?`, previous)) return false;
  // İşaret ve bütün bölüm değişiklikleri tek işlemde, iki ifadede. Yarıda kalırsa hiçbiri
  // yazılmıyor ve sonraki istek baştan deniyor; aynı anda iki istek gelirse işareti ikinci
  // kez yazamayan (birincil anahtar) bütün işlemiyle geri alınıyor. Geçen haftanın grupları
  // artık değişmiyor (gönderim yalnızca bu haftaya).
  const change: Statement = [rolloverMoves(board), previous, LEAGUE.promote, LEAGUE.divisions - 1, LEAGUE.minGroupForDemotion, LEAGUE.demote];
  try {
    await db.batch([
      [`INSERT INTO ${board.rollovers} (week, at) VALUES (?, ?)`, previous, now],
      ...(moves ? [change] : []),
    ]);
  } catch (error) {
    if (await db.first(`SELECT 1 AS x FROM ${board.rollovers} WHERE week = ?`, previous)) return false;
    throw error;
  }
  return true;
}

// ------------------------------------------------------------ özel ligler

/** Oyuncunun özel ligleri; üyelik iki oyunda ortak, puanlar bu oyununki. */
export async function myLeagues(db: Db, board: Board, me: Player, now: number) {
  const week = weekId(now);
  const leagues = await db.all<{ code: string; name: string }>(
    'SELECT l.code AS code, l.name AS name FROM league_members m JOIN leagues l ON l.code = m.code WHERE m.player_id = ? ORDER BY m.joined_at',
    me.id,
  );
  const result: Array<{ code: string; name: string; members: Array<Row & { platform: string }> }> = [];
  for (const league of leagues) {
    const rows = await db.all<{ id: string; name: string; score: number; platform: string | null }>(
      `SELECT p.id AS id, p.name AS name, COALESCE(r.score, 0) AS score, f.platform AS platform
         FROM league_members m JOIN players p ON p.id = m.player_id
         LEFT JOIN ${board.scores} r ON r.player_id = m.player_id AND r.week = ?
         LEFT JOIN profiles f ON f.player_id = m.player_id
        WHERE m.code = ?
        ORDER BY score DESC, ${board.tie}m.joined_at ASC`,
      week,
      league.code,
    );
    result.push({
      ...league,
      members: rows.map((row, index) => ({ rank: index + 1, name: row.name, score: row.score, me: row.id === me.id, platform: row.platform ?? 'ios' })),
    });
  }
  return { week, leagues: result };
}
