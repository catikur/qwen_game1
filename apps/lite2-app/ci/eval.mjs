// Emülatördeki deneme paketinin sayfasında bir ifade çalıştırıp sonucunu
// yazıyor (Chrome'un hata ayıklama köprüsü; yayın paketinde kapalı).
// Kullanım: node apps/lite2-app/ci/eval.mjs <port> '<ifade>'
const [, , port, expression] = process.argv;
const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const page = pages.find((one) => one.type === 'page');
if (!page) throw new Error('açık sayfa yok');
const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((done, fail) => ((socket.onopen = done), (socket.onerror = () => fail(new Error('bağlanamadı')))));
socket.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
const { result, exceptionDetails } = await new Promise((done, fail) => {
  setTimeout(() => fail(new Error('yanıt yok')), 20_000);
  socket.onmessage = ({ data }) => ((data = JSON.parse(data)), data.id === 1 && done(data.result));
});
console.log(JSON.stringify(exceptionDetails ? { hata: exceptionDetails.exception?.description ?? exceptionDetails.text } : (result.value ?? null)));
process.exit(exceptionDetails ? 1 : 0);
