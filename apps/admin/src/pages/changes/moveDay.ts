import type { BoardRead, CellRef } from '@timecode/api'
import { findCell, hasLesson, refKey } from '../../timetable/board'
import type { SwapCheck } from '../../timetable/swap'
import { PERIODS } from '../../timetable/week'
import { brokenRun, lessonRun } from './cellChange'
import { crossesLunch, previewOf, repeats } from './options'
import type { Pair } from './together'

/** 함께 옮기는 한 덩이. 이어진 수업이나 합반이면 여러 칸 */
export type Move = { sources: CellRef[]; start: CellRef; kind: 'swap' | 'move' }
export type MovePlan = {
  moves: Move[]
  /** 옮길 자리를 못 찾은 칸 */
  left: CellRef[]
  /** 고른 교시가 모두 비는지. 아니면 다른 날 수업이 들어온다 */
  clears: boolean
}

/** 덩이의 칸마다 놓일 자리. 반은 그대로고 날짜와 교시만 바뀐다 */
export const placesOf = (m: Pick<Move, 'sources' | 'start'>): CellRef[] =>
  m.sources.map((s) => ({
    ...s,
    date: m.start.date,
    period_number: m.start.period_number + s.period_number - m.sources[0]!.period_number,
  }))
export const pairsOf = (plan: MovePlan): Pair[] =>
  plan.moves.flatMap((m) => placesOf(m).map((target, i) => ({ source: m.sources[i]!, target })))
export const planKey = (plan: MovePlan) =>
  pairsOf(plan)
    .map((p) => `${refKey(p.source)}>${refKey(p.target)}`)
    .join()

/** 덩이가 적을수록 좋다. 이어진 수업은 되도록 이어서 옮긴다 */
const PER_MOVE = 20
const REPEAT = 10
const AWKWARD = 6
/** 앞에서 권한 자리를 또 권하지 않게 한다 */
const USED = 15
/** 맞바꾸는 추천에서 빈 시간을 쓰는 것 */
const EMPTY = 5
const LEFT = 1000
const BEAM = 40

/** 같은 교시의 칸들. 합반이면 여러 반이고, 늘 함께 옮긴다 */
type Unit = CellRef[]
/** times 는 놓일 날짜와 교시. 한 선생님이 같은 시간에 두 반에 들어갈 수 없어 반과 상관없이 하나씩만 쓴다 */
type Candidate = Move & { units: number; times: string[]; cost: number }
type State = { moves: Candidate[]; left: CellRef[]; taken: Set<string>; cost: number }

const timeKey = (at: CellRef) => `${at.date}|${at.period_number}`

type Input = {
  board: BoardRead
  /** 같은 날의 옮길 수 있는 칸. 한 반의 수업이거나 한 선생님의 수업이다 */
  sources: CellRef[]
  /** sources 마다 칸별 결과 */
  checks: Map<string, SwapCheck>[]
  /** 그날 빠지는 교사. 이 교사의 다른 수업이 그날로 들어오지 않게 한다 */
  absent?: number | null
  passed?: (at: CellRef) => boolean
  count?: number
}

/**
 * 하루에 못 하게 된 수업들을 다른 날로 옮기는 방법을 좋은 순서로 count 개까지 찾는다.
 * 고른 시간을 모두 비우는 방법과 다른 날 수업과 맞바꾸는 방법을 번갈아 권한다.
 * 원래 시간도 옮길 시간도 서로 다르므로 칸마다 확인한 결과(checks)를 그대로 합쳐도 된다.
 */
export function planMoves(input: Input): MovePlan[] {
  const { board, count = 3 } = input
  const sources = [...input.sources].sort(
    (a, b) => a.period_number - b.period_number || a.group_id - b.group_id,
  )
  if (!sources.length) return []
  const units: Unit[] = [...new Set(sources.map((s) => s.period_number))].map((n) =>
    sources.filter((s) => s.period_number === n),
  )
  const segments = findSegments(input, units)
  const used = new Set<string>()
  const plans = new Map<string, MovePlan>()
  let clears = true
  for (let misses = 0; misses < 2 && plans.size < count; clears = !clears) {
    const plan = bestPlan(board, units, segments, clears, used)
    if (!plan || plans.has(planKey(plan))) {
      misses++
      continue
    }
    misses = 0
    plans.set(planKey(plan), plan)
    for (const p of pairsOf(plan)) used.add(timeKey(p.target))
  }
  return [...plans.values()]
}

