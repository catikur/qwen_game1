// GEÇİCİ: sayfayı önüne bir betik koyarak yeniden açıyor, çizimin içeriğini ve sayfanın kendi görüntüsünü yazıyor.
import { writeFileSync } from 'node:fs';
const [, , port, before, after, file] = process.argv;
const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((one) => one.type === 'page');
const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((done, fail) => ((socket.onopen = done), (socket.onerror = fail)));
let n = 0;
const wait = new Map();
let ready;
const opened = new Promise((done) => (ready = done));
socket.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) wait.get(m.id)?.(m.result ?? m.error);
  if (m.method === 'Runtime.consoleAPICalled') {
    const text = m.params.args.map((a) => a.value ?? a.description).join(' ');
    if (/lite2:hazır/.test(text)) ready();
    if (['error', 'warning'].includes(m.params.type)) console.log('  konsol', text.slice(0, 300));
  }
  if (m.method === 'Log.entryAdded') console.log('  günlük', m.params.entry.text.slice(0, 300));
};
const call = (method, params = {}) => new Promise((done) => (wait.set(++n, done), socket.send(JSON.stringify({ id: n, method, params })), setTimeout(() => done({ zaman: method }), 25_000)));
const js = async (expression) => (await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
for (const one of ['Page', 'Runtime', 'Log']) await call(`${one}.enable`);
await call('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.clear();${before}` });
await call('Page.reload');
await Promise.race([opened, sleep(40_000)]);
await sleep(3000);
if (after) console.log('  sonra', await js(after));
await sleep(6000);
const drawn = `new Promise((done) => { dispatchEvent(new Event('resize')); requestAnimationFrame(() => { const c = document.querySelector('canvas'); const p = Object.assign(document.createElement('canvas'), { width: 60, height: 120 }).getContext('2d'); p.drawImage(c, 0, 0, 60, 120); const d = p.getImageData(0, 0, 60, 120).data; let full = 0, green = 0; for (let i = 0; i < d.length; i += 4) { full += d[i + 3] > 200; green += d[i + 1] > d[i] + 15 && d[i + 1] > d[i + 2] + 40; } done(JSON.stringify({ dolu: full / 7200, cimen: green / 7200, tuval: [c.width, c.height] })); }); })`;
console.log('  çizimin içi', await js(drawn));
const shot = await call('Page.captureScreenshot', { format: 'png' });
if (shot.data) writeFileSync(file, Buffer.from(shot.data, 'base64'));
else console.log('  sayfa görüntüsü yok', JSON.stringify(shot).slice(0, 200));
await sleep(3000);
process.exit(0);
