import { expect, it } from 'vitest'
import type { BoardCell, BoardRead, CellRef } from '@timecode/api'
import { findCell, hasLesson, indexBoard } from '../../timetable/board'
import { checkWeek, type SwapCheck } from '../../timetable/swap'
import { pairsOf, planKey, planMoves } from './moveDay'
import { previewOf } from './options'

const MON = '2026-11-16'
const TUE = '2026-11-17'
const NEXT = '2026-11-23'
const at = (period_number: number, date = MON, group_id = 1): CellRef => ({
  date,
  period_number,
  group_id,
})
/** 과목 번호 = 교사 번호 */
const cell = (period_number: number, teacher: number, group_id = 1): BoardCell => {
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
const full = (from: number) => [1, 2, 3, 4, 5, 6, 7].map((n) => cell(n, from + n))
const board = (mon: BoardCell[], tue: BoardCell[], next: BoardCell[] = full(30)): BoardRead => ({
  teachers: [],
  rooms: [],
  subjects: [],
  groups: [],
  days: [
    { date: MON, day_off: false, cells: mon },
    { date: TUE, day_off: false, cells: tue },
    { date: NEXT, day_off: false, cells: next },
  ],
})
const plan = (
  b: BoardRead,
  sources: CellRef[],
  passed?: (at: CellRef) => boolean,
  count?: number,
  absent?: number,
) => {
  const checks: Map<string, SwapCheck>[] = sources.map((s) => checkWeek(b, indexBoard(b), s))
  return planMoves({ board: b, sources, checks, absent, passed, count })
}
const targets = (p: ReturnType<typeof planMoves>[number]) =>
  pairsOf(p).map(({ target: t }) => `${t.date} ${t.period_number}`)

it('이어지지 않은 수업들을 다른 날의 서로 다른 빈 시간으로 옮긴다', () => {
  const tue = full(10).filter((c) => ![2, 5, 7].includes(c.period_number))
  const b = board([cell(1, 1), cell(2, 2), cell(3, 3)], tue)
  const [first] = plan(b, [at(1), at(2), at(3)])
  expect(first!.clears).toBe(true)
  expect(targets(first!).sort()).toEqual([`${TUE} 2`, `${TUE} 5`, `${TUE} 7`])
  const after = previewOf(b, pairsOf(first!)).board
  expect([1, 2, 3].some((n) => hasLesson(findCell(after, at(n))))).toBe(false)
})

it('비울 자리가 모자라면 다른 날 수업과 맞바꾼다', () => {
  const b = board([cell(1, 1), cell(2, 2)], full(10))
  const plans = plan(b, [at(1), at(2)])
  expect(plans.length).toBeGreaterThan(0)
  expect(plans.every((p) => !p.clears && !p.left.length)).toBe(true)
  expect(targets(plans[0]!).every((t) => t.startsWith(TUE))).toBe(true)
})

it('이어진 수업은 이어서 옮기고, 이을 자리가 없을 때만 나눈다', () => {
  const run = [cell(1, 1), cell(2, 1), cell(3, 1)]
  const sources = [at(1), at(2), at(3)]
  const without = (...periods: number[]) =>
    full(10).filter((c) => !periods.includes(c.period_number))
  const [joined] = plan(board(run, without(5, 6, 7)), sources)
  expect(joined!.moves).toHaveLength(1)
  expect(joined!.moves[0]!.start).toEqual(at(5, TUE))
  const [split] = plan(board(run, without(1, 4, 7)), sources)
  expect(split!.moves).toHaveLength(3)
  expect(split!.clears).toBe(true)
})

it('교사가 다른 반 수업을 하는 시간과 지난 시간에는 옮기지 않는다', () => {
  const tue = [...full(10).filter((c) => c.period_number < 6), cell(6, 1, 2)]
  const b = board([cell(1, 1)], tue)
  expect(targets(plan(b, [at(1)])[0]!)).toEqual([`${TUE} 7`])
  const past = plan(b, [at(1)], (t) => t.date === TUE)
  expect(past.flatMap(targets).some((t) => t.startsWith(TUE))).toBe(false)
})

it('같은 날로는 옮기지 않고, 추천끼리 겹치지 않는다', () => {
  const b = board([cell(1, 1), cell(2, 2)], full(10).slice(0, 3))
  const plans = plan(b, [at(1), at(2)], undefined, 6)
  expect(plans).toHaveLength(6)
  expect(new Set(plans.map(planKey)).size).toBe(6)
  expect(plans.flatMap(targets).some((t) => t.startsWith(MON))).toBe(false)
})

it('옮길 곳이 없는 수업은 남기고 나머지만 권한다', () => {
  const busy = [1, 2, 3, 4, 5, 6, 7].map((n) => cell(n, 1, 2))
  const b = board([cell(1, 1), cell(2, 2)], [...full(10), ...busy], [...full(30), ...busy])
  const [first] = plan(b, [at(1), at(2)])
  expect(first!.left).toEqual([at(1)])
  expect(first!.moves).toHaveLength(1)
})

it('한 선생님의 여러 반 수업은 서로 다른 시간으로 옮긴다', () => {
  // 1반과 2반 모두 화요일 6교시만 비어 있어 한 반은 다음 주로 간다
  const busy = (group: number, from: number) =>
    full(from)
      .filter((c) => c.period_number !== 6)
      .map((c) => ({ ...c, group_id: group, room_id: group }))
  const b = board(
    [cell(1, 1, 1), cell(2, 1, 2)],
    [...busy(1, 10), ...busy(2, 20)],
    [...busy(1, 30), ...busy(2, 40)],
  )
  const [first] = plan(b, [at(1), at(2, MON, 2)], undefined, 3, 1)
  expect(first!.clears).toBe(true)
  expect(targets(first!).sort()).toEqual([`${TUE} 6`, `${NEXT} 6`])
})

it('빠지는 선생님의 다른 수업이 그날로 들어오지 않는다', () => {
  const tue = full(10)
  // 화요일 1교시는 같은 선생님(1)의 다른 과목
  tue[0] = { ...tue[0]!, teacher_ids: [1], subject_id: 99 }
  const b = board([cell(1, 1)], tue)
  expect(targets(plan(b, [at(1)])[0]!)).toEqual([`${TUE} 1`])
  const plans = plan(b, [at(1)], undefined, 9, 1)
  expect(plans.flatMap(targets)).not.toContain(`${TUE} 1`)
})

it('합반 수업은 두 반을 같은 시간으로 함께 옮긴다', () => {
  const joint = (group: number) => ({ ...cell(1, 1, group), room_id: 9 })
  const tue = [1, 2].flatMap((g) =>
    full(g * 10)
      .filter((c) => c.period_number !== 4 && c.period_number !== g)
      .map((c) => ({ ...c, group_id: g, room_id: g })),
  )
  const b = board([joint(1), joint(2)], tue, [])
  const [first] = plan(b, [at(1), at(1, MON, 2)], undefined, 1, 1)
  expect(targets(first!)).toEqual([`${TUE} 4`, `${TUE} 4`])
  expect(first!.moves).toHaveLength(1)
})
