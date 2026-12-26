// Ekran görüntüsünde oyuncunun gördüğü: çizilmiş şehir (çimen), altta kart
// paneli ve gündüz ışığı. Yavaş ekran kartında sayfa "hazır" dedikten sonra da sahne birkaç
// saniye boş kalabiliyor; konsoldaki işaret bunu göstermiyor.
// Kullanım: node apps/lite2-app/ci/scene.mjs <kare.png> [sayfa] (üçü de varsa 0;
// "sayfa": şehri örten tam ekran sayfa, yalnız alttaki açık renkli panele bakılıyor)
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

/** 8 ya da 16 bitlik RGB(A) PNG'nin noktaları: `at(x, y)` → [r, g, b], 0–255. */
function open(file) {
  const [width, height, depth, kind] = [file.readUInt32BE(16), file.readUInt32BE(20), file[24], file[25]];
  if (![8, 16].includes(depth) || ![2, 6].includes(kind) || file[28]) throw new Error(`beklenmeyen PNG: ${depth} bit, tür ${kind}`);
  const parts = [];
  for (let at = 8; at < file.length; ) {
    const size = file.readUInt32BE(at);
    if (file.toString('latin1', at + 4, at + 8) === 'IDAT') parts.push(file.subarray(at + 8, at + 8 + size));
    at += size + 12;
  }
  const data = inflateSync(Buffer.concat(parts));
  const step = ((kind === 6 ? 4 : 3) * depth) / 8;
  const line = width * step;
  const pixels = Buffer.alloc(line * height);
  for (let y = 0; y < height; y++) {
    const filter = data[y * (line + 1)];
    for (let x = 0; x < line; x++) {
      const a = x < step ? 0 : pixels[y * line + x - step];
      const b = y ? pixels[(y - 1) * line + x] : 0;
      const c = y && x >= step ? pixels[(y - 1) * line + x - step] : 0;
      let guess = 0;
      if (filter === 1) guess = a;
      else if (filter === 2) guess = b;
      else if (filter === 3) guess = (a + b) >> 1;
      else if (filter === 4) {
        const [pa, pb, pc] = [Math.abs(b - c), Math.abs(a - c), Math.abs(a + b - 2 * c)];
        guess = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      pixels[y * line + x] = data[y * (line + 1) + 1 + x] + guess;
    }
  }
  return { width, height, at: (x, y) => [0, 1, 2].map((n) => pixels[y * line + x * step + (n * depth) / 8]) };
}

export function look(file) {
  const { width, height, at } = open(file);
  /** Bölgenin ne kadarı `is` diyor. */
  const share = (top, bottom, left, right, is) => {
    let [seen, all] = [0, 0];
    for (let y = Math.floor(height * top); y < height * bottom; y += 6)
      for (let x = Math.floor(width * left); x < width * right; x += 6) {
        all += 1;
        if (is(...at(x, y))) seen += 1;
      }
    return seen / all;
  };
  const grass = (r, g, b) => g > r + 15 && g > b + 40;
  const scene = share(0.1, 0.9, 0, 1, grass) > 0.12;
  return {
    scene,
    // Gündüz çimenin yeşili ~205; bütün şehir gölgede kalınca ~153 (iPhone simülatörü, Tur 129).
    light: scene && share(0.25, 0.5, 0.2, 0.8, (r, g, b) => grass(r, g, b) && g > 180) > 0.5 * share(0.25, 0.5, 0.2, 0.8, grass),
    // iPad'de panel ortada ve ekrandan dar: yalnız ortadaki şeride bakılıyor.
    panel: share(0.84, 0.96, 0.3, 0.7, (r, g, b) => Math.min(r, g, b) > 228) > 0.3,
  };
}

if (process.argv[1]?.endsWith('scene.mjs')) {
  const seen = look(readFileSync(process.argv[2]));
  console.log(`şehir: ${seen.scene ? 'var' : 'yok'}, kartlar: ${seen.panel ? 'var' : 'yok'}, ışık: ${seen.light ? 'var' : 'yok'}`);
  process.exit(seen.panel && (process.argv[3] === 'sayfa' || (seen.scene && seen.light)) ? 0 : 1);
}
