import { expect, it } from 'vitest'
import { apply, optionsFor } from './board'
import { emptyPlan, Grid, type PlanLesson } from './model'

const lesson = (id: number, blocks: number[]): PlanLesson => ({
  id,
  groupIds: [1],
  subjectId: id,
  teacherIds: [id],
  roomId: null,
  blocks,
})
const grid = (placed: Record<string, number>, fixed: string[] = []) =>
  new Grid(
    {
      ...emptyPlan(1),
      lessons: [lesson(1, [3]), lesson(2, [1, 1])],
      closed: [34],
      placed,
      fixed,
    },
    new Map(),
  )

it('누른 칸이 묶음의 가운데여도 놓을 자리를 찾는다', () => {
  const g = grid({ '1-0': 0 })
  const options = optionsFor(g, 0)
  // 화 7교시를 누르면 화 5~7교시
  expect(options[13]).toEqual({ ok: true, start: 11, swaps: false })
  // 금 7교시가 쉬는 시간이면 금 5~7교시는 안 된다
  expect(options[33]).toMatchObject({ ok: false, why: { kind: 'closed' } })
  expect(apply(g, 0, options[13]!)).toBe(true)
  expect(g.at[0]).toBe(11)
})

it('빈 칸, 맞바꾸기, 안 되는 이유를 구분하고 배치는 그대로 둔다', () => {
  const g = grid({ '1-0': 0, '2-0': 7, '2-1': 20 })
  const options = optionsFor(g, 1)
  expect(options[9]).toEqual({ ok: true, start: 9, swaps: false })
  expect(options[0]).toMatchObject({ ok: true, swaps: true })
  expect(options[20]).toMatchObject({ ok: false, why: { kind: 'same' } })
  expect(g.at).toEqual([0, 7, 20])

  const pinned = optionsFor(grid({ '1-0': 0, '2-0': 7 }, ['1-0']), 1)
  expect(pinned[0]).toMatchObject({ ok: false, why: { kind: 'stuck', cards: [0] } })
  // 아직 놓지 않은 수업은 바꿀 자리가 없어 빈 칸에만 놓는다
  expect(optionsFor(grid({ '1-0': 0 }), 1)[0]).toMatchObject({ ok: false, why: { kind: 'busy' } })
})
