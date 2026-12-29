import { describe, expect, it } from 'vitest'
import { emptyPlan, Grid, slotOf, tidy, type Plan } from './model'
import {
  cellKey,
  editCells,
  parseTable,
  pasteEdits,
  problemCount,
  sheetCells,
  suggest,
  type Edit,
  type Names,
} from './sheet'

// 모두 지어낸 이름
const names: Names = {
  groups: [
    { id: 1, code: '1-1' },
    { id: 2, code: '1-2' },
    { id: 3, code: '2-1' },
  ],
  teachers: [
    { id: 11, name: '가나다', subjects: ['수학'] },
    { id: 12, name: '라마바', subjects: ['국어'] },
    { id: 13, name: '가나라', subjects: ['체육'] },
  ],
  rooms: [
    { id: 101, name: '1-1 교실' },
    { id: 102, name: '1-2 교실' },
    { id: 103, name: '2-1 교실' },
    { id: 201, name: '체육관' },
  ],
  subjects: [
    { id: 21, name: '수학' },
    { id: 22, name: '국어' },
    { id: 23, name: '체육' },
    { id: 24, name: '수학 (심화)' },
  ],
  homeRooms: new Map([
    [1, 101],
    [2, 102],
    [3, 103],
  ]),
}
const at = (groupId: number, slot: number, text: string): Edit => ({ groupId, slot, text })
const type = (plan: Plan, ...edits: Edit[]) => {
  const next = editCells(plan, edits, names)
  // 저장할 때 도는 정리에서 빠지는 배치가 없어야 한다
  expect(tidy(next, names.homeRooms).placed).toEqual(next.placed)
  return next
}
const text = (plan: Plan, groupId: number, slot: number) =>
  sheetCells(plan, names).get(cellKey(groupId, slot))?.text
const problem = (plan: Plan, groupId: number, slot: number) =>
  sheetCells(plan, names).get(cellKey(groupId, slot))?.problem
const empty = emptyPlan(1)

