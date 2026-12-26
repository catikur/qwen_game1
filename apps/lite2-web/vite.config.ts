import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import app from '../lite2-app/package.json' with { type: 'json' };

/** Lig ayrı yükleniyor; sayfa onu anınca çevrimdışı önbelleğe de giriyor (public/sw.js). */
const league: Plugin = {
  name: 'lite2-league',
  transformIndexHtml: {
    order: 'post',
    handler(_, { bundle = {} }) {
      const chunk = Object.values(bundle).find((file) => file.type === 'chunk' && file.facadeModuleId?.endsWith('/src/league/index.ts'));
      return chunk ? [{ tag: 'link', attrs: { rel: 'prefetch', href: `./${chunk.fileName}` }, injectTo: 'head' }] : [];
    },
  },
};

export default defineConfig({
  // Göreli yollar: aynı paket Pages'te /qwen_game1/lite2/ altında ve telefon kabuğunda çalışıyor.
  base: './',
  plugins: [react(), league],
  // Lig sunucusunun adresi. Boşken lig pakete girmiyor (docs/LITE-2-TASARIMI.md §7: geçişe kadar kapalı).
  define: { __LITE2_LEAGUE__: JSON.stringify(process.env.VITE_LITE2_LEAGUE ?? ''), __LITE2_SHELL__: JSON.stringify(!!process.env.VITE_LITE2_SHELL), __LITE2_VERSION__: JSON.stringify(app.version) },
  server: { port: 5177, host: '127.0.0.1' },
  // three tek başına uyarı sınırını aşıyor; asıl bütçe (ilk açılış ≤ 500 KB gzip) tools/lite2-web-e2e.mjs'de.
  build: { target: 'es2022', outDir: 'dist', chunkSizeWarningLimit: 900 },
});
