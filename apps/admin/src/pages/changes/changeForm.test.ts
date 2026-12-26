import { describe, expect, it } from 'vitest'
import type { BoardCell } from '@timecode/api'
import { buildChanges, previewDay, type ChangeForm } from './changeForm'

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
const form = (patch: Partial<ChangeForm>): ChangeForm => ({
  kind: 'swap',
  date: D,
  scope: 'group',
  groupId: 1,
  teacherId: null,
  periods: [3],
  allDay: false,
  dateB: D,
  periodB: 5,
  newTeacherId: null,
  replacedTeacherId: null,
  subjectId: null,
  roomId: null,
  memo: '',
  ...patch,
})
const build = (patch: Partial<ChangeForm>) => buildChanges(form(patch), cells, cells)
const lesson = (list: BoardCell[], period: number) => {
  const c = list.find((x) => x.period_number === period)!
  return [c.status, c.subject_id, c.teacher_ids]
}

describe('buildChanges', () => {
  it('교체는 두 칸의 과목·교사·교실을 맞바꾼다', () => {
    const after = previewDay(cells, build({}), D)
    expect(lesson(after, 3)).toEqual(['changed', 20, [200]])
    expect(lesson(after, 5)).toEqual(['changed', 10, [100]])
  })

  it('빈 칸으로 교체하면 원래 칸은 비고 수업이 옮겨 간다', () => {
    const after = previewDay(cells, build({ periodB: 7 }), D)
    expect(lesson(after, 3)[0]).toBe('cancelled')
    expect(lesson(after, 7)).toEqual(['changed', 10, [100]])
  })

  it('다른 날과 교체하면 그날 칸만 바뀐다', () => {
    const changes = build({ dateB: '2026-11-19', periodB: 3 })
    expect(changes.map((c) => c.date)).toEqual([D, '2026-11-19'])
    expect(lesson(previewDay(cells, changes, '2026-11-19'), 3)).toEqual(['changed', 10, [100]])
  })

  it('같은 칸끼리는 교체할 수 없다', () => {
    expect(build({ periodB: 3 })).toEqual([])
  })

  it('팀티칭 보강은 빠지는 교사를 골라야 하고 그 교사만 바뀐다', () => {
    const base: Partial<ChangeForm> = { kind: 'substitute', periods: [6], newTeacherId: 9 }
    expect(build(base)).toEqual([])
    const changes = build({ ...base, replacedTeacherId: 301 })
    expect(lesson(previewDay(cells, changes, D), 6)).toEqual(['changed', 30, [300, 9]])
  })

  it('휴강·행사는 교시마다 1건, 종일이면 교시 없이 1건', () => {
    const many = build({ kind: 'event', scope: 'all', periods: [7, 5, 6] })
    expect(many.map((c) => c.period_number)).toEqual([5, 6, 7])
    expect(many[0]).not.toHaveProperty('group_id')
    const day = build({ kind: 'cancel', allDay: true, periods: [3] })
    expect(day).toEqual([
      { date: D, period_number: null, scope: 'group', type: 'cancel', group_id: 1 },
    ])
  })

  it('교사 단위 휴강은 그 교사의 수업만 비운다', () => {
    const changes = build({ kind: 'cancel', scope: 'teacher', teacherId: 200, allDay: true })
    const after = previewDay(cells, changes, D)
    expect(after.map((c) => c.status)).toEqual(['normal', 'cancelled', 'normal'])
  })

  it('덜 채운 입력은 빈 배열', () => {
    expect(build({ kind: 'room' })).toEqual([])
    expect(build({ kind: 'cancel', scope: 'teacher' })).toEqual([])
    expect(build({ kind: 'cancel', periods: [] })).toEqual([])
    expect(build({ groupId: null })).toEqual([])
  })
})
