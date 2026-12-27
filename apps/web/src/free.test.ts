import { expect, it } from 'vitest'
import { firstPeriod, readTeachers } from './free'
import { daySlots } from './timetable-grid'

it('오늘은 지금이나 다음 교시, 다른 날과 수업이 끝난 뒤에는 1교시부터 보여 준다', () => {
  const periods = [
    { number: 1, start: '08:40', end: '09:30' },
    { number: 2, start: '09:40', end: '10:30' },
  ]
  expect(firstPeriod(periods, '08:00')).toBe(1)
  expect(firstPeriod(periods, '09:35')).toBe(2)
  expect(firstPeriod(periods, '18:00')).toBe(1)
  expect(firstPeriod(periods, null)).toBe(1)
})

it('공강 선생님의 과목과 그날 시수를 한 줄로 만든다', () => {
  const day = readTeachers({
    date: '2026-11-17',
    day_off: false,
    periods: [
      { period_number: 3, teachers: [{ id: 1, name: '김민준', subjects: ['국어'], day_hours: 2 }] },
    ],
  })
  expect(day.periods).toEqual([
    { number: 3, rows: [{ id: 1, name: '김민준', detail: '국어 · 이날 2시간' }] },
  ])
})

it('수업이 없는 정규 교시는 공강으로 채운다', () => {
  expect(daySlots([]).map(({ start }) => start)).toEqual([1, 2, 3, 4, 5, 6, 7])
})
