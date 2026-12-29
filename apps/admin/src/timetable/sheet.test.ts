import { expect, it } from 'vitest'
import type { BoardCell, BoardRead } from '@timecode/api'
import {
  addTargets,
  parseTargets,
  pickClasses,
  printUrl,
  sheetCells,
  sheetPeriods,
  shortName,
  sheetTitle,
} from './sheet'

const D = '2026-11-16'
const cell = (
  period_number: number,
  group_id: number,
  teacher: number,
  extra: Partial<BoardCell> = {},
): BoardCell => {
  const lesson = { subject_id: teacher, teacher_ids: [teacher], room_id: null }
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
const base = (teacher: number) => ({ subject_id: teacher, teacher_ids: [teacher], room_id: null })
const board = (cells: BoardCell[]): BoardRead => ({
  teachers: [],
  groups: [],
  rooms: [],
  subjects: [],
  days: [{ date: D, day_off: false, cells }],
})

it('학급 시간표는 그 학급 칸만 담는다', () => {
  const cells = sheetCells(board([cell(1, 1, 1), cell(1, 2, 2)]), { kind: 'group', id: 1 })
  expect([...cells.keys()]).toEqual([`${D}|1`])
  expect(cells.get(`${D}|1`)).toHaveLength(1)
})

it('교사 시간표에는 맡은 수업과, 넘어가서 빈 칸이 함께 나온다', () => {
  const cells = sheetCells(
    board([
      cell(1, 1, 2, { status: 'changed', base: base(1) }), // 1번 교사 수업이 2번에게
      cell(2, 1, 1, { status: 'changed', base: base(2) }),
      cell(3, 1, 1, { status: 'cancelled' }),
    ]),
    { kind: 'teacher', id: 1 },
  )
  expect([...cells].map(([k, v]) => [k, v.map((x) => x.lost)])).toEqual([
    [`${D}|1`, [true]],
    [`${D}|2`, [false]],
    [`${D}|3`, [true]],
  ])
})

it('같은 시간에 새 수업을 맡았으면 넘어간 수업은 뺀다', () => {
  const cells = sheetCells(
    board([cell(1, 1, 2, { status: 'changed', base: base(1) }), cell(1, 2, 1)]),
    { kind: 'teacher', id: 1 },
  )
  expect(cells.get(`${D}|1`)?.map((x) => [x.cell.group_id, x.lost])).toEqual([[2, false]])
})

it('인쇄 주소를 만들고 다시 읽는다. 잘못된 값은 버린다', () => {
  const targets = [
    { kind: 'group' as const, id: 2 },
    { kind: 'teacher' as const, id: 3 },
    { kind: 'teacher' as const, id: 5 },
  ]
  const url = printUrl(D, targets)
  expect(url).toBe(`/timetable/print?week=${D}&groups=2&teachers=3,5`)
  expect(parseTargets(new URLSearchParams(url.split('?')[1]))).toEqual(targets)
  expect(parseTargets(new URLSearchParams('groups=1,1,x,-2,'))).toEqual([{ kind: 'group', id: 1 }])
})

it('방과후 수업이 있을 때만 방과후1·2 줄이 붙는다', () => {
  const b = board([cell(1, 1, 1), cell(8, 101, 5), cell(9, 101, 5)])
  expect(sheetPeriods(sheetCells(b, { kind: 'group', id: 1 }))).toHaveLength(7)
  expect(sheetPeriods(sheetCells(b, { kind: 'teacher', id: 5 })).slice(7)).toEqual([8, 10])
})

it('학급을 하나, 학년 전체, 전체로 고른다', () => {
  const classes = [
    { id: 1, grade: 1 },
    { id: 2, grade: 1 },
    { id: 3, grade: 2 },
  ]
  const ids = (value: string) => pickClasses(classes, value).map((t) => t.id)
  expect(ids('3')).toEqual([3])
  expect(ids('grade:1')).toEqual([1, 2])
  expect(ids('all')).toEqual([1, 2, 3])
  expect(ids('')).toEqual([])
})

it('이미 고른 학급은 두 번 넣지 않고, 같은 번호의 교사는 그대로 둔다', () => {
  const group = (id: number) => ({ kind: 'group' as const, id })
  const teacher = { kind: 'teacher' as const, id: 1 }
  expect(addTargets([group(2), teacher], [group(1), group(2)])).toEqual([
    teacher,
    group(1),
    group(2),
  ])
})

it('PDF 파일 이름에 학급과 주를 적는다', () => {
  expect(sheetTitle(['1학년 1반'], D)).toBe(`1학년 1반 시간표 ${D}`)
  expect(sheetTitle(['1학년 1반', '1학년 2반'], D)).toBe(`1학년 1반 외 1개 시간표 ${D}`)
})

it('과목·교사 이름은 앞 두 글자만 쓴다', () => {
  expect(['컴퓨터구조', '국어', '홍길동', '물 리', ''].map(shortName)).toEqual([
    '컴퓨',
    '국어',
    '홍길',
    '물리',
    '',
  ])
})
