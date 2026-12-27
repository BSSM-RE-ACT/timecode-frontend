import { describe, expect, it } from 'vitest'
import { findCell, indexBoard, refKey } from './board'
import {
  applySwap,
  checkSwap,
  checkWeek,
  findCandidates,
  mergeChecks,
  toChanges,
  toStep,
} from './swap'
import type { BoardRead, BoardCell, CellRef } from '@timecode/api'

const MON = '2026-11-16'
const TUE = '2026-11-17'
const OFF = '2026-11-18'

function cell(
  period_number: number,
  group_id: number,
  subject_id: number,
  teacher: number | number[],
  room_id = group_id,
  extra: Partial<BoardCell> = {},
): BoardCell {
  const lesson = { subject_id, teacher_ids: [teacher].flat(), room_id }
  return {
    ...lesson,
    period_number,
    group_id,
    status: 'normal',
    base: lesson,
    locked: false,
    change_ids: [],
    memo: null,
    version: 'b1.1',
    ...extra,
  }
}
const at = (date: string, period_number: number, group_id = 1): CellRef => ({
  date,
  period_number,
  group_id,
})

function make(mon: BoardCell[], tue: BoardCell[] = []): BoardRead {
  return {
    teachers: [1, 2, 3].map((id) => ({ id, name: `교사${id}` })),
    groups: [1, 2].map((id) => ({
      id,
      code: `1-${id}`,
      name: `1학년 ${id}반`,
      type: 'class' as const,
      grade: 1,
      parent_ids: [],
    })),
    rooms: [
      { id: 1, name: '1-1교실', is_special: false },
      { id: 2, name: '1-2교실', is_special: false },
      { id: 9, name: '실습실', is_special: true },
    ],
    subjects: [1, 2, 3].map((id) => ({ id, name: `과목${id}` })),
    days: [
      { date: MON, day_off: false, cells: mon },
      { date: TUE, day_off: false, cells: tue },
      { date: OFF, day_off: true, cells: [] },
    ],
  }
}
const check = (b: BoardRead, s: CellRef, t: CellRef) => checkSwap(b, indexBoard(b), s, t)
const reason = (b: BoardRead, s: CellRef, t: CellRef) => {
  const r = check(b, s, t)
  return r.ok ? null : r.reason
}