describe('칸에 입력', () => {
  it('과목과 교사를 읽어 수업을 만든다', () => {
    const plan = type(empty, at(1, 0, '수학 가나다'))
    expect(plan.lessons).toEqual([
      { id: 1, groupIds: [1], subjectId: 21, teacherIds: [11], roomId: null, blocks: [1] },
    ])
    expect(plan.placed).toEqual({ '1-0': 0 })
    expect(plan.typed).toBeUndefined()
  })

  it('줄바꿈, 괄호, 띄어쓰기가 있는 과목, 교실, 여러 교사를 읽는다', () => {
    const plan = type(
      empty,
      at(1, 0, '수학\n(가나다)'),
      at(1, 1, '수학(심화) 가나다'),
      at(1, 2, '체육 가나라,라마바 체육관'),
      at(1, 3, '국어 라마바 1-1 교실'),
    )
    expect([0, 1, 2, 3].map((s) => text(plan, 1, s))).toEqual([
      '수학 가나다',
      '수학 (심화) 가나다',
      '체육 라마바, 가나라 체육관',
      '국어 라마바',
    ])
  })

  it('이어진 칸은 한 묶음이 되고 점심에서는 나뉜다', () => {
    const plan = type(empty, ...[2, 3, 4, 5].map((s) => at(1, s, '수학 가나다')))
    expect(plan.lessons[0]!.blocks).toEqual([2, 2])
    expect(plan.placed).toEqual({ '1-0': 2, '1-1': 4 })
  })

  it('이어진 수업의 가운데를 지우면 앞뒤만 남고 고정은 그대로다', () => {
    let plan = type(empty, ...[0, 1, 2].map((s) => at(1, s, '수학 가나다')))
    plan = type({ ...plan, fixed: ['1-0'] }, at(1, 1, ''))
    expect(plan.lessons[0]!.blocks).toEqual([1, 1])
    expect(Object.values(plan.placed).sort()).toEqual([0, 2])
    expect(plan.fixed).toHaveLength(2)
    expect(type(plan, at(1, 0, ''), at(1, 2, '')).lessons).toEqual([])
  })

  it('과목만 적으면 그 반의 같은 과목을 따라간다', () => {
    const plan = type(empty, at(1, 0, '체육 가나라 체육관'), at(1, 7, '체육'), at(2, 9, '체육'))
    expect(text(plan, 1, 7)).toBe('체육 가나라 체육관')
    expect(text(plan, 2, 9)).toBe('체육')
  })

  it('잘린 교사 이름은 그 과목을 맡은 사람으로 가려낸다', () => {
    const plan = type(empty, at(1, 0, '수학 가나'), at(1, 1, '국어 가나'), at(1, 2, '국어 라마'))
    expect(text(plan, 1, 0)).toBe('수학 가나다')
    expect(problem(plan, 1, 1)).toContain('여럿')
    expect(text(plan, 1, 2)).toBe('국어 라마바')
  })

  it('모르는 이름은 적은 그대로 남기고 알려 준다', () => {
    const plan = type(empty, at(1, 0, '물리 가나다'), at(1, 1, '수학 없는이'))
    expect(plan.lessons).toEqual([])
    expect(text(plan, 1, 0)).toBe('물리 가나다')
    expect(problem(plan, 1, 0)).toContain('‘물리’ 과목')
    expect(problem(plan, 1, 1)).toContain('‘없는이’ 선생님')
    expect(problemCount(plan, names)).toBe(2)
  })

  it('겹치면 남겨 두었다가 상대 칸이 비면 들어간다', () => {
    let plan = type(empty, at(1, 0, '수학 가나다'), at(2, 0, '수학 가나다'))
    expect(problem(plan, 2, 0)).toContain('가나다 선생님이 같은 시간에 1-1 수업')
    expect(text(plan, 1, 0)).toBe('수학 가나다')
    plan = type(plan, at(1, 0, ''))
    expect(plan.typed).toBeUndefined()
    expect(text(plan, 2, 0)).toBe('수학 가나다')
  })

  it('두 칸을 한 번에 맞바꿔도 겹치지 않는다', () => {
    const plan = type(empty, at(1, 0, '수학 가나다'), at(2, 0, '국어 라마바'))
    const next = type(plan, at(1, 0, '국어 라마바'), at(2, 0, '수학 가나다'))
    expect(next.typed).toBeUndefined()
    expect(text(next, 1, 0)).toBe('국어 라마바')
  })

  it('같은 교실을 적으면 합반이 되고, 한 반을 지우면 풀린다', () => {
    let plan = type(empty, at(1, 0, '체육 가나라 체육관'), at(2, 0, '체육 가나라 체육관'))
    expect(plan.lessons.map((l) => l.groupIds)).toEqual([[1, 2]])
    plan = type(plan, at(1, 0, ''))
    expect(plan.lessons.map((l) => l.groupIds)).toEqual([[2]])
    expect(plan.placed).toEqual({ [`${plan.lessons[0]!.id}-0`]: 0 })
  })

  it('수업하지 않는 시간과 교사가 안 되는 시간에는 넣지 않는다', () => {
    const plan = type(
      { ...empty, closed: [34], teacherOff: { 11: [0] } },
      at(1, 34, '국어 라마바'),
      at(1, 0, '수학 가나다'),
    )
    expect(plan.lessons).toEqual([])
    expect(problem(plan, 1, 34)).toContain('학교 전체')
    expect(problem(plan, 1, 0)).toContain('수업할 수 없는')
  })

  it('목록에만 있던 시수를 손으로 놓으면 시수가 늘지 않는다', () => {
    const lesson = { groupIds: [1], subjectId: 21, teacherIds: [11], roomId: null }
    const plan = type(
      { ...empty, lessons: [{ id: 5, ...lesson, blocks: [2, 1] }] },
      at(1, 0, '수학'),
    )
    expect(plan.lessons).toEqual([{ id: 5, ...lesson, blocks: [2, 1] }])
    expect(plan.placed).toEqual({ '5-1': 0 })
  })

  it('건드리지 않은 수업은 그대로 둔다', () => {
    const before = type(empty, at(1, 0, '수학 가나다'), at(2, 1, '국어 라마바'))
    const after = type(before, at(1, 3, '체육 가나라'))
    expect(after.lessons.slice(0, 2)).toEqual(before.lessons)
    expect(new Grid(after, names.homeRooms).unplaced()).toEqual([])
  })
})