/** 결과[i] 는 i번째 교시부터 시작하는 덩이가 갈 수 있는 자리들 */
function findSegments(
  { board, sources, checks, absent, passed = () => false }: Input,
  units: Unit[],
): Candidate[][] {
  const day = sources[0]!.date
  const answers = new Map(sources.map((s, i) => [refKey(s), checks[i]]))
  const starts = board.days
    .filter((d) => d.date !== day && !d.day_off)
    .flatMap((d) => PERIODS.map((n) => ({ ...sources[0]!, date: d.date, period_number: n })))
  return units.map((first, i) => {
    const run = new Set(first.flatMap((s) => lessonRun(board, s)).map(refKey))
    const from = first[0]!.period_number
    const found: Candidate[] = []
    for (let n = 1; i + n <= units.length; n++) {
      const last = units[i + n - 1]!
      const joined =
        last.length === first.length &&
        last.every((s) => run.has(refKey(s)) && s.period_number === from + n - 1)
      if (!joined) break
      const mine = units.slice(i, i + n).flat()
      for (const at of starts) {
        const start = { ...at, group_id: first[0]!.group_id }
        const places = placesOf({ sources: mine, start })
        const fits = places.every((t, k) => {
          if (passed(t) || !answers.get(refKey(mine[k]!))?.get(refKey(t))?.ok) return false
          const there = findCell(board, t)
          if (!hasLesson(there)) return true
          const same = there.subject_id === findCell(board, mine[k]!)?.subject_id
          return !same && !(absent && there.teacher_ids.includes(absent))
        })
        if (!fits) continue
        const days = Math.abs(Date.parse(start.date) - Date.parse(day)) / 86_400_000
        const lunch = crossesLunch(start, n) && !crossesLunch(first[0]!, n)
        const broken = first.some((s) => brokenRun(board, { ...start, group_id: s.group_id }, n))
        found.push({
          sources: mine,
          start,
          kind: places.some((t) => hasLesson(findCell(board, t))) ? 'swap' : 'move',
          units: n,
          times: [...new Set(places.map(timeKey))],
          cost:
            PER_MOVE +
            days +
            Math.abs(start.period_number - from) / 10 +
            (lunch ? AWKWARD : 0) +
            (broken ? AWKWARD : 0),
        })
      }
    }
    return found
  })
}

function bestPlan(
  board: BoardRead,
  units: Unit[],
  segments: Candidate[][],
  clears: boolean,
  used: Set<string>,
): MovePlan | null {
  const ranked = segments.map((list) =>
    list
      .filter((c) => !clears || c.kind === 'move')
      .map((c) => ({
        ...c,
        cost:
          c.cost +
          USED * c.times.filter((k) => used.has(k)).length +
          (!clears && c.kind === 'move' ? EMPTY * c.units : 0),
      }))
      .sort((a, b) => a.cost - b.cost),
  )
  /** states[i] 는 i번째 교시 앞까지 정한 방법들 */
  const states: State[][] = [...units, null].map(() => [])
  states[0]!.push({ moves: [], left: [], taken: new Set(), cost: 0 })
  for (const [i, unit] of units.entries()) {
    const best = states[i]!.sort((a, b) => a.cost - b.cost).slice(0, BEAM)
    for (const s of best) {
      if (!clears) states[i + 1]!.push({ ...s, left: [...s.left, ...unit], cost: s.cost + LEFT })
      for (const c of ranked[i]!)
        if (!c.times.some((k) => s.taken.has(k)))
          states[i + c.units]!.push({
            ...s,
            moves: [...s.moves, c],
            taken: new Set([...s.taken, ...c.times]),
            cost: s.cost + c.cost,
          })
    }
  }
  const done = states
    .at(-1)!
    .filter((s) => s.moves.length)
    .sort((a, b) => a.cost - b.cost)
    .slice(0, BEAM)
    .map((s) => {
      const plan: MovePlan = {
        moves: s.moves.map(({ sources, start, kind }) => ({ sources, start, kind })),
        left: s.left,
        clears: !s.left.length && s.moves.every((m) => m.kind === 'move'),
      }
      return { plan, cost: s.cost + REPEAT * addedRepeats(board, pairsOf(plan)) }
    })
    .sort((a, b) => a.cost - b.cost)
  return done[0]?.plan ?? null
}

/** 옮긴 뒤 하루에 같은 과목을 떨어진 시간에 다시 듣는 횟수가 얼마나 느는지 */
function addedRepeats(board: BoardRead, pairs: Pair[]) {
  const after = previewOf(board, pairs).board
  const days = new Map(
    pairs.flatMap((p) => [p.source, p.target]).map((c) => [`${c.date}|${c.group_id}`, c]),
  )
  return [...days.values()].reduce(
    (sum, c) =>
      sum + Math.max(0, repeats(after, c.date, c.group_id) - repeats(board, c.date, c.group_id)),
    0,
  )
}
