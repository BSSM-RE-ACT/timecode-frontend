import { describe, expect, it } from 'vitest'
import type { BaseSlotRead } from '@timecode/api'
import {
  editLesson,
  emptyPlan,
  Grid,
  parseBlocks,
  planFromSlots,
  removeLesson,
  saveLesson,
  shortages,
  slotOf,
  spanOf,
  tidy,
  toPlanSlots,
  type Plan,
  type PlanLesson,
} from './model'

const HOME = new Map([
  [1, 101],
  [2, 102],
])
const lesson = (id: number, over: Partial<PlanLesson> = {}): PlanLesson => ({
  id,
  groupIds: [1],
  subjectId: id,
  teacherIds: [id],
  roomId: null,
  blocks: [1],
  ...over,
})
const plan = (lessons: PlanLesson[], over: Partial<Plan> = {}): Plan => ({
  ...emptyPlan(1),
  lessons,
  ...over,
})
let seq = 0
const slot = (weekday: number, period: number, over: Partial<BaseSlotRead> = {}): BaseSlotRead => ({
  id: ++seq,
  version: 1,
  term_id: 1,
  weekday,
  period_number: period,
  subject_id: 1,
  room_id: null,
  effective_from: '2026-08-17',
  effective_to: null,
  group_ids: [1],
  teacher_ids: [1],
  ...over,
})

describe('수업 묶음', () => {
  it('3+1 같은 글자를 읽는다', () => {
    expect(parseBlocks('1+3')).toEqual([3, 1])
    expect(parseBlocks('2, 1 1')).toEqual([2, 1, 1])
    for (const bad of ['', '0', '5', '2+가', '1.5']) expect(parseBlocks(bad)).toBeNull()
  })

  it('점심시간과 하루의 끝을 넘지 않는다', () => {
    expect(spanOf(slotOf(1, 2), 3)).toEqual([1, 2, 3])
    expect(spanOf(slotOf(1, 3), 3)).toBeNull()
    expect(spanOf(slotOf(1, 5), 3)).toEqual([4, 5, 6])
    expect(spanOf(slotOf(1, 7), 2)).toBeNull()
  })
})

describe('기본 시간표에서 불러오기', () => {
  it('이어진 교시를 한 묶음으로 만들고 그대로 다시 저장할 수 있다', () => {
    const slots = [
      ...[2, 3, 4, 5].map((p) => slot(1, p)),
      slot(3, 1),
      slot(3, 1, { group_ids: [2], subject_id: 2, teacher_ids: [2] }),
    ]
    const loaded = planFromSlots(1, slots, '2026-12-28', HOME)
    expect(loaded.lessons.map((l) => l.blocks)).toEqual([[3, 1, 1], [1]])
    const back = toPlanSlots(loaded).map((s) => [s.weekday, s.period_number, s.group_ids[0]])
    expect(back.sort()).toEqual(
      slots.map((s) => [s.weekday, s.period_number, s.group_ids[0]]).sort(),
    )
    // 아무도 수업하지 않던 시간은 수업 없는 시간이 된다
    expect(loaded.closed).toContain(slotOf(5, 7))
    expect(loaded.closed).not.toContain(slotOf(1, 2))
  })

  it('방과후와 그날 쓰지 않는 칸은 빼고, 따로 저장된 합반은 한 수업으로 합친다', () => {
    const loaded = planFromSlots(
      1,
      [
        slot(1, 8),
        slot(1, 1, { effective_to: '2026-10-01' }),
        slot(2, 1, { room_id: 9 }),
        slot(2, 1, { room_id: 9, group_ids: [2] }),
        slot(2, 2, { room_id: 101 }), // 홈교실을 직접 적은 칸
      ],
      '2026-12-28',
      HOME,
    )
    expect(loaded.lessons.map((l) => [l.groupIds, l.roomId])).toEqual([
      [[1, 2], 9],
      [[1], null],
    ])
  })
})

describe('배치판', () => {
  it('학급·교사·교실 겹침과 안 되는 시간을 구분한다', () => {
    const grid = new Grid(
      plan(
        [
          lesson(1),
          lesson(2), // 같은 학급
          lesson(3, { groupIds: [2], teacherIds: [1] }), // 같은 교사
          lesson(4, { groupIds: [2], roomId: 101 }), // 1반 홈교실을 쓴다
          lesson(5, { groupIds: [2] }), // 상관없음
        ],
        { placed: { '1-0': 0 }, closed: [6], teacherOff: { 5: [1] } },
      ),
      HOME,
    )
    for (const c of [1, 2, 3]) expect(grid.blocked(c, 0)).toEqual({ kind: 'busy', cards: [0] })
    expect(grid.blocked(4, 0)).toBeNull()
    expect(grid.blocked(4, 6)).toEqual({ kind: 'closed' })
    expect(grid.blocked(4, 1)).toEqual({ kind: 'off', teacherId: 5 })
  })

  it('길이가 다른 수업과도 자리를 맞바꾸고 되돌린다', () => {
    const p = plan([lesson(1, { blocks: [2] }), lesson(2), lesson(3)], {
      placed: { '1-0': 0, '2-0': 7, '3-0': 8 },
    })
    const grid = new Grid(p, HOME)
    const undo = grid.swap(0, 7)!
    expect(grid.at).toEqual([7, 0, 1])
    grid.undo(undo)
    expect(grid.at).toEqual([0, 7, 8])
    expect(grid.toPlan()).toEqual(p)
  })

  it('고정한 수업이나 다른 반에서 막히면 바꾸지 않고 그대로 둔다', () => {
    const lessons = [lesson(1), lesson(2), lesson(3, { groupIds: [2], teacherIds: [2] })]
    const placed = { '1-0': 0, '2-0': 1, '3-0': 0 }
    // 2번 수업의 교사는 0에 다른 반 수업이 있다
    const grid = new Grid(plan(lessons, { placed }), HOME)
    expect(grid.swap(0, 1)).toBeNull()
    expect(grid.at).toEqual([0, 1, 0])
    const fixed = new Grid(plan(lessons.slice(0, 2), { placed, fixed: ['2-0'] }), HOME)
    expect(fixed.swap(0, 1)).toBeNull()
  })
})

