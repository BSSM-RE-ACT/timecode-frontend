import { expect, it } from 'vitest'
import type { BaseSlotRead } from '@timecode/api'
import { lessonsOf, MIXED, roomChanges, roomField, roomValues } from './subjectRooms'

const slot = (id: number, patch: Partial<BaseSlotRead>): BaseSlotRead => ({
  id,
  version: 1,
  term_id: 1,
  weekday: 1,
  period_number: 1,
  subject_id: 1,
  room_id: null,
  effective_from: '2026-08-17',
  effective_to: null,
  group_ids: [1],
  teacher_ids: [1],
  ...patch,
})
const slots = [
  slot(1, { weekday: 3, period_number: 4 }),
  slot(2, { weekday: 3, period_number: 3 }),
  slot(3, { group_ids: [2], room_id: 5 }),
  slot(4, { group_ids: [2], weekday: 2, room_id: 6 }),
  slot(5, { subject_id: 2 }),
  slot(6, { period_number: 8 }), // 방과후
  slot(7, { effective_to: '2026-12-01' }), // 끝난 수업
]
const lessons = lessonsOf(slots, 1, '2026-12-29')

it('학급·교사별로 묶고 지금 교실을 보여 준다', () => {
  expect(lessons.map((l) => [l.groupIds, l.room, l.times])).toEqual([
    [[1], '', '수3·4'],
    [[2], MIXED, '월1, 화1'],
  ])
})

it('사람이 바꾼 수업만 보낸다', () => {
  const values = roomValues(lessons)
  expect(roomChanges(lessons, values)).toEqual([])
  const picked = { ...values, [roomField(lessons[1]!.key)]: '5' }
  expect(roomChanges(lessons, picked)).toEqual([{ id: 4, version: 1, room_id: 5 }])
  // 창을 연 뒤 다른 곳에서 바뀐 교실은 건드리지 않는다
  const later = lessonsOf(
    slots.map((s) => (s.id < 3 ? { ...s, room_id: 9 } : s)),
    1,
    '2026-12-29',
  )
  expect(roomChanges(later, values)).toEqual([])
})
