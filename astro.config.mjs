// @ts-check
import { defineConfig } from 'astro/config';
import { offline } from './src/integrations/offline.mjs';

// 网址与迁移前的手写 HTML 一致：/index.html、/{类别}/{文件名}.html、/techniques/*.html。
export default defineConfig({
  site: 'https://recipes.maxoxo.me',
  build: { format: 'preserve' },
  integrations: [offline()],
});
