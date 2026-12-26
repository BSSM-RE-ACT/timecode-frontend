import { expect, it } from 'vitest'
import type { CourseRead } from '@timecode/api'
import { addSession, checkCourse, courseSummary, toCourseBody, toCourseForm } from './courseForm'

const term = { start_date: '2026-08-17', end_date: '2027-02-12' }
const session = {
  weekday: 1,
  block: 1,
  effective_from: '2026-09-01',
  effective_to: '2026-12-18',
  teachers: [{ id: 3, name: '김교사' }],
  room: { id: 9, name: '로봇실' },
} as const
const course: CourseRead = {
  id: 101,
  term_id: 1,
  name: '로봇 제작',
  grade: 1,
  revision: 'r',
  sessions: [
    { ...session, teachers: [...session.teachers] },
    { ...session, weekday: 3, teachers: [...session.teachers] },
  ],
}

it('조회한 강좌를 고치지 않고 보내면 내용이 그대로다', () => {
  expect(toCourseBody(toCourseForm(course, term), 1)).toEqual({
    term_id: 1,
    name: '로봇 제작',
    grade: 1,
    sessions: [1, 3].map((weekday) => ({
      weekday,
      block: 1,
      effective_from: '2026-09-01',
      effective_to: '2026-12-18',
      teacher_ids: [3],
      room_id: 9,
    })),
  })
})

it('시간을 더하면 교사·교실·기간을 이어받고 다음 요일이 된다', () => {
  const sessions = addSession(toCourseForm(course, term).sessions)
  expect(sessions[2]).toEqual({ ...sessions[1], key: 3, weekday: 4 })
})

it('이름·기간·같은 시간 중복을 저장 전에 막는다', () => {
  const form = toCourseForm(course, term)
  const first = form.sessions[0]!
  const withSession = (patch: Partial<typeof first>) => ({
    ...form,
    sessions: [{ ...first, ...patch }],
  })
  expect(checkCourse(form, term)).toBeNull()
  expect(checkCourse({ ...form, name: ' ' }, term)).toMatch(/강좌명/)
  expect(checkCourse(withSession({ to: '' }), term)).toMatch(/기간을 입력/)
  expect(checkCourse(withSession({ to: '2026-08-31' }), term)).toMatch(/종료일/)
  expect(checkCourse(withSession({ from: '2026-08-01' }), term)).toMatch(/학기를 벗어나요/)
  expect(checkCourse({ ...form, sessions: [first, { ...first, key: 2 }] }, term)).toMatch(/두 번/)
  // 같은 요일·시간이라도 기간이 이어지면 된다 (중간에 교실이 바뀐 강좌)
  const later = { ...first, key: 2, from: '2026-12-19', to: '2027-01-29' }
  expect(checkCourse({ ...form, sessions: [first, later] }, term)).toBeNull()
})

it('목록에는 겹치는 교사·교실·기간을 한 번만 적는다', () => {
  expect(courseSummary(course)).toEqual({
    times: '월 방과후1, 수 방과후1',
    teachers: '김교사',
    rooms: '로봇실',
    dates: '26.09.01 ~ 26.12.18',
  })
})
