import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/** 오프라인에서도 쓰는 public 파일 */
const publicFiles = [
  'manifest.webmanifest',
  'favicon.svg',
  'apple-touch-icon.png',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
]

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'timecode-offline',
        apply: 'build',
        enforce: 'post',
        generateBundle(_, bundle) {
          const assets = [
            '/index.html',
            ...publicFiles.map((name) => '/' + name),
            ...Object.keys(bundle)
              .filter((name) => name.startsWith('assets/') && !name.endsWith('.map'))
              .map((name) => '/' + name),
          ]
          const source = readFileSync(
            new URL('./service-worker.js', import.meta.url),
            'utf8',
          ).replace('/* ASSETS */ []', JSON.stringify(assets))
          const hash = createHash('sha256').update(source)
          for (const path of ['index.html', ...publicFiles.map((name) => 'public/' + name)]) {
            hash.update(readFileSync(new URL('./' + path, import.meta.url)))
          }
          this.emitFile({
            type: 'asset',
            fileName: 'sw.js',
            source: source.replace('BUILD_VERSION', hash.digest('hex').slice(0, 16)),
          })
        },
      },
    ],
    server: {
      port: 5173,
      strictPort: true,
      proxy: { '/api': env.VITE_API_PROXY || 'http://localhost:8000' },
    },
  }
})
