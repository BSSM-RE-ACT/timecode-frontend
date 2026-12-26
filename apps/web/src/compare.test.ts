import { expect, it } from 'vitest'
import { compareDays, countSlots } from './compare'
import type { GridLesson } from './timetable-grid'

const lesson = (period: number, subject: string, extra: Partial<GridLesson> = {}): GridLesson => ({
  period,
  subject,
  groupId: 1,
  group: '1-1',
  teacher: '김○지',
  room: '',
  status: 'normal',
  change: null,
  original: null,
  ...extra,
})
const tuesday = '2026-11-17'
const day = (...lessons: GridLesson[]) => [{ date: tuesday, lessons }]

it('선생님이 달라도 같은 시간 같은 과목이면 같은 수업이다', () => {
  const [result] = compareDays(
    day(lesson(1, '영어'), lesson(2, '수학')),
    day(lesson(1, '영어', { teacher: '이○숙' }), lesson(2, '국어')),
  )
  expect(result?.slots.map(({ same }) => same).slice(0, 2)).toEqual([true, false])
})

it('과목이 없는 수업끼리는 같은 수업으로 보지 않는다', () => {
  expect(compareDays(day(lesson(1, '')), day(lesson(1, '')))[0]?.slots[0]?.same).toBe(false)
})

it('행사는 같은 시간에 열려도 같은 수업으로 세지 않는다', () => {
  const event = lesson(6, '행사', { status: 'event' })
  expect(compareDays(day(event), day(event))[0]?.slots[5]).toMatchObject({
    same: false,
    free: false,
  })
})

it('휴강은 빈 시간으로 본다', () => {
  const cancelled = lesson(1, '영어', { status: 'cancelled' })
  const [result] = compareDays(day(cancelled, lesson(2, '수학')), day())
  expect(result?.slots[0]).toMatchObject({ free: true, same: false })
  expect(countSlots([result!])).toEqual({ same: 0, free: 6 })
})

it('둘 다 수업이 없는 날은 빈 시간으로 세지 않고, 주말이면 뺀다', () => {
  const empty = [
    { date: '2026-12-25', lessons: [] },
    { date: '2026-12-26', lessons: [] },
  ]
  const days = compareDays(empty, empty)
  expect(days.map(({ date, off }) => [date, off])).toEqual([['2026-12-25', true]])
  expect(countSlots(days).free).toBe(0)
})
