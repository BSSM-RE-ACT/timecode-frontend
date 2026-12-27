import { describe, expect, it } from 'vitest'
import type { BoardCell, BoardRead } from '@timecode/api'
import { previewDay, rangeChanges, type RangeForm } from './changeForm'

const D = '2026-11-18'
const cell = (period_number: number, group_id: number, subject_id: number, teachers: number[]) => {
  const lesson = { subject_id, teacher_ids: teachers, room_id: group_id }
  const c: BoardCell = {
    ...lesson,
    base: lesson,
    period_number,
    group_id,
    status: 'normal',
    locked: false,
    change_ids: [],
    memo: null,
    version: '',
  }
  return c
}
const cells = [cell(3, 1, 10, [100]), cell(5, 1, 20, [200]), cell(6, 1, 30, [300, 301])]
const groups = [
  { id: 1, grade: 1, type: 'class' },
  { id: 2, grade: 1, type: 'class' },
  { id: 3, grade: 2, type: 'class' },
  { id: 9, grade: 1, type: 'afterschool' },
].map((g) => ({ ...g, code: '', name: '', parent_ids: [] })) as BoardRead['groups']
const build = (patch: Partial<RangeForm>) =>
  rangeChanges(
    {
      type: 'cancel',
      date: D,
      scope: 'group',
      groupId: 1,
      grade: null,
      teacherId: null,
      periods: [3],
      allDay: false,
      ...patch,
    },
    groups,
  )

describe('rangeChanges', () => {
  it('교시마다 1건, 종일이면 교시 없이 1건', () => {
    const many = build({ type: 'event', scope: 'all', periods: [7, 5, 6] })
    expect(many.map((c) => c.period_number)).toEqual([5, 6, 7])
    expect(many[0]).not.toHaveProperty('group_id')
    expect(build({ allDay: true })).toEqual([
      { date: D, period_number: null, scope: 'group', type: 'cancel', group_id: 1 },
    ])
  })

  it('학년은 그 학년 반마다 1건이고 방과후 강좌는 뺀다', () => {
    expect(build({ scope: 'grade', grade: 1 }).map((c) => c.group_id)).toEqual([1, 2])
  })

  it('교사 단위 휴강은 그 교사의 수업만 비운다', () => {
    const changes = build({ scope: 'teacher', teacherId: 200, allDay: true })
    const after = previewDay(cells, changes, D)
    expect(after.map((c) => c.status)).toEqual(['normal', 'cancelled', 'normal'])
  })

  it('덜 채운 입력은 빈 배열', () => {
    expect(build({ scope: 'teacher' })).toEqual([])
    expect(build({ scope: 'grade' })).toEqual([])
    expect(build({ periods: [] })).toEqual([])
    expect(build({ groupId: null })).toEqual([])
  })
})
