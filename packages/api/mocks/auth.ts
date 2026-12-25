import { http, HttpResponse } from 'msw'

/**
 * 사용자 웹(학생·교사) 교직원 로그인 목. 학생은 로그인이 없으므로 기본은 로그아웃 상태다.
 * localStorage `timecode:mock-teacher` 가 'in' 이면 로그인.
 */
const KEY = 'timecode:mock-teacher'

export const isMockTeacherLoggedIn = () => localStorage.getItem(KEY) === 'in'

const teacher = {
  id: 1,
  email: 'teacher@bssm.hs.kr',
  name: '박서연',
  roles: ['teacher'],
  consent_required: false,
}

const unauthorized = () => HttpResponse.json({ detail: '로그인이 필요합니다.' }, { status: 401 })

export const authHandlers = [
  http.get('/api/auth/me', () =>
    isMockTeacherLoggedIn() ? HttpResponse.json(teacher) : unauthorized(),
  ),
  http.post('/api/auth/refresh', unauthorized),
  http.post('/api/auth/consent', () => {
    localStorage.setItem(KEY, 'in')
    return HttpResponse.json(teacher)
  }),
  http.post('/api/auth/logout', () => {
    localStorage.removeItem(KEY)
    return HttpResponse.json({ logged_out: true })
  }),
  /** 목 전용: 구글 로그인 대신 바로 로그인 */
  http.post('/api/auth/mock-login', () => {
    localStorage.setItem(KEY, 'in')
    return new HttpResponse(null, { status: 204 })
  }),
]
