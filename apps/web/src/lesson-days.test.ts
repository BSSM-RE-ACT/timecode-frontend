import { afterEach, expect, it, vi } from 'vitest'
import { fetchMyLessons, readLessonDays } from './lesson-days'

const week = '2026-12-28'
const lesson = {
  period_number: 3,
  group: { name: '1학년 1반' },
  subject: { name: '국어' },
  room: null,
  status: 'changed',
  teachers: [{ name: '비공개' }],
}
afterEach(() => vi.unstubAllGlobals())

it('교시순으로 정렬하고 필요한 정보만 남긴다', () => {
  const days = readLessonDays(
    {
      days: [
        { date: '2027-01-01', cells: [lesson, { ...lesson, period_number: 1 }] },
        { date: week, cells: [] },
      ],
    },
    week,
  )
  expect(days[0]).toEqual({ date: week, lessons: [] })
  expect(days[1]?.lessons[0]).toEqual({
    period: 1,
    group: '1학년 1반',
    subject: '국어',
    room: '',
    status: 'changed',
  })
})
it('다른 주나 잘못된 교시의 응답을 거부한다', () => {
  expect(() => readLessonDays({ days: [{ date: '2027-01-04', cells: [] }] }, week)).toThrow()
  expect(() =>
    readLessonDays({ days: [{ date: week, cells: [{ ...lesson, period_number: -1 }] }] }, week),
  ).toThrow()
})
it('교사 식별자를 보내지 않고 로그인 세션으로 조회한다', async () => {
  const request = vi.fn(async () => Response.json({ days: [] }))
  vi.stubGlobal('fetch', request)
  const { signal } = new AbortController()
  expect(await fetchMyLessons(week, signal)).toEqual({ days: [], homeroom: null })
  expect(request).toHaveBeenCalledWith('/api/timetable/me?week=' + week, {
    credentials: 'include',
    cache: 'no-store',
    signal,
  })
})
it('담임 반이 있으면 함께 돌려준다', async () => {
  const homeroom = { id: 3, name: '1학년 3반' }
  vi.stubGlobal('fetch', async () => Response.json({ days: [], homeroom }))
  expect(await fetchMyLessons(week, new AbortController().signal)).toEqual({ days: [], homeroom })
})
it.each([403, 409])('명단 연결 오류 %i를 보존한다', async (status) => {
  vi.stubGlobal('fetch', async () => new Response(null, { status }))
  await expect(fetchMyLessons(week, new AbortController().signal)).rejects.toMatchObject({ status })
})
