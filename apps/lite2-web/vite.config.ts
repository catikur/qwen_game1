import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Göreli yollar: aynı paket Pages'te /qwen_game1/lite2/ altında ve telefon kabuğunda çalışıyor.
  base: './',
  plugins: [react()],
  server: { port: 5177, host: '127.0.0.1' },
  // three tek başına uyarı sınırını aşıyor; asıl bütçe (ilk açılış ≤ 500 KB gzip) tools/lite2-web-e2e.mjs'de.
  build: { target: 'es2022', outDir: 'dist', chunkSizeWarningLimit: 900 },
});
