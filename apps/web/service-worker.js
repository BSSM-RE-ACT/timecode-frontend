// Vite가 빌드 결과물의 파일 목록과 버전을 넣어 준다.
const assets = /* ASSETS */ []
const prefix = 'timecode-web-shell-'
const version = prefix + 'BUILD_VERSION'

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(version).then((cache) => cache.addAll(assets)))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(
        keys
          .filter((key) => key.startsWith(prefix) && key !== version)
          .map((key) => caches.delete(key)),
      )
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (
    request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/api/')
  )
    return
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(version)
        const shell = await cache.match('/index.html')
        if (!shell) return Response.error()
        // 공유기에만 연결된 경우에는 인터넷이 끊겨도 navigator.onLine이 true일 수 있다.
        const html = (await shell.text()).replace('<html ', '<html data-offline ')
        return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
      }),
    )
    return
  }
  if (assets.includes(url.pathname)) {
    event.respondWith(
      caches
        .open(version)
        .then(async (cache) => (await cache.match(url.pathname)) ?? fetch(request)),
    )
  }
})