describe('고치기', () => {
  it('교사를 바꿔 겹치게 된 배치만 빠진다', () => {
    const p = plan([lesson(1), lesson(2, { groupIds: [2] }), lesson(3)], {
      placed: { '1-0': 0, '2-0': 0, '3-0': 1 },
      fixed: ['1-0'],
    })
    const next = tidy(saveLesson(p, lesson(2, { groupIds: [2], teacherIds: [1] })), HOME)
    expect(next.placed).toEqual({ '1-0': 0, '3-0': 1 })
    expect(next.fixed).toEqual(['1-0'])
  })

  it('묶음을 바꾸거나 지우면 그 수업의 배치가 빠진다', () => {
    const p = plan([lesson(1), lesson(11)], { placed: { '1-0': 0, '11-0': 1 } })
    expect(saveLesson(p, lesson(1, { blocks: [2] })).placed).toEqual({ '11-0': 1 })
    expect(removeLesson(p, 1)).toMatchObject({ placed: { '11-0': 1 }, lessons: [{ id: 11 }] })
  })

  it('시수가 쓸 수 있는 시간보다 많으면 알려 준다', () => {
    const closed = Array.from({ length: 30 }, (_, i) => i)
    const p = plan([lesson(1, { blocks: [2, 2] })], { closed, teacherOff: { 1: [29, 30, 31] } })
    expect(shortages(p, HOME)).toEqual([{ resource: 't1', hours: 4, room: 3 }])
  })
})

describe('여러 반의 수업을 함께 고치기', () => {
  const values = { subjectId: 5, teacherIds: [9], roomId: null, blocks: [1] }
  const of = (id: number, groupIds: number[], over: Partial<PlanLesson> = {}) =>
    lesson(id, { ...values, groupIds, ...over })
  const four = [1, 2, 3, 4].map((g) => of(g, [g]))
  const perGroup = (p: Plan) =>
    [1, 2, 3, 4].map(
      (g) => p.lessons.filter((l) => l.subjectId === 5 && l.groupIds.includes(g)).length,
    )

  it('합반으로 묶으면 다른 반의 원래 수업이 남지 않는다', () => {
    const start = plan([...four, lesson(8, { groupIds: [2] })], { placed: { '1-0': 3, '2-0': 4 } })
    const next = editLesson(start, four[0]!, values, [1, 2, 3, 4], true)
    expect(perGroup(next)).toEqual([1, 1, 1, 1])
    expect(next.lessons.map((l) => l.id)).toEqual([1, 8])
    expect(next.placed).toEqual({ '1-0': 3 })
  })

  it('반마다 다른 선생님이 가르쳐도 같은 과목이 하나뿐이면 함께 묶는다', () => {
    const start = plan(four.map((l) => ({ ...l, teacherIds: [l.id] })))
    const next = editLesson(start, start.lessons[0]!, values, [1, 2, 3, 4], true)
    expect(perGroup(next)).toEqual([1, 1, 1, 1])
  })

  it('합반이 아니어도 반마다 원래 수업을 고치고 놓인 자리는 지킨다', () => {
    const start = plan(four, { placed: { '2-0': 4, '3-0': 5 } })
    const next = editLesson(start, four[2]!, { ...values, teacherIds: [7] }, [1, 2, 3], false)
    expect(perGroup(next)).toEqual([1, 1, 1, 1])
    expect(next.lessons.map((l) => l.teacherIds[0])).toEqual([7, 7, 7, 9])
    expect(next.placed).toEqual(start.placed)
  })

  it('이미 다른 합반에 있던 학급은 그 합반에서 빠진다', () => {
    const start = plan([of(1, [1]), of(2, [2, 3])])
    const next = editLesson(start, start.lessons[0]!, values, [1, 2], true)
    expect(next.lessons.map((l) => l.groupIds)).toEqual([[1, 2], [3]])
  })

  it('같은 과목을 여러 선생님이 나눠 맡은 반은 교사가 같은 수업만 바꾼다', () => {
    const start = plan([of(1, [1]), of(2, [2]), of(3, [2], { teacherIds: [8] })])
    const next = editLesson(start, start.lessons[0]!, values, [1, 2], true)
    expect(next.lessons.map((l) => [l.id, l.groupIds])).toEqual([
      [1, [1, 2]],
      [3, [2]],
    ])
  })
})
