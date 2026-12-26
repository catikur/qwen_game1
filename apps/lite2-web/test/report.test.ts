/** Sorun bildir: hazır ileti oyuncunun dilinde, içinde sürüm, cihaz ve hesap kimliğinin yalnız başı; menüdeki bağlar. */
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server.edge';
import { lite2ModelId } from '@capital/lite2-model';
import { HelpLinks } from '../src/Help';
import { SUPPORT_EMAIL, platformLabel, reportMail } from '../src/report';
import { LANGS, TEXTS, setLang } from '../src/text';

const ACCOUNT = '0f3c9a1b-2d4e-4f5a-8b6c-7d8e9f0a1b2c';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7 Build/AP2A.240805.005; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36';
/** Chrome sürümü "10"da donduruyor. */
const FROZEN = 'Mozilla/5.0 (Linux; Android 10; K; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
/** iPad kendini Mac diye tanıtıyor. */
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15';

afterEach(() => setLang('tr'));

function decode(mail: string): { to: string; subject: string; body: string } {
  const match = /^mailto:([^?]+)\?subject=([^&]*)&body=([^&]*)$/.exec(mail);
  assert.ok(match, mail);
  return { to: match[1]!, subject: decodeURIComponent(match[2]!), body: decodeURIComponent(match[3]!) };
}

test('ileti üç dilde hazır; hesap kimliğinin yalnız ilk 8 hanesi', () => {
  assert.equal(SUPPORT_EMAIL, 'info@conforcus.com');
  for (const lang of LANGS) {
    const { report } = TEXTS[lang];
    const mail = reportMail({ version: '0.8.0', platform: 'Android 14 · app', account: ACCOUNT, lang });
    assert.ok(mail.includes('%0D%0A') && !/%0A(?<!%0D%0A)/.test(mail), 'satır sonu CRLF');
    const { to, subject, body } = decode(mail);
    assert.deepEqual([to, subject], [SUPPORT_EMAIL, report.subject]);
    assert.deepEqual(body.split('\r\n'), [report.prompt, '', '', '—', 'CapitalForge Lite 0.8.0 · Android 14 · app', `${report.lang}: ${lang} · ${report.account}: 0f3c9a1b · Model: ${lite2ModelId()}`]);
    assert.ok(decode(reportMail({ version: '0.8.0', platform: 'web', account: null, lang })).body.includes(`${report.account}: ${report.none} · `));
  }
});

test('cihaz: sistem ve sürümü; telefonun modeli ve tarayıcının kimliği yok', () => {
  const cases: [string, 'ios' | 'android' | null, Parameters<typeof platformLabel>[2], string][] = [
    [ANDROID, 'android', {}, 'Android 14 · app'],
    [ANDROID, null, {}, 'web · Android 14'],
    [FROZEN, 'android', {}, 'Android · app'],
    [FROZEN, null, { platformVersion: '15.0.0' }, 'web · Android 15'],
    ['Mozilla/5.0 (Linux; Android 8.1.0; Nexus 5X Build/OPM7) AppleWebKit/537.36 Chrome/90.0', null, {}, 'web · Android 8'],
    [IPHONE, null, {}, 'web · iOS 17.4'],
    [IPHONE, 'ios', {}, 'iOS 17.4 · app'],
    [IPAD, 'ios', { touchPoints: 5 }, 'iOS · app'],
    [IPAD, null, { touchPoints: 5 }, 'web · iPadOS (Safari 17.4)'],
    [IPAD, null, { touchPoints: 0 }, 'web · macOS'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0', null, {}, 'web · Windows'],
    ['Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) Chrome/131.0', null, {}, 'web · ChromeOS'],
    ['Mozilla/5.0 (X11; Linux x86_64) Firefox/133.0', null, {}, 'web · Linux'],
    ['', null, {}, 'web'],
  ];
  for (const [agent, shell, hints, label] of cases) assert.equal(platformLabel(agent, shell, hints), label);
});

test('menünün bağları: web\'de yanındaki sayfalar, pakette sitedekiler; oyuncunun dilinde açılıyor', () => {
  const links = (shell: 'ios' | null): string[] => [...renderToStaticMarkup(createElement(HelpLinks, { help: { version: '0.8.0', shell: shell && { platform: shell, version: async () => '0.8.0 (3)' } }, account: ACCOUNT })).matchAll(/href="([^"]+)"/g)].map((m) => m[1]!.replaceAll('&amp;', '&'));
  setLang('de');
  const [mail, support, privacy] = links(null);
  assert.equal(decode(mail!).subject, TEXTS.de.report.subject);
  assert.deepEqual([support, privacy], ['support.html#de', 'privacy.html#de']);
  assert.deepEqual(links('ios').slice(1), ['https://catikur.github.io/qwen_game1/lite/support.html#de', 'https://catikur.github.io/qwen_game1/lite/privacy.html#de']);
});
