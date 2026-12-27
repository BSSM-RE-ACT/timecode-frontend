import { expect, it } from 'vitest'
import type { BoardCell, BoardRead, CellRef } from '@timecode/api'
import { findCell, indexBoard, refKey } from '../../timetable/board'
import { applySwap, type SwapCheck } from '../../timetable/swap'
import { crossesLunch, findOptions, previewOf, suggest } from './options'

const MON = '2026-11-16'
const NEXT = '2026-11-23'
const at = (period_number: number, date = MON, group_id = 1): CellRef => ({
  date,
  period_number,
  group_id,
})
/** 과목 번호 = 교사 번호. 교실은 반마다 달라 겹치지 않는다 */
const cell = (period_number: number, group_id: number, teacher: number): BoardCell => {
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
  }
}
const board = (mon: BoardCell[], next: BoardCell[] = []): BoardRead => ({
  teachers: [],
  rooms: [],
  subjects: [],
  groups: [],
  days: [
    { date: MON, day_off: false, cells: mon },
    { date: NEXT, day_off: false, cells: next },
  ],
})
const CELLS = [MON, NEXT].flatMap((date) => [1, 2, 3, 4, 5, 6, 7].map((n) => at(n, date)))
const find = (b: BoardRead, sources = [at(1)], answers: Map<string, SwapCheck>[] = []) => {
  const mine = new Set(sources.map(refKey))
  const cells = CELLS.filter((c) => !mine.has(refKey(c)))
  const found = findOptions({ board: b, ix: indexBoard(b), sources, cells, answers })
  return (ref: CellRef) => found.get(refKey(ref))!
}
const kind = (o: ReturnType<ReturnType<typeof find>>) => (o.ok ? o.kind : 'no')

it('다음 주 칸도 맞바꾸기와 빈 시간으로 옮기기를 찾는다', () => {
  const found = find(board([cell(1, 1, 1)], [cell(2, 1, 2)]))
  expect(kind(found(at(2, NEXT)))).toBe('swap')
  expect(kind(found(at(3, NEXT)))).toBe('move')
})

it('바로 못 바꾸는 칸은 세 수업을 돌려서 푼다', () => {
  // 2교시 교사(2)는 1교시에 2반 수업이 있어 바로는 못 바꾼다. 3교시로 보내면 된다
  const b = board([cell(1, 1, 1), cell(2, 1, 2), cell(3, 1, 3), cell(1, 2, 2)])
  const option = find(b)(at(2))
  expect(kind(option)).toBe('chain')
  if (!option.ok) return
  const after = option.pairs.reduce((x, p) => applySwap(x, p.source, p.target), b)
  const teacher = (n: number) => findCell(after, at(n))?.teacher_ids[0]
  expect(teacher(2)).toBe(1)
  expect(teacher(1)).not.toBe(2)
  // 수업이 사라지거나 겹치지 않는다
  const mine = after.days.flatMap((d) =>
    d.cells
      .filter((c) => c.group_id === 1 && c.status !== 'cancelled')
      .flatMap((c) => c.teacher_ids),
  )
  expect(mine.sort()).toEqual([1, 2, 3])
})

it('고른 수업의 교사가 그 시간에 다른 반에 있으면 돌려도 안 되고, 그 반도 함께 바꾼다', () => {
  const b = board([cell(1, 1, 1), cell(2, 1, 2), cell(1, 2, 2), cell(2, 2, 1)])
  expect(kind(find(b)(at(2)))).toBe('together')
})

it('서버만 아는 이유로 막힌 칸은 다른 방법으로도 열지 않는다', () => {
  const b = board([cell(1, 1, 1), cell(2, 1, 2), cell(3, 1, 3)])
  const away = new Map<string, SwapCheck>([[refKey(at(2)), { ok: false, reason: '출장' }]])
  expect(find(b, [at(1)], [away])(at(2))).toEqual({ ok: false, reason: '출장' })
})

it('이어진 두 시간은 마지막 교시를 눌러도 그 앞 칸부터 놓는다', () => {
  const b = board([cell(1, 1, 1), cell(2, 1, 1)])
  const option = find(b, [at(1), at(2)])(at(7))
  expect(option.ok && option.start.period_number).toBe(6)
})

it('점심(4·5교시 사이)에 걸치는지 안다', () => {
  expect([3, 4, 5].map((n) => crossesLunch(at(n), 2))).toEqual([false, true, false])
  expect(crossesLunch(at(4), 1)).toBe(false)
})

it('추천은 바로 되는 가까운 칸부터, 같은 과목과 점심에 걸치는 칸은 뒤로', () => {
  const b = board([cell(1, 1, 1), cell(2, 1, 1), cell(3, 1, 3), cell(4, 1, 4), cell(5, 1, 1)])
  const sources = [at(1), at(2)]
  const mine = new Set(sources.map(refKey))
  const cells = CELLS.filter((c) => !mine.has(refKey(c)))
  const options = findOptions({ board: b, ix: indexBoard(b), sources, cells, answers: [] })
  const starts = suggest(b, sources, options).map((o) => [o.start.date, o.start.period_number])
  expect(starts).toEqual([
    [MON, 3],
    [MON, 6],
    [NEXT, 1],
  ])
})

it('바뀐 뒤 모습에서 수업마다 원래 있던 칸을 알려 준다', () => {
  const b = board([cell(1, 1, 1), cell(2, 1, 2), cell(3, 1, 3), cell(1, 2, 2)])
  const option = find(b)(at(2))
  if (!option.ok) throw new Error(option.reason)
  const { board: after, from } = previewOf(b, option.pairs)
  for (const n of [1, 2, 3]) {
    const now = findCell(after, at(n))
    if (now?.status !== 'cancelled')
      expect(findCell(b, from.get(refKey(at(n)))!)?.subject_id).toBe(now?.subject_id)
  }
  expect(from.get(refKey(at(2)))).toEqual(at(1))
})
