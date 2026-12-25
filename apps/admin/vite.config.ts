import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react(), tailwindcss()],
    // 업로드 화면에서 처음 불러올 때 개발 서버가 새로고침하지 않게 미리 묶는다
    optimizeDeps: { include: ['read-excel-file/browser'] },
    server: {
      port: 5174,
      strictPort: true,
      proxy: {
        '/api': {
          target: env.VITE_API_PROXY || 'http://localhost:8000',
          // 백엔드가 관리자 API를 관리자 웹 주소(Host)로만 받으므로 바꾸지 않고 넘긴다
          changeOrigin: false,
        },
      },
    },
  }
})
