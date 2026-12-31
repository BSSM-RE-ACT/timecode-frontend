import { expect, it } from 'vitest'
import type { BaseSlotRead, IssueRead } from '@timecode/api'
import { clashText, slotOn, toRoom, weeklyFrom, withLater } from './baseRooms'

const slot = (id: number, patch: Partial<BaseSlotRead> = {}): BaseSlotRead => ({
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

it('지난 날짜를 골랐으면 오늘 뒤 같은 요일부터 바꾼다', () => {
  expect(weeklyFrom('2026-12-14', '2026-12-29')).toBe('2027-01-04')
  expect(weeklyFrom('2026-12-29', '2026-12-29')).toBe('2026-12-29')
})

it('그날 쓰는 기본 수업을 찾는다. 겹치면 늦게 시작한 것', () => {
  const slots = [
    slot(1),
    slot(2, { effective_from: '2026-12-01' }),
    slot(3, { effective_from: '2027-01-11' }),
    slot(4, { group_ids: [2] }),
    slot(5, { weekday: 2 }),
    slot(6, { effective_from: '2026-12-02', effective_to: '2026-12-20' }),
  ]
  const at = { date: '2027-01-04', period_number: 1, group_id: 1 }
  expect(slotOn(slots, at)?.id).toBe(2)
  expect(slotOn(slots, { ...at, period_number: 2 })).toBeUndefined()
})

it('나중에 새로 시작하는 같은 수업도 함께 바꾼다', () => {
  const now = slot(1, { effective_to: '2027-01-10' })
  const later = slot(2, { effective_from: '2027-01-11', room_id: 5 })
  const others = [
    slot(3, { effective_from: '2026-12-02', effective_to: '2026-12-20' }), // 끝난 수업
    slot(4, { effective_from: '2027-01-11', subject_id: 2 }),
    slot(5, { effective_from: '2027-01-11', group_ids: [1, 2] }),
    slot(6, { effective_from: '2027-01-11', period_number: 2 }),
    slot(7, { effective_from: '2027-03-02', term_id: 2 }),
  ]
  expect(withLater([now, later, ...others], now, '2027-01-04')).toEqual([now, later])
})

it('이미 그 교실인 칸은 보내지 않는다', () => {
  expect(toRoom([slot(1), slot(2, { room_id: 7, version: 3 })], null)).toEqual([
    { id: 2, version: 3, room_id: null },
  ])
})

it('매주 되풀이되는 충돌은 한 번만 적는다', () => {
  const issue = (date: string, period_number: number) =>
    ({ date, period_number, message: '실습실2 교실이 겹칩니다 (1-1, 1-4)' }) as IssueRead
  expect(clashText([issue('2027-01-05', 4), issue('2027-01-12', 4), issue('2027-01-06', 1)])).toBe(
    '저장하지 못했어요. 화요일 4교시 실습실2 교실이 겹칩니다 (1-1, 1-4), 수요일 1교시 실습실2 교실이 겹칩니다 (1-1, 1-4)',
  )
})
