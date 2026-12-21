import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

/** 리뉴얼 페이지 원본(src/site/pages/*.html)은 Next에서 문자열로 불러온다(next.config.mjs) — 테스트에서도 같게 */
const htmlAsString = {
  name: 'html-as-string',
  enforce: 'pre' as const,
  load(id: string) {
    if (id.endsWith('.html')) return `export default ${JSON.stringify(fs.readFileSync(id, 'utf8'))};`;
  },
};

export default defineConfig({
  plugins: [htmlAsString, react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
  },
});
