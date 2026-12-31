import { describe, expect, it } from 'vitest'
import type { BoardCell, BoardRead, ChangeRead } from '@timecode/api'
import { indexBoard, refKey } from '../../timetable/board'
import {
  brokenRun,
  busyAt,
  cancelChanges,
  changedDates,
  changedSince,
  checkRun,
  editChanges,
  lessonRun,
  lessonsAt,
  markOf,
  revertible,
  roomChanges,
  substituteChanges,
  weeklyRooms,
  withMates,
} from './cellChange'
import { previewDay } from './changeForm'

const [MON, TUE] = ['2026-11-16', '2026-11-17']
const cell = (
  period_number: number,
  group_id: number,
  subject_id: number,
  teacher: number,
  patch: Partial<BoardCell> = {},
): BoardCell => {
  const lesson = { subject_id, teacher_ids: [teacher], room_id: group_id }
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
// 1반 월: 1 국어, 2~4 실습, 5 수학 / 화: 1~3 서로 다른 수업, 4~5 체육
const board = (extra: BoardCell[] = []): BoardRead => ({
  teachers: [],
  rooms: [],
  subjects: [],
  groups: [],
  days: [
    {
      date: MON,
      day_off: false,
      cells: [
        cell(1, 1, 10, 100),
        ...[2, 3, 4].map((n) => cell(n, 1, 20, 200)),
        cell(5, 1, 30, 300),
      ],
    },
    {
      date: TUE,
      day_off: false,
      cells: [
        cell(1, 1, 40, 400),
        cell(2, 1, 50, 500),
        cell(3, 1, 60, 600),
        cell(4, 1, 70, 700),
        cell(5, 1, 70, 700),
        ...extra,
      ],
    },
  ],
})
const at = (date: string, period_number: number) => ({ date, period_number, group_id: 1 })
const periods = (b: BoardRead, date: string, n: number) =>
  lessonRun(b, at(date, n)).map((r) => r.period_number)

describe('lessonRun', () => {
  it('가운데 칸을 눌러도 이어진 실습 전체를 찾는다', () => {
    expect(periods(board(), MON, 3)).toEqual([2, 3, 4])
    expect(periods(board(), MON, 1)).toEqual([1])
  })
  it('고정된 칸에서 끊고, 빈 칸은 그 칸만', () => {
    const b = board()
    b.days[0]!.cells[3]!.locked = true
    expect(periods(b, MON, 2)).toEqual([2, 3])
    expect(periods(b, MON, 7)).toEqual([7])
  })
})

describe('checkRun', () => {
  const check = (
    b: BoardRead,
    start: ReturnType<typeof at>,
    answers?: Parameters<typeof checkRun>[4],
  ) => checkRun(b, indexBoard(b), lessonRun(b, at(MON, 2)), start, answers)

  it('세 칸이 모두 되면 교체할 수 있다', () => {
    expect(check(board(), at(TUE, 1))).toEqual({ ok: true, kind: 'swap' })
  })
  it('한 칸이라도 교사가 겹치면 안 된다', () => {
    expect(check(board([cell(3, 2, 20, 200)]), at(TUE, 1)).ok).toBe(false)
  })
  it('교시가 모자라거나 지금 자리와 겹치면 안 된다', () => {
    expect(check(board(), at(TUE, 6)).ok).toBe(false)
    expect(check(board(), at(MON, 3)).ok).toBe(false)
  })
  it('서버가 안 된다고 한 칸은 화면 계산보다 우선한다', () => {
    const key = `${TUE}|2|1`
    const answers = [undefined, new Map([[key, { ok: false as const, reason: '출장' }]])]
    expect(check(board(), at(TUE, 1), answers)).toEqual({ ok: false, reason: '출장' })
  })
})

it('brokenRun 은 이어진 수업의 일부만 바꿀 때 그 길이를 준다', () => {
  expect(brokenRun(board(), at(MON, 3), 1)).toBe(3)
  expect(brokenRun(board(), at(MON, 2), 3)).toBe(0)
  expect(brokenRun(board(), at(TUE, 3), 2)).toBe(2)
})

describe('결보강·수업변경', () => {
  const cells = board().days[0]!.cells
  const one = [at(MON, 2)]

  it('결보강은 교시마다 1건이고 과목은 그대로다', () => {
    const changes = substituteChanges(lessonRun(board(), at(MON, 2)), 200, 900)
    expect(changes).toHaveLength(3)
    const after = previewDay(cells, changes, MON)[1]!
    expect([after.subject_id, after.teacher_ids]).toEqual([20, [900]])
  })
  it('팀티칭 결보강은 빠지는 교사만 바뀐다', () => {
    const team = [cell(2, 1, 20, 0, { teacher_ids: [200, 201] })]
    const after = previewDay(team, substituteChanges(one, 201, 900), MON)[0]!
    expect(after.teacher_ids).toEqual([200, 900])
  })
  it('과목만 바꾸면 교사는 그대로, 교실만 바꾸면 교실변경', () => {
    const old = cells[1]!
    const subject = editChanges(one, old, { subjectId: 99, teacherId: 200, roomId: 1 })
    const after = previewDay(cells, subject, MON)[1]!
    expect([after.subject_id, after.teacher_ids]).toEqual([99, [200]])
    expect(editChanges(one, old, { subjectId: 20, teacherId: 200, roomId: 8 })).toMatchObject([
      { type: 'room', room_id: 8 },
    ])
  })
  it('교사가 없는 수업도 교실만 바꿀 수 있다', () => {
    const old = { ...cells[1]!, teacher_ids: [] }
    expect(editChanges(one, old, { subjectId: 20, teacherId: null, roomId: 8 })).toMatchObject([
      { type: 'room', room_id: 8 },
    ])
  })
  it('바뀐 게 없거나 덜 채우면 빈 배열', () => {
    expect(editChanges(one, cells[1], { subjectId: 20, teacherId: 200, roomId: 1 })).toEqual([])
    expect(editChanges(one, undefined, { subjectId: 20, teacherId: null, roomId: null })).toEqual(
      [],
    )
  })
  it('빈 시간에 넣을 때는 과목과 교사를 모두 보낸다', () => {
    expect(
      editChanges([at(MON, 6)], undefined, { subjectId: 20, teacherId: 200, roomId: null }),
    ).toMatchObject([{ type: 'substitute', subject_id: 20, new_teacher_id: 200, group_id: 1 }])
  })
})

it('markOf·revertible 은 마지막에 걸린 변경을 따른다', () => {
  const change = (id: number, patch: Partial<ChangeRead>) =>
    [id, { id, scope: 'group', period_number: 1, ...patch } as ChangeRead] as const
  const changes = new Map([
    change(1, { type: 'swap' }),
    change(2, { type: 'substitute' }),
    change(3, { type: 'cancel', swap_pair_id: 'x' }),
    change(4, { type: 'event', scope: 'all' }),
  ])
  const c = (status: BoardCell['status'], change_ids: number[]) =>
    cell(1, 1, 10, 100, { status, change_ids })
  expect(markOf(c('normal', []), changes)).toBeNull()
  expect(markOf(c('changed', [1, 2]), changes)).toBe('결보강')
  expect(markOf(c('cancelled', [3]), changes)).toBe('교체')
  expect(markOf(c('event', [4]), changes)).toBe('행사')
  expect(revertible(c('changed', [1, 2]), changes)?.id).toBe(2)
  expect(revertible(c('event', [4]), changes)).toBeNull()
})

it('이어진 수업은 교시마다 휴강 1건씩 만든다', () => {
  expect(cancelChanges(lessonRun(board(), at(MON, 3)))).toEqual(
    [2, 3, 4].map((n) => ({ ...at(MON, n), scope: 'group', type: 'cancel' })),
  )
})

it('고른 뒤 수업이 달라진 칸만 찾고, 고정만 바뀐 칸은 그대로 본다', () => {
  const of = (cells: BoardCell[]): BoardRead => ({
    teachers: [],
    rooms: [],
    subjects: [],
    groups: [],
    days: [{ date: MON, day_off: false, cells }],
  })
  const refs = [1, 2, 3, 4].map((period_number) => ({ date: MON, period_number, group_id: 1 }))
  const seen = lessonsAt(of([1, 2, 3].map((n) => cell(n, 1, 1, 1))), refs)
  const now = of([cell(1, 1, 1, 1, { locked: true }), cell(2, 1, 1, 2), cell(4, 1, 1, 1)])
  expect([...changedSince(now, seen)]).toEqual(refs.slice(1).map(refKey))
})

it('교실만 바꾸면 합반인 반도 함께, 다른 수업이 쓰는 교실은 찾아 준다', () => {
  const joint = { room_id: 5 }
  const day: BoardRead = {
    teachers: [],
    rooms: [],
    subjects: [],
    groups: [],
    days: [
      {
        date: MON,
        day_off: false,
        cells: [cell(1, 1, 10, 100, joint), cell(1, 2, 10, 100, joint), cell(1, 3, 20, 200)],
      },
    ],
  }
  const cells = withMates(day, [at(MON, 1)])
  expect(cells.map((c) => c.group_id)).toEqual([1, 2])
  expect(roomChanges(day, cells, 8)).toMatchObject([
    { type: 'room', group_id: 1, room_id: 8 },
    { type: 'room', group_id: 2, room_id: 8 },
  ])
  expect(roomChanges(day, cells, 5)).toEqual([])
  expect(busyAt(day, cells).map((c) => c.room_id)).toEqual([3])
})

it('매주 바꿀 때는 이 날만 바뀐 교실이 아니라 매주 쓰는 교실을 본다', () => {
  const day = board([
    cell(1, 2, 10, 100, { status: 'changed', room_id: 9 }), // 이 날만 9번 교실
    cell(1, 3, 20, 200, { status: 'cancelled' }),
    cell(2, 4, 20, 200),
  ])
  expect([...weeklyRooms(day, [at(TUE, 1)])]).toEqual([
    [2, 2],
    [3, 3],
  ])
})

describe('changedDates', () => {
  const changed = (group: number) => cell(6, group, 10, 100, { status: 'changed' })
  it('바뀐 수업이 있는 날만 알려 준다', () => {
    expect(changedDates(board(), [{ id: 1 }])).toEqual([])
    expect(changedDates(board([changed(1)]), [{ id: 1 }])).toEqual([TUE])
  })
  it('보고 있지 않은 반의 변경은 세지 않는다', () => {
    expect(changedDates(board([changed(2)]), [{ id: 1 }])).toEqual([])
  })
})
