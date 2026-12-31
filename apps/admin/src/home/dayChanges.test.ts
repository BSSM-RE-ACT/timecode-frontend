import { describe, expect, it } from 'vitest'
import type { BoardCell, BoardRead } from '@timecode/api'
import { indexBoard } from '../timetable/board'
import { dayChanges } from './dayChanges'

const DATE = '2026-11-17'
const base = { subject_id: 1, teacher_ids: [1], room_id: 1 }
const cell = (group_id: number, period_number: number, extra: Partial<BoardCell>): BoardCell => ({
  ...base,
  period_number,
  group_id,
  status: 'normal',
  base,
  locked: false,
  change_ids: [],
  memo: null,
  version: 'b1.1',
  ...extra,
})
const group = (id: number, code: string, type: 'class' | 'afterschool' = 'class') => ({
  id,
  code,
  name: code,
  type,
  grade: 1,
  parent_ids: [],
})
const run = (cells: BoardCell[]) => {
  const board: BoardRead = {
    teachers: [
      { id: 1, name: '김가나' },
      { id: 2, name: '이다라' },
    ],
    groups: [group(1, '1-1'), group(2, '1-2'), group(3, '1-3'), group(9, '로봇', 'afterschool')],
    rooms: [
      { id: 1, name: '1-1 교실', is_special: false },
      { id: 2, name: '컴퓨터실', is_special: true },
    ],
    subjects: [
      { id: 1, name: '국어' },
      { id: 2, name: '수학' },
    ],
    days: [{ date: DATE, day_off: false, cells }],
  }
  return dayChanges(board, indexBoard(board), board.days[0]!)
}

describe('dayChanges', () => {
  it('바뀐 수업만 교시 순으로 원래 수업과 함께 보여 준다', () => {
    const rows = run([
      cell(1, 5, { status: 'cancelled' }),
      cell(1, 1, {}),
      cell(2, 3, { status: 'changed', subject_id: 2, teacher_ids: [2] }),
    ])
    expect(rows.map((r) => [r.who, r.when, r.now, r.before])).toEqual([
      ['1-2', '3교시', '수학 (이다라)', '원래 국어 (김가나)'],
      ['1-1', '5교시', '수업 없음', '원래 국어 (김가나)'],
    ])
  })

  it('교실만 바뀌면 어디서 어디로인지 보여 준다', () => {
    expect(run([cell(1, 2, { status: 'changed', room_id: 2 })])[0]!.before).toBe(
      '교실 1-1 교실 → 컴퓨터실',
    )
  })

  it('행사는 교시가 같은 반끼리 한 줄로 묶는다', () => {
    const event = (g: number, p: number, memo: string) => cell(g, p, { status: 'event', memo })
    const rows = run([
      ...[1, 2, 3].flatMap((g) => [event(g, 6, '축제'), event(g, 7, '축제')]),
      event(1, 1, '검진'),
      event(2, 1, '검진'),
      event(3, 2, '검진'),
    ])
    expect(rows.map((r) => [r.who, r.when, r.now])).toEqual([
      ['1-1 외 1반', '1교시', '검진'],
      ['1-3', '2교시', '검진'],
      ['전체 학급', '6–7교시', '축제'],
    ])
  })

  it('방과후는 두 교시를 한 번만 적는다', () => {
    const rows = run([8, 9].map((p) => cell(9, p, { status: 'cancelled' })))
    expect(rows).toHaveLength(1)
    expect(rows[0]!.who).toBe('로봇')
  })
})
