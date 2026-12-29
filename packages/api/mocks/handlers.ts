import { http, HttpResponse } from 'msw'
import { opsHandlers } from './ops'
import { planHandlers } from './plan'
import { afterschoolHandlers } from './afterschool'
import { adminScheduleHandlers } from './admin-schedule'
import { askHandlers } from './ask'
import { authHandlers } from './auth'
import { assistantHandlers } from './assistant'
import { feedbackHandlers } from './feedback'
import { hoursHandlers } from './hours'
import { masterHandlers } from './master'
import { staffHandlers } from './staff'
import { timetableHandlers } from './timetable'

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

  // 관리자 웹 인증 (백엔드 app/api/routes/auth.py)
  http.get('/api/admin/auth/me', () => {
    const role = mockRole()
    if (role === 'out') return HttpResponse.json({ detail: '로그인이 필요해요.' }, { status: 401 })
    return HttpResponse.json({
      id: 1,
      email: 'teacher@bssm.hs.kr',
      name: '박서연',
      roles: ROLES[role],
      consent_required: false,
    })
  }),
  http.post('/api/admin/auth/refresh', () =>
    HttpResponse.json({ detail: '로그인이 필요해요.' }, { status: 401 }),
  ),
  http.post('/api/admin/auth/consent', () => {
    localStorage.setItem(MOCK_USER_KEY, 'super_admin')
    return HttpResponse.json({
      id: 1,
      email: 'teacher@bssm.hs.kr',
      name: '박서연',
      roles: ROLES.super_admin,
      consent_required: false,
    })
  }),
  http.post('/api/admin/auth/logout', () => {
    localStorage.setItem(MOCK_USER_KEY, 'out')
    return new HttpResponse(null, { status: 204 })
  }),
  /** 목 전용: 구글 로그인 대신 바로 로그인 */
  http.post('/api/admin/auth/mock-login', () => {
    localStorage.setItem(MOCK_USER_KEY, 'super_admin')
    return new HttpResponse(null, { status: 204 })
  }),

  // 사용자 웹 교직원 로그인 (mocks/auth.ts)
  ...authHandlers,

  // 관리자 시간표 편집: 3단 보기 데이터·변경·경고·이력·칸 고정·휴일·교시표 (mocks/admin-schedule.ts)
  ...adminScheduleHandlers,
  ...hoursHandlers,

  // 새 학기 시간표 저장 (mocks/plan.ts)
  ...planHandlers,

  // AI 도우미 (mocks/assistant.ts)
  ...assistantHandlers,

  // 기준 데이터·엑셀 업로드 (TCF-7, mocks/master.ts)
  ...masterHandlers,
  ...staffHandlers,

  // 시간표·선택 목록 (가상 샘플, mocks/timetable.ts)
  ...timetableHandlers,

  // 방과후 강좌 (mocks/afterschool.ts)
  ...afterschoolHandlers,

  // 말로 시간표 물어보기 (mocks/ask.ts)
  ...askHandlers,

  // 피드백 (mocks/feedback.ts)
  ...feedbackHandlers,

  // 운영 탭 (mocks/ops.ts)
  ...opsHandlers,
]
