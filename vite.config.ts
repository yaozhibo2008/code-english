import { defineConfig } from 'vite';

// Vite 配置文件
// base 设置为 '/code-english/'，确保部署到 GitHub Pages 子路径时资源能正常加载
export default defineConfig({
  base: '/code-english/',
});
