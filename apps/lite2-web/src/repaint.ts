/**
 * Duran sayfanın son karesi Android'in WebView'ünde bazen ekrana gelmiyor: oyun açık, ekranda yalnız gökyüzü.
 * Emülatörde holdingle açılışların onda biri (Android 14, WebView 113), 16'da yirmi beşte biri; dokunmak da
 * kurtarmıyor, boyanan bir şeyin değişmesi kurtarıyor (PR #164: 0/312). Şehirde süren hareket bunu zaten yapıyor.
 * Çerçeve gövdenin dışında, ekranda görünmüyor. Ölçülen an 600 ms; öbür ikisi ağır telefon için.
 */
const AT = [600, 1500, 3000];
let timers: number[] = [];
let odd = false;

export function repaint(): void {
  timers.forEach((id) => clearTimeout(id));
  timers = AT.map((ms) =>
    window.setTimeout(() => {
      odd = !odd;
      document.body.style.outline = `1px solid ${odd ? '#8fd0ff' : '#90d0ff'}`;
    }, ms),
  );
}
