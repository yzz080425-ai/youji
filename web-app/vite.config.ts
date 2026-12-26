import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    // 保留历史构建产物：手机上旧的 Service Worker 缓存里可能还引用着
    // 上一版的 JS 文件名，删掉就会 404，进而白屏。
    emptyOutDir: false,
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      '/api': { target: 'http://127.0.0.1:8787', changeOrigin: true },
      '/ics': { target: 'http://127.0.0.1:8787', changeOrigin: true },
    },
  },
})
