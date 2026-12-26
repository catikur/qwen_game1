/** Lig ekranı: her durumun yazısı ve düğmesi, hataların metni, sekmenin ve haktaki menünün kuralları. Gerçek sunucu koduyla. */
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement, type FunctionComponent } from 'react';
import { renderToStaticMarkup } from 'react-dom/server.edge';
import { CHAINS, HELP_IDS, HOLDING, LITE2_MODEL, OPENING_IDS, WEEK, cityOf, newHolding, weekCity, type Holding } from '@capital/lite2-model';
import { LEAGUE } from '../../../packages/lite-model/src/league';
import { HoldingPage, Invest } from '../src/Holding';
import { Fail, type FailKind } from '../src/league/api';
import { Account, Bring } from '../src/league/Account';
import { Page } from '../src/league/League';
import { RunSale } from '../src/league/RunSale';
import { NAME, failText, leagueView, saleView, shown, type Me, type View } from '../src/league/view';
import type { League as Table, State } from '../src/league/sync';
import { Menu } from '../src/Sheets';
import { count, money, until, tr } from '../src/text';
import { HOUR } from './fake';
import { DAY, Device, NOW, Net, at } from './server';

const T = tr.league;
const html = <P extends object>(part: FunctionComponent<P>, props: P): string => renderToStaticMarkup(createElement(part, props));
const read = (markup: string): string => markup.replace(/<svg.*?<\/svg>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
/** Yazıdaki bölünmeyen boşluk, `read` gibi düz. */
const flat = (text: string): string => text.replace(/\s/g, ' ');
const nothing = (): void => undefined;
const page = (a: Device, now = a.now): string => html(Page, { sync: a.sync, session: a.session, clock: () => now, say: nothing, sound: nothing, onAsk: nothing });
const kit = (a: Device) => ({ sync: a.sync, Page, Sale: RunSale, Bring: () => null });
const desk = (a: Device, league: ReturnType<typeof kit> | null, inCity = false): string =>
  html(HoldingPage, { session: a.session, faces: new Map(), inCity, league, door: null, onClose: nothing, onMenu: nothing, onNew: nothing, sound: nothing, say: nothing, onStale: nothing });

const table: Table = { week: '2027-W01', endsAt: NOW + 4 * DAY, dayEndsAt: NOW + 12 * HOUR, division: 1, promote: 5, demote: 5, group: [], best: null, used: 0, today: 'free' };
const calm: State = { busy: false, trouble: null, league: table, leagues: [], stars: null, result: null, lost: null };
const me: Me = { sold: 3, name: 'Atilla', run: null, over: false };
const run = { week: '2027-W01', day: '2027-01-06', ends: NOW + 12 * HOUR, moves: [], sent: false };
const view = (state: Partial<State> = {}, who: Partial<Me> = {}, now = NOW): View => leagueView({ ...calm, ...state }, { ...me, ...who }, now);

describe('sayfanın durumu', () => {
  test('üç satıştan önce kilitli; kaç şehir kaldığını söylüyor', () => {
    for (const [sold, left] of [[0, 3], [1, 2], [2, 1]] as const) {
      const { stage, lines, button } = view({ league: null, trouble: 'offline' }, { sold, name: '' });
      assert.deepEqual([stage, lines, button], ['locked', [T.locked, T.lockedLeft(left)], null]);
    }
    assert.equal(T.locked, 'Lig, üçüncü şehrini satınca açılır.');
    assert.equal(WEEK.unlock, 3);
  });

  test('ad: verilmeden oynanmıyor', () => {
    const { stage, lines, button } = view({ league: null }, { name: '' });
    assert.deepEqual([stage, lines, button], ['name', [T.same, T.once], null]);
  });

  test('hazır: kurallar yazıyor; başka cihazda başlanmış hak da söyleniyor', () => {
    assert.deepEqual(view(), { stage: 'ready', lines: [T.same, T.once], button: 'play', card: true });
    assert.deepEqual(view({ league: { ...table, today: 'open' } }).lines, [T.elsewhere, T.once]);
    assert.equal(T.same, 'Herkes aynı şehri oynuyor: aynı arazi, aynı kartlar, aynı haberler.');
    assert.equal(T.once, 'Günde bir hakkın var. En iyi satışın sayılır.');
  });

  test('sürüyor: ne zamana kadar olduğu yazıyor, ağ olmasa da devam ediliyor', () => {
    for (const trouble of [null, 'offline', 'server', 'client'] as const) {
      const { stage, lines, button } = view({ trouble, league: null }, { run });
      assert.deepEqual([stage, lines, button], ['playing', [T.runs(until(run.ends, NOW))], 'resume']);
    }
  });

  test('biten hak gönderiliyor ya da gönderilemedi: ne kadar vakti olduğu, sürüm farkı', () => {
    const over = { run, over: true };
    assert.deepEqual(view({ busy: true }, over), { stage: 'unsent', lines: [T.sending], button: null, card: false });
    for (const [trouble, line, button] of [
      ['offline', T.unsent(until(run.ends, NOW)), 'retry'],
      ['client', T.client, 'reload'],
      ['server', T.server, 'retry'],
    ] as const) {
      assert.deepEqual(view({ trouble }, over), { stage: 'unsent', lines: [line], button, card: false });
      assert.deepEqual(saleView({ ...calm, trouble }, run, NOW), { lines: [line], button });
    }
    assert.deepEqual(saleView({ ...calm, busy: true }, run, NOW), { lines: [T.sending], button: null });
    // Gün bitti: "vaktin var" demiyor.
    assert.deepEqual(saleView({ ...calm, trouble: 'offline' }, run, run.ends), { lines: [T.late], button: 'retry' });
  });

  test('bugünkü bitti: yenisine kaç saat kaldığı', () => {
    const done = { league: { ...table, today: 'done' as const } };
    assert.deepEqual(view(done), { stage: 'done', lines: [T.done(12)], button: null, card: true });
    assert.deepEqual(view(done, { run: { ...run, sent: true }, over: true }).stage, 'done');
    assert.deepEqual(view(done, {}, NOW + 11.5 * HOUR).lines, [T.done(1)]);
    // Gün, sayfa açıkken döndü: tablo yenilenene kadar hak yeniden var.
    assert.equal(view(done, {}, NOW + 12 * HOUR).stage, 'ready');
  });

  test('bağlantı yok, sunucu eski, oyun eski; ilk yükleme', () => {
    assert.deepEqual(view({ league: null, busy: true }), { stage: 'wait', lines: [T.loading], button: null, card: false });
    assert.deepEqual(view({ league: null, trouble: 'offline' }), { stage: 'offline', lines: [T.offline], button: 'retry', card: false });
    assert.deepEqual(view({ league: null }), { stage: 'offline', lines: [T.offline], button: 'retry', card: false });
    assert.deepEqual(view({ league: null, trouble: 'server' }), { stage: 'server', lines: [T.server], button: 'retry', card: false });
    assert.deepEqual(view({ trouble: 'client' }), { stage: 'client', lines: [T.client], button: 'reload', card: false });
    assert.equal(T.server, 'Lig sunucusu güncelleniyor. Oynadıkların cihazında duruyor.');
    assert.equal(T.client, 'Oyunun yeni sürümü hazır. Sayfayı yenile.');
    // Tablo daha önce geldiyse duruyor, üstünde bağlantının olmadığı yazıyor.
    assert.deepEqual(view({ trouble: 'offline' }), { stage: 'offline', lines: [T.offline], button: 'retry', card: true });
  });

  test('bırakılan hak: nedeni en üstte', () => {
    for (const lost of ['day', 'used', 'moves', 'account'] as const) assert.equal(view({ lost }).lines[0], T.lost[lost]);
    assert.equal(T.lost.day, 'Gün bitti, bu hak yandı. Yeni hakkın hazır.');
    assert.equal(T.lost.account, 'Hesabın silinmiş, bugünkü hakkın onunla gitti. Şehirlerin bu cihazda duruyor.');
    assert.equal(view({ lost: 'day', league: null, trouble: 'offline' }).lines[0], T.lost.day);
  });

  test('saat: yanındaki ek saatin okunuşuyla, geceyi ve yarını ayırıyor', () => {
    const day = (h: number, m = 0, d = 6): number => new Date(2027, 0, d, h, m).getTime();
    const noon = day(14);
    for (const [h, text] of [[17, '17:00’ye'], [18, '18:00’e'], [20, '20:00’ye'], [16, '16:00’ya'], [19, '19:00’a'], [22, '22:00’ye'], [21, '21:00’e'], [23, '23:00’e'], [15, '15:00’e']] as const) assert.equal(until(day(h), noon), `bugün ${text}`);
    assert.equal(until(day(3, 0, 7), noon), 'bu gece 03:00’e');
    assert.equal(until(day(3), day(1)), 'bu gece 03:00’e');
    assert.equal(until(day(0, 0, 7), noon), 'bu gece 00:00’a');
    assert.equal(until(day(10, 0, 7), noon), 'yarın 10:00’a');
    assert.deepEqual([until(day(5, 30, 7), noon), until(day(20, 45), noon), until(day(9, 0, 7), noon)], ['bu gece 05:30’a', 'bugün 20:45’e', 'yarın 09:00’a']);
    assert.equal(T.unsent('bu gece 03:00’e'), 'Sonucun gönderilemedi. Bağlanınca gider; bu gece 03:00’e kadar vaktin var.');
    assert.equal(T.runs('bu gece 03:00’e'), 'Hakkın bu gece 03:00’e kadar sürer.');
  });

  test('kalabalık tablo: baştakiler ve oyuncunun çevresi, arada boşluk', () => {
    const rows = (n: number, mine: number) => Array.from({ length: n }, (_, i) => ({ rank: i + 1, me: i + 1 === mine }));
    const ranks = (n: number, mine: number): (number | null)[] => shown(rows(n, mine)).map((row) => row && row.rank);
    assert.deepEqual(ranks(8, 8), [1, 2, 3, 4, 5, 6, 7, 8]);
    assert.deepEqual(ranks(30, 20), [1, 2, 3, 4, 5, null, 19, 20, 21, null]);
    assert.deepEqual(ranks(30, 30), [1, 2, 3, 4, 5, null, 29, 30]);
    assert.deepEqual(ranks(30, 2), [1, 2, 3, 4, 5, null]);
    assert.deepEqual(ranks(30, 7), [1, 2, 3, 4, 5, 6, 7, 8, null]);
    assert.deepEqual(ranks(30, 0), [1, 2, 3, 4, 5, null], 'grupta olmayan');
  });
});

describe('hatalar', () => {
  test('oyuncunun görebileceği her kodun kendi metni var; sunucunun yeni kodu burada karar istiyor', () => {
    const own = ['name', 'name-blocked', 'code', 'full', 'limit', 'used', 'locked', 'unnamed', 'save', 'moves', 'day', 'run'];
    const texts = own.map((code) => failText(new Fail('refused', code)));
    assert.ok(texts.every((text) => text !== T.fail.other && /[.!]$/.test(text)), texts.join('\n'));
    const kinds: FailKind[] = ['offline', 'client', 'server', 'auth', 'busy'];
    for (const kind of kinds) assert.notEqual(failText(new Fail(kind, 'x')), T.fail.other, kind);
    assert.equal(failText(new Fail('refused', 'body')), T.fail.other);
    // İstemcinin yanlış kurduğu istek ya da kendiliğinden çözülen: oyuncunun yapacağı bir şey yok.
    const silent = ['body', 'batch', 'ops', 'draft', 'now', 'start', 'platform', 'model', 'auth', 'route', 'origin', 'closed', 'busy', 'slow', 'week', 'challenge', 'attest', 'assertion', 'attest-key', 'turnstile'];
    const source = ['accounts', 'city', 'http'].map((file) => readFileSync(`packages/lite-league/src/${file}.ts`, 'utf8')).join('\n');
    const codes = new Set([...source.matchAll(/HttpError\(\d+, '([\w-]+)'/g)].map((m) => m[1]!));
    assert.ok(codes.size > 15);
    for (const code of codes) assert.ok(own.includes(code) || silent.includes(code), `yeni kod: ${code}`);
  });

  test('ad kuralı sunucununki', () => {
    assert.deepEqual([NAME.min, NAME.max], [LEAGUE.nameMin, LEAGUE.nameMax]);
    assert.ok(T.fail.refused.name.includes(String(NAME.min)) && T.fail.refused.name.includes(String(NAME.max)));
  });
});

describe('Lig sekmesi', () => {
  test('hazır, sürüyor, bitti: şehrin kartı, düğmeler, grup', async () => {
    const net = new Net();
    const a = await Device.player(net);
    await a.sync.boards();
    const ready = page(a);
    const text = read(ready);
    const setup = weekCity('2027-W01');
    const city = cityOf(setup);
    assert.ok(/data-run="play"/.test(ready) && text.includes(T.play), text);
    for (const part of [
      tr.city[city.name]!, tr.days(city.days), tr.rival[city.rival].name, tr.rival[city.rival].note,
      ...city.rules.flatMap((id) => [tr.rule[id].name, tr.rule[id].note]),
      ...setup.masters.flatMap((id) => [tr.master[id].name, tr.master[id].note]),
      ...city.families.flatMap((id) => [tr.family[id], ...CHAINS[id].map((k) => tr.building[k].name)]),
      ...city.specials.flatMap((id) => [tr.building[id].name, tr.building[id].note]),
      T.division[0], T.weekLeft(5), T.noGroup, T.noLeagues,
    ]) assert.ok(text.includes(part), part);

    await a.sync.begin();
    assert.ok(/data-run="resume"/.test(page(a)));
    a.idle();
    await a.sync.finish();
    const done = page(a);
    const { result, league } = a.sync.state;
    assert.ok(!/data-run=/.test(done), done);
    for (const part of [T.done(12), 'Atilla', money(result!.value), T.best(money(result!.value))]) assert.ok(read(done).includes(flat(part)), part);
    assert.equal(league!.group.length, 1);

    const sale = html(RunSale, { sync: a.sync, session: a.session, clock: () => NOW, onLeave: nothing, sound: nothing });
    for (const part of [tr.sold(tr.city[city.name]!), money(result!.value), T.record, T.rank(1), count(WEEK.prize), T.back]) assert.ok(read(sale).includes(flat(part)), `${part}: ${read(sale)}`);
  });

  test('adsız: yalnız ad soruluyor; kilitli: hesap yine açılabiliyor; özel ligler ad verince', async () => {
    const net = new Net();
    const a = new Device(net).cities(2);
    await a.wait();
    const locked = page(a);
    assert.ok(read(locked).includes(T.locked) && read(locked).includes(T.account) && !/data-form="(name|create|enter)"/.test(locked), read(locked));
    assert.ok(/data-form="claim"/.test(locked), 'öbür cihazdaki oyun buradan da geliyor');
    a.city();
    await a.wait();
    const unnamed = page(a);
    assert.ok(/data-form="name"/.test(unnamed) && !/data-form="create"/.test(unnamed) && !/data-run=/.test(unnamed));
    await a.sync.rename('Atilla');
    await a.sync.create('Mahalle');
    const named = page(a);
    const { code } = a.sync.state.leagues![0]!;
    assert.ok(/data-form="create"/.test(named) && /data-form="enter"/.test(named) && read(named).includes(code) && read(named).includes('Mahalle'));
  });

  test('sekme yalnız lig varken; lig kapalıyken dört sekme', () => {
    const net = new Net();
    const a = new Device(net).cities(1);
    const tabs = (markup: string): string[] => [...markup.matchAll(/data-tab="(\w+)"/g)].map((m) => m[1]!);
    assert.deepEqual(tabs(desk(a, null)), ['next', 'atlas', 'invest', 'masters']);
    assert.deepEqual(tabs(desk(a, kit(a))), ['next', 'atlas', 'invest', 'masters', 'league']);
    assert.deepEqual(tabs(desk(a, kit(a), true)), ['atlas', 'invest', 'masters', 'league']);
    assert.ok(!desk(a, null).includes(tr.tabs.league));
  });

  test('haktaki menü: baştan başlamak ve atlamak yok, lige dönülüyor', async () => {
    const net = new Net();
    const a = await Device.player(net);
    const menu = (league: boolean): string => read(html(Menu, { session: a.session, help: null, onClose: nothing, onSet: nothing, onAsk: nothing, onHolding: nothing, onBring: league ? nothing : undefined }));
    a.session.open(a.session.offers()[0]!);
    assert.ok(menu(true).includes(tr.restart) && menu(true).includes(tr.toHolding) && !menu(true).includes(T.back) && !menu(true).includes(T.bring));
    await a.sync.begin();
    const text = menu(true);
    assert.ok(text.includes(T.back) && text.includes(T.title) && !text.includes(tr.restart) && !text.includes(tr.skip) && !text.includes(tr.toHolding), text);
    // Hiç satışı olmayan cihaz: öbür cihazdaki oyun menüden getiriliyor, yalnız lig varken.
    const fresh = new Device(net);
    const first = (league: boolean): string => read(html(Menu, { session: fresh.session, help: null, onClose: nothing, onSet: nothing, onAsk: nothing, onHolding: nothing, onBring: league ? nothing : undefined }));
    assert.deepEqual([first(true).includes(T.bring), first(false).includes(T.bring)], [true, false]);
  });

  test('hesabın kimliği ve silinmesi: ligde de, eski oyundan gelip daha satmamış oyuncunun menüsünde de', async () => {
    const net = new Net();
    const a = await Device.player(net);
    const id = a.sync.api.account!.id;
    const part = read(html(Account, { sync: a.sync, session: a.session, doing: { at: null, bad: null, act: nothing } as never, say: nothing, onAsk: nothing }));
    assert.ok(part.includes(T.id(id.slice(0, 8))) && !part.includes(id) && part.includes(T.erase), part);

    const fresh = new Device(net);
    const menu = (): string => read(html(Menu, { session: fresh.session, help: null, onClose: nothing, onSet: nothing, onAsk: nothing, onHolding: nothing, onBring: nothing }));
    const bring = (): string => read(html(Bring, { sync: fresh.sync, session: fresh.session, say: nothing, onAsk: nothing, onClose: nothing }));
    assert.ok(menu().includes(T.bring) && !menu().includes(T.account) && !bring().includes(T.erase) && bring().includes(T.claimLabel));
    fresh.sync.api.keep({ ...a.sync.api.account! });
    fresh.session.join(id, true);
    assert.equal(fresh.session.sold.length, 0);
    assert.ok(menu().includes(T.account) && !menu().includes(T.bring), menu());
    assert.ok(bring().includes(T.account) && bring().includes(T.claimLabel) && bring().includes(T.id(id.slice(0, 8))) && bring().includes(T.erase), bring());
  });

  test('sayfa açıkken bağlantı geri gelince tablo kendiliğinden doluyor', async () => {
    const net = new Net();
    const a = await Device.player(net);
    a.reload();
    net.down = true;
    await a.sync.refresh();
    assert.equal(a.sync.state.league, null);
    net.down = false;
    await a.wait();
    assert.equal(a.sync.state.league?.week, '2027-W01');
    const asked = net.count('GET /v2/league');
    at(net, NOW + HOUR, a);
    a.city();
    await a.wait();
    assert.equal(net.count('GET /v2/league'), asked, 'istenmeyince sorulmuyor');
  });
});

test('yatırım: yardımlar yalnız bütün yollar açılınca; parası yeten alıyor, bekleyen varken alınmıyor', () => {
  const look = (over: Partial<Holding>): string => html(Invest, { h: { ...newHolding(0), ...over }, inCity: false, faces: new Map(), onOpen: nothing, onHelp: nothing });
  const rows = (markup: string): string[] => markup.split(/(?=<div class="choice row)/).filter((part) => part.includes('data-help='));
  assert.equal(rows(look({ capital: 99_999, opened: OPENING_IDS.slice(1) })).length, 0);
  const all = { opened: [...OPENING_IDS] };
  const rich = rows(look({ ...all, capital: HOLDING.help }));
  assert.equal(rich.length, HELP_IDS.length);
  for (const [n, id] of HELP_IDS.entries()) assert.ok(rich[n]!.includes('<button') && read(rich[n]!).includes(tr.help[id]) && read(rich[n]!).includes(count(HOLDING.help)), id);
  const poor = rows(look({ ...all, capital: HOLDING.help - 1 }));
  assert.ok(poor.every((row) => !row.includes('<button') && read(row).includes(tr.missing(1))));
  const waiting = rows(look({ ...all, capital: 99_999, help: 'tip' }));
  assert.ok(waiting.every((row) => !row.includes('<button')));
  assert.deepEqual(waiting.filter((row) => read(row).includes(tr.helpBought)).length, 1);
});

test('modelin izi bu ekranla da aynı', () => assert.equal(`${LITE2_MODEL.version}.${LITE2_MODEL.fingerprint}`, '1.048c9208f8878fea'));