describe('checkSwap', () => {
  it('두 교사가 모두 비면 맞바꾸고, 빈 칸이면 옮긴다', () => {
    const b = make([cell(1, 1, 1, 1), cell(2, 1, 2, 2)])
    expect(check(b, at(MON, 1), at(MON, 2))).toEqual({ ok: true, kind: 'swap' })
    expect(check(b, at(MON, 1), at(TUE, 5))).toEqual({ ok: true, kind: 'move' })
  })

  it('옮기는 교사가 그 시간에 다른 반 수업이 있으면 안 된다', () => {
    const b = make([cell(1, 1, 1, 1), cell(2, 1, 2, 2), cell(2, 2, 1, 1)])
    expect(reason(b, at(MON, 1), at(MON, 2))).toBe('교사1 선생님이 월 2교시에 1-2 수업이 있어요')
  })

  it('되돌아오는 수업의 교사가 겹쳐도 안 된다', () => {
    const b = make([cell(1, 1, 1, 1), cell(1, 2, 2, 2), cell(2, 1, 2, 2)])
    expect(reason(b, at(MON, 1), at(MON, 2))).toBe('교사2 선생님이 월 1교시에 1-2 수업이 있어요')
  })

  it('특별실이 겹치면 안 된다', () => {
    const b = make([cell(1, 1, 1, 1, 9), cell(2, 1, 2, 2), cell(2, 2, 3, 3, 9)])
    expect(reason(b, at(MON, 1), at(MON, 2))).toContain('실습실')
  })

  it('휴강한 다른 반 수업과는 겹치지 않는다', () => {
    const b = make([cell(1, 1, 1, 1), cell(2, 2, 1, 1, 2, { status: 'cancelled' })])
    expect(check(b, at(MON, 1), at(MON, 2)).ok).toBe(true)
  })

  it('고정·행사·휴일·다른 반·같은 칸·교사 여럿은 안 된다', () => {
    const b = make(
      [
        cell(1, 1, 1, 1),
        cell(2, 1, 2, 2, 1, { locked: true }),
        cell(3, 1, 2, 2, 1, { status: 'event' }),
        cell(4, 1, 2, []),
        cell(5, 2, 2, 2),
      ],
      [],
    )
    expect(reason(b, at(MON, 1), at(MON, 2))).toBe('고정된 칸이에요')
    expect(reason(b, at(MON, 2), at(MON, 1))).toBe('고정된 칸이에요')
    expect(reason(b, at(MON, 1), at(MON, 3))).toBe('행사가 있는 칸이에요')
    expect(reason(b, at(MON, 1), at(MON, 4))).toBe('과목과 교사가 정해진 수업만 바꿀 수 있어요')
    expect(reason(b, at(MON, 1), at(OFF, 1))).toBe('수업이 없는 날이에요')
    expect(reason(b, at(MON, 1), at(MON, 5, 2))).toBe('같은 학급 안에서만 바꿀 수 있어요')
    expect(reason(b, at(MON, 1), at(MON, 1))).toBe('같은 칸이에요')
    expect(reason(b, at(MON, 7), at(MON, 1))).toBe('옮길 수업이 없어요')
  })

  it('같은 과목·같은 교사끼리는 바꿀 필요가 없다', () => {
    const b = make([cell(1, 1, 1, 1), cell(2, 1, 1, 1)])
    expect(reason(b, at(MON, 1), at(MON, 2))).toContain('같은 수업')
  })
})

describe('findCandidates', () => {
  it('같은 날 → 맞교체 → 날짜·교시 순으로 정렬한다', () => {
    const b = make([cell(1, 1, 1, 1), cell(6, 1, 2, 2)], [cell(3, 1, 2, 2)])
    const list = findCandidates(b, at(MON, 1), checkWeek(b, indexBoard(b), at(MON, 1)))
    expect(list.slice(0, 3).map((c) => [c.target.date, c.target.period_number, c.kind])).toEqual([
      [MON, 6, 'swap'],
      [MON, 2, 'move'],
      [MON, 3, 'move'],
    ])
    expect(list.find((c) => !c.sameDay)).toMatchObject({ target: at(TUE, 3), kind: 'swap' })
    expect(list.some((c) => c.target.date === OFF)).toBe(false)
  })

  it('서버의 답이 오면 화면에서 계산한 결과보다 먼저 본다', () => {
    const b = make([cell(1, 1, 1, 1)])
    const source = at(MON, 1)
    const target = (n: number, ok: boolean) => ({
      ...at(MON, n),
      version: 'empty',
      kind: 'move' as const,
      ok,
      reason: ok ? null : '출장',
    })
    const local = checkWeek(b, indexBoard(b), source)
    expect(mergeChecks(local, undefined)).toBe(local)
    const checks = mergeChecks(local, {
      source: { ...source, version: 'b1.1' },
      targets: [target(2, true), target(3, false)],
      chains: [],
    })
    expect(findCandidates(b, source, checks).map((c) => c.target)).toEqual([at(MON, 2)])
    const of = (n: number) => checks.get(refKey(at(MON, n)))
    expect(of(3)).toEqual({ ok: false, reason: '출장' })
    expect(of(7)).toEqual({ ok: false, reason: '그날 교시표에 없는 교시예요' })
  })

  it('저장할 때 화면에서 본 칸의 version을 보낸다', () => {
    const b = make([cell(1, 1, 1, 1)])
    expect(toStep(b, at(MON, 1), at(MON, 2))).toEqual({
      source: { ...at(MON, 1), version: 'b1.1' },
      target: { ...at(MON, 2), version: 'empty' },
    })
  })

  it('checkWeek는 자기 칸을 뺀 모든 칸의 결과를 준다', () => {
    const b = make([cell(1, 1, 1, 1)])
    expect(checkWeek(b, indexBoard(b), at(MON, 1)).size).toBe(3 * 7 - 1)
  })
})

