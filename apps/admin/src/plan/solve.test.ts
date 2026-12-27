import { describe, expect, it } from 'vitest'
import { emptyPlan, Grid, slotOf, toPlanSlots, type Plan, type PlanLesson } from './model'
import { rowCost, solve, type SolveOptions } from './solve'

const run = (plan: Plan, home: Map<number, number>, over: Partial<SolveOptions> = {}) => {
  const steps = solve(plan, home, { fresh: true, seed: 1, polishSteps: 20_000, ...over })
  for (;;) {
    const r = steps.next()
    if (r.done) return r.value
  }
}

/** 저장할 칸을 처음부터 다시 세어 겹치는 것이 없는지 본다 (배치판 코드를 믿지 않는다) */
function clashes(plan: Plan, home: Map<number, number>) {
  const seen = new Set<string>()
  const found: string[] = []
  for (const s of toPlanSlots(plan)) {
    const rooms = s.room_id !== null ? [s.room_id] : s.group_ids.map((g) => home.get(g)!)
    const keys = [
      ...s.group_ids.map((g) => `g${g}`),
      ...s.teacher_ids.map((t) => `t${t}`),
      ...rooms.map((r) => `r${r}`),
    ]
    for (const k of keys) {
      const key = `${k}@${s.weekday}-${s.period_number}`
      if (seen.has(key)) found.push(key)
      seen.add(key)
    }
  }
  return found
}

/**
 * 3개 학년 4반씩, 주 33시간(금 6·7교시 없음). 실습은 3교시씩 특별실에서 교사 둘이 한다.
 * 이름은 없고 숫자뿐인 지어낸 학교다.
 */
function school(): { plan: Plan; home: Map<number, number> } {
  const home = new Map<number, number>()
  const lessons: PlanLesson[] = []
  const add = (l: Omit<PlanLesson, 'id'>) => lessons.push({ id: lessons.length + 1, ...l })
  for (let grade = 0; grade < 3; grade++)
    for (let k = 0; k < 4; k++) {
      const g = grade * 4 + k + 1
      home.set(g, 100 + g)
      const common = { groupIds: [g], roomId: null }
      // 보통 교과 7과목 3시간씩. 교사 하나가 두 학년 반까지 나눠 맡는다
      for (let s = 0; s < 7; s++)
        add({ ...common, subjectId: s, teacherIds: [s * 2 + (g <= 6 ? 1 : 2)], blocks: [1, 1, 1] })
      // 실습 3과목 3+1시간. 학년마다 실습실 2개, 교사 둘이 함께
      for (let s = 0; s < 3; s++)
        add({
          groupIds: [g],
          subjectId: 20 + s,
          teacherIds: [30 + grade * 3 + s, 40 + grade * 2 + (k % 2)],
          roomId: 200 + grade * 2 + (k % 2),
          blocks: [3, 1],
        })
    }
  return { plan: { ...emptyPlan(1), lessons, closed: [slotOf(5, 6), slotOf(5, 7)] }, home }
}

describe('자동 배치', () => {
  it('12학급, 주 33시간을 겹치지 않게 모두 넣는다', () => {
    const { plan, home } = school()
    for (const seed of [1, 2, 3]) {
      const done = run(plan, home, { seed })
      expect(new Grid(done, home).unplaced()).toEqual([])
      expect(toPlanSlots(done)).toHaveLength(12 * 33)
      expect(clashes(done, home)).toEqual([])
    }
  })

  it('다듬으면 더 나아지고, 같은 seed면 결과가 같다', () => {
    const { plan, home } = school()
    const cost = (p: Plan) => {
      const grid = new Grid(p, home)
      return [...grid.rows.keys()].reduce((n, r) => n + rowCost(grid, r, new Set(p.closed)), 0)
    }
    const polished = run(plan, home)
    expect(cost(polished)).toBeLessThan(cost(run(plan, home, { polishSteps: 0 })))
    expect(run(plan, home)).toEqual(polished)
  })

  it('고정한 수업과 교사가 안 되는 시간을 지킨다', () => {
    const { plan, home } = school()
    const monday = [0, 1, 2, 3, 4, 5, 6]
    const start = { ...plan, teacherOff: { 1: monday }, placed: { '2-0': 10 }, fixed: ['2-0'] }
    const done = run(start, home)
    expect(done.placed['2-0']).toBe(10)
    expect(done.fixed).toEqual(['2-0'])
    const hers = toPlanSlots(done).filter((s) => s.teacher_ids.includes(1))
    expect(hers).toHaveLength(18)
    expect(hers.some((s) => s.weekday === 1)).toBe(false)
  })

  it('남은 수업만 넣으면 나머지는 거의 그대로다', () => {
    const { plan, home } = school()
    const full = run(plan, home)
    const placed = { ...full.placed }
    delete placed['1-0']
    delete placed['40-1']
    const done = run({ ...full, placed }, home, { fresh: false })
    expect(new Grid(done, home).unplaced()).toEqual([])
    const moved = Object.keys(placed).filter((id) => done.placed[id] !== placed[id])
    expect(moved.length).toBeLessThan(12)
  })

  it('한 교실이 모자라도 나머지 수업은 거의 다 넣는다', () => {
    const { plan, home } = school()
    // 1학년 실습실 하나가 34시간을 받는데 쓸 수 있는 시간은 33칸이다
    const extra = {
      groupIds: [1],
      subjectId: 30,
      teacherIds: [90],
      roomId: 200,
      blocks: [3, 3, 3, 1],
    }
    const lessons = plan.lessons
      .filter((l) => !(l.groupIds[0] === 1 && l.subjectId < 4))
      .concat({ ...extra, id: 900 })
    const done = run({ ...plan, lessons }, home, { placeSteps: 20_000 })
    const missing = 12 * 33 - 12 + 10 - toPlanSlots(done).length
    expect(missing).toBeLessThanOrEqual(4)
    expect(clashes(done, home)).toEqual([])
  })

  it('다 넣을 수 없으면 넣을 수 있는 만큼 넣고 끝난다', () => {
    const home = new Map([[1, 101]])
    const lesson = { groupIds: [1], subjectId: 1, teacherIds: [1], roomId: null }
    const plan = {
      ...emptyPlan(1),
      lessons: [
        { ...lesson, id: 1, blocks: [1, 1, 1] },
        { ...lesson, id: 2, blocks: [4] },
      ],
      closed: Array.from({ length: 33 }, (_, i) => i + 2),
    }
    const done = run(plan, home, { placeSteps: 500 })
    expect(Object.keys(done.placed)).toHaveLength(2)
    expect(clashes(done, home)).toEqual([])
  })
})
