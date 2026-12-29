import seo from './scripts/seo.mjs';

export default {
  plugins: [seo()],
  base: './',
  optimizeDeps: { exclude: ['@ffmpeg/ffmpeg'] },
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
};