describe('applySwap', () => {
  it('두 칸의 수업을 맞바꾸고 원래 수업(base)은 남긴다', () => {
    const b = make([cell(1, 1, 1, 1, 9), cell(2, 1, 2, 2)])
    const after = applySwap(b, at(MON, 1), at(MON, 2))
    expect(findCell(after, at(MON, 1))).toMatchObject({
      subject_id: 2,
      teacher_ids: [2],
      room_id: 1,
      status: 'changed',
      base: { subject_id: 1 },
    })
    expect(findCell(after, at(MON, 2))).toMatchObject({
      subject_id: 1,
      teacher_ids: [1],
      room_id: 9,
    })
    expect(findCell(b, at(MON, 1))?.subject_id).toBe(1)
  })

  it('다른 날 빈 칸으로 옮기면 원래 칸은 휴강이 된다', () => {
    const after = applySwap(make([cell(1, 1, 1, 1)]), at(MON, 1), at(TUE, 4))
    expect(findCell(after, at(MON, 1))?.status).toBe('cancelled')
    expect(findCell(after, at(TUE, 4))).toMatchObject({
      subject_id: 1,
      status: 'changed',
      base: null,
    })
  })
})

describe('두 교사가 함께 가르치는 수업', () => {
  it('두 교사가 같이 옮겨 간다', () => {
    const b = make([cell(1, 1, 1, 1), cell(2, 1, 2, [2, 3])])
    expect(checkSwap(b, indexBoard(b), at(MON, 2), at(MON, 1))).toEqual({ ok: true, kind: 'swap' })
    expect(toChanges(b, at(MON, 2), at(MON, 1), 'p')).toMatchObject([
      { period_number: 2, new_teacher_id: 1, co_teacher_ids: [] },
      { period_number: 1, new_teacher_id: 2, co_teacher_ids: [3] },
    ])
  })

  it('한 명만 겹쳐도 막는다', () => {
    const b = make([cell(1, 1, 1, 1), cell(2, 1, 2, [2, 3]), cell(1, 2, 2, 3)])
    expect(checkSwap(b, indexBoard(b), at(MON, 2), at(MON, 1))).toMatchObject({ ok: false })
  })
})

describe('toChanges', () => {
  it('맞교체는 swap 2건, 이동은 cancel + swap', () => {
    const b = make([cell(1, 1, 1, 1), cell(2, 1, 2, 2)])
    expect(toChanges(b, at(MON, 1), at(MON, 2), 'p')).toMatchObject([
      { period_number: 1, type: 'swap', subject_id: 2, new_teacher_id: 2, swap_pair_id: 'p' },
      { period_number: 2, type: 'swap', subject_id: 1, new_teacher_id: 1, swap_pair_id: 'p' },
    ])
    expect(toChanges(b, at(MON, 1), at(TUE, 1), 'p').map((c) => c.type)).toEqual(['cancel', 'swap'])
  })
})

it('방과후 칸은 교체에서 빠진다', () => {
  const b = make([cell(1, 1, 1, 1), cell(8, 2, 2, 9)])
  expect(check(b, at(MON, 1), at(MON, 8))).toMatchObject({ ok: false })
  expect(check(b, at(MON, 8, 2), at(MON, 2, 2))).toMatchObject({ ok: false })
  expect([...checkWeek(b, indexBoard(b), at(MON, 1)).keys()].some((k) => k.includes('|8|'))).toBe(
    false,
  )
})
