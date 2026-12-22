import { http, HttpResponse } from 'msw'

/**
 * 목(mock) API. 백엔드가 아직 없는 API는 여기에 추가해서 먼저 화면을 만든다 (9장 운영 규칙).
 * 각 앱에서 VITE_USE_MOCK=true 일 때만 켜진다.
 */

/**
 * 목 로그인 상태. localStorage `timecode:mock-user` 값으로 바꾼다.
 *   super_admin(기본) | admin | staff(관리자 권한 없음) | out(로그아웃)
 */
const MOCK_USER_KEY = 'timecode:mock-user'
type MockRole = 'super_admin' | 'admin' | 'staff' | 'out'

function mockRole(): MockRole {
  const v = localStorage.getItem(MOCK_USER_KEY)
  return v === 'admin' || v === 'staff' || v === 'out' ? v : 'super_admin'
}

const ROLES: Record<Exclude<MockRole, 'out'>, string[]> = {
  super_admin: ['teacher', 'admin', 'super_admin'],
  admin: ['teacher', 'admin'],
  staff: ['staff'],
}

export const handlers = [
  http.get('/api/health', () => HttpResponse.json({ status: 'ok' })),

  // 인증 (TCB-2 진행 중 — 실제 API 나오면 응답 형태 맞추기)
  http.get('/api/me', () => {
    const role = mockRole()
    if (role === 'out') return HttpResponse.json({ detail: '로그인이 필요해요.' }, { status: 401 })
    return HttpResponse.json({
      id: 1,
      email: 'teacher@bssm.hs.kr',
      name: '박서연',
      roles: ROLES[role],
    })
  }),
  http.post('/api/auth/logout', () => {
    localStorage.setItem(MOCK_USER_KEY, 'out')
    return new HttpResponse(null, { status: 204 })
  }),
  /** 목 전용: 구글 로그인 대신 바로 로그인 */
  http.post('/api/auth/mock-login', () => {
    localStorage.setItem(MOCK_USER_KEY, 'super_admin')
    return new HttpResponse(null, { status: 204 })
  }),

  http.get('/api/admin/terms', () =>
    HttpResponse.json([
      { id: 2, name: '2026-2학기', start_date: '2026-08-17', end_date: '2027-02-12' },
    ]),
  ),
  // 백엔드 GET /api/warnings (TCB-8) 응답 형태 IssueRead[]
  http.get('/api/warnings', () =>
    HttpResponse.json([
      {
        code: 'teacher_double',
        severity: 'error',
        date: '2026-11-17',
        period_number: 3,
        message: '허○진 선생님 화 3교시 중복',
        group_ids: [1, 2],
        teacher_id: 1,
        room_id: null,
        change_ids: [],
      },
      {
        code: 'room_double',
        severity: 'error',
        date: '2026-11-18',
        period_number: 5,
        message: '실습실1 수 5교시 중복',
        group_ids: [1, 2],
        teacher_id: null,
        room_id: 1,
        change_ids: [],
      },
    ]),
  ),

  http.get('/api/groups', () =>
    HttpResponse.json([
      { id: 1, code: '1-1', type: 'class', grade: 1, name: '1학년 1반' },
      { id: 2, code: 'SW-A', type: 'major', grade: 1, name: 'SW A분반' },
    ]),
  ),
]
