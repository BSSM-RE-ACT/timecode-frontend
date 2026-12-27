import { describe, expect, it } from 'vitest'
import type { BoardCell, BoardRead } from '@timecode/api'
import { indexBoard } from '../../timetable/board'
import { togetherSwap } from './together'

const MON = '2026-11-16'
const at = (period_number: number, group_id = 1) => ({ date: MON, period_number, group_id })
const cell = (
  period_number: number,
  group_id: number,
  teacher: number,
  patch: Partial<BoardCell> = {},
): BoardCell => {
  const lesson = { subject_id: teacher, teacher_ids: [teacher], room_id: group_id }
  return {
    ...lesson,
    base: lesson,
    period_number,
    group_id,
    status: 'normal',
    locked: false,
    change_ids: [],
    memo: null,
    version: `${group_id}-${period_number}`,
    ...patch,
  }
}
const swap = (cells: BoardCell[], extra?: number[], sources = [at(1)], start = at(2)) => {
  const board: BoardRead = {
    teachers: [],
    rooms: [],
    subjects: [],
    groups: [],
    days: [{ date: MON, day_off: false, cells }],
  }
  return togetherSwap(board, indexBoard(board), sources, start, extra)
}
const moved = (r: ReturnType<typeof togetherSwap>) =>
  r.ok && r.pairs.map((p) => [p.source.group_id, p.source.period_number, p.target.period_number])

describe('togetherSwap', () => {
  it('두 반이 같은 교사를 엇갈려 들으면 함께 바꾼다', () => {
    const r = swap([cell(1, 1, 100), cell(2, 1, 200), cell(1, 2, 200), cell(2, 2, 100)])
    expect(r).toMatchObject({ ok: true, groups: [1, 2] })
    expect(moved(r)).toEqual([
      [1, 1, 2],
      [2, 1, 2],
    ])
  })

  it('겹치는 반이 이어지면 세 반까지 찾는다', () => {
    const r = swap([
      ...[cell(1, 1, 100), cell(2, 1, 200)],
      ...[cell(1, 2, 300), cell(2, 2, 100)],
      ...[cell(1, 3, 200), cell(2, 3, 300)],
    ])
    expect(r).toMatchObject({ ok: true, groups: [1, 2, 3] })
  })

  it('겹치지 않으면 고른 반만 바꾸고, 직접 고른 반은 함께 바꾼다', () => {
    const cells = [cell(1, 1, 100), cell(2, 1, 200), cell(1, 2, 300), cell(2, 2, 400)]
    expect(swap(cells)).toMatchObject({ groups: [1] })
    expect(swap(cells, [2])).toMatchObject({ groups: [1, 2] })
  })

  it('함께 바꾸는 반의 한쪽이 비어 있으면 수업을 그 자리로 옮긴다', () => {
    const r = swap([cell(1, 1, 100), cell(2, 1, 200), cell(2, 2, 100)])
    expect(moved(r)).toEqual([
      [1, 1, 2],
      [2, 2, 1],
    ])
  })

  it('이어진 시간도 반마다 같은 교시끼리 바꾼다', () => {
    const r = swap(
      [
        ...[cell(1, 1, 100), cell(2, 1, 100), cell(3, 1, 200), cell(4, 1, 200)],
        ...[cell(1, 2, 200), cell(2, 2, 200), cell(3, 2, 100), cell(4, 2, 100)],
      ],
      [],
      [at(1), at(2)],
      at(3),
    )
    expect(moved(r)).toHaveLength(4)
  })

  it('함께 바꿔야 할 반이 고정이면 그 반을 이유로 알려 준다', () => {
    const r = swap([
      cell(1, 1, 100),
      cell(2, 1, 200),
      cell(2, 2, 100),
      cell(1, 2, 200, { locked: true }),
    ])
    expect(r.ok).toBe(false)
    expect(!r.ok && r.reason).toContain('고정')
  })

  it('두 반이 같은 시간에 같은 교사로 바뀌면 안 된다', () => {
    // 2반도 같은 교사가 2교시에 다른 과목을 가르치고 1교시로는 못 비킨다
    const r = swap([
      cell(1, 1, 100),
      cell(2, 1, 200),
      cell(2, 2, 100),
      cell(1, 2, 100, { subject_id: 9 }),
    ])
    expect(r.ok).toBe(false)
  })
})
