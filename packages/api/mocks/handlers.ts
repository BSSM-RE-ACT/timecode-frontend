import { http, HttpResponse } from 'msw'

/**
 * 목(mock) API. 백엔드가 아직 없는 API는 여기에 추가해서 먼저 화면을 만든다 (9장 운영 규칙).
 * 각 앱에서 VITE_USE_MOCK=true 일 때만 켜진다.
 */
export const handlers = [
  http.get('/api/health', () => HttpResponse.json({ status: 'ok' })),

  http.get('/api/groups', () =>
    HttpResponse.json([
      { id: 1, code: '1-1', type: 'class', grade: 1, name: '1학년 1반' },
      { id: 2, code: 'SW-A', type: 'major', grade: 1, name: 'SW A분반' },
    ]),
  ),
]