describe('입력 후보', () => {
  it('이 반에서 쓰는 수업이 먼저, 과목을 적으면 맡은 교사가 먼저 나온다', () => {
    const plan = type(empty, at(2, 0, '수학 가나라'), at(1, 1, '수학 가나다'))
    expect(suggest('수', 1, names, plan).slice(0, 2)).toEqual(['수학 가나다', '수학 가나라'])
    expect(suggest('국어', 1, names, empty)[0]).toBe('국어 라마바')
    expect(suggest('', 1, names, plan)).toEqual([])
  })
})

describe('붙여넣기', () => {
  const cell = { top: 0, bottom: 0, left: 0, right: 0 }
  const paste = (raw: string, range = cell) => pasteEdits(raw, range, names.groups)

  it('칸 안의 줄바꿈과 따옴표를 읽는다', () => {
    expect(parseTable('"수학\n가나다"\t국어\r\n"가 ""나"""\t\r\n')).toEqual([
      ['수학\n가나다', '국어'],
      ['가 "나"', ''],
    ])
  })

  it('고른 칸부터 채우고 표를 벗어난 칸을 센다', () => {
    const { edits, skipped } = paste('수학\t국어\n체육\t', { ...cell, top: 2, bottom: 2, left: 3 })
    expect(edits).toEqual([at(3, 3, '수학'), at(3, 4, '국어')])
    expect(skipped).toBe(1)
  })

  it('한 칸을 복사하면 고른 범위를 모두 채운다', () => {
    expect(paste('수학', { top: 0, bottom: 1, left: 2, right: 3 }).edits).toHaveLength(4)
  })

  it('학급 이름이 있으면 요일·교시 머리글로 자리를 찾는다', () => {
    const raw = [
      '2027학년도 시간표\t\t\t\t\t',
      '학급\t월\t\t화\t\t담임',
      '\t1\t2\t1\t8\t',
      '2학년 1반\t수학\t국어\t체육\t방과후\t',
      '01월 02일\t국어\t\t\t\t라마바',
      '9-9\t수학\t\t\t\t',
    ].join('\n')
    const { edits, skipped } = paste(raw)
    expect(edits.filter((e) => e.text)).toEqual([
      at(3, slotOf(1, 1), '수학'),
      at(3, slotOf(1, 2), '국어'),
      at(3, slotOf(2, 1), '체육'),
      at(2, slotOf(1, 1), '국어'),
    ])
    expect(skipped).toBe(3)
  })

  it('요일만, 교시만, 월1 같은 머리글도 읽는다', () => {
    const slots = (head: string) => paste(`${head}\n1-1\t가\t나\t다\t라`).edits.map((e) => e.slot)
    expect(slots('\t월\t\t화\t')).toEqual([0, 1, 7, 8])
    expect(slots('\t1\t2\t1\t2')).toEqual([0, 1, 7, 8])
    expect(slots('\t월1\t월2\t수요일 3교시\t금7')).toEqual([0, 1, 16, 34])
    expect(slots('\t월\t월\t화\t화')).toEqual([0, 1, 7, 8])
    expect(slots('')).toEqual([0, 1, 2, 3])
  })

  it('과목 줄과 교사 줄이 나뉜 표를 한 칸으로 합친다', () => {
    const { edits } = paste('1-1\t수학\t국어\n\t가나다\t라마바\n1-2\t국어\t\n\t라마바\t')
    expect(edits.map((e) => e.text)).toEqual(['수학 가나다', '국어 라마바', '국어 라마바', ''])
  })
})
