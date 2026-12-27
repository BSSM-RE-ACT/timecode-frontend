import { dayOf, Grid, PERIODS, SLOTS, type HomeRooms, type Plan } from './model'

/**
 * 자동 배치. 먼저 겹치지 않게 모두 넣고(막히면 덜 급한 수업을 빼고 다시 넣는다),
 * 그다음 자리를 맞바꾸며 보기 좋게 다듬는다.
 */
export type Progress = { phase: 'place' | 'polish'; done: number; left: number }
export type SolveOptions = {
  /** true 면 고정한 것만 남기고 처음부터. false 면 지금 배치에 남은 수업만 넣고 다듬지 않는다 */
  fresh: boolean
  seed: number
  placeSteps?: number
  polishSteps?: number
}

/** mulberry32: 같은 seed면 같은 결과가 나온다 */
function random(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const SAME_SUBJECT = 6 // 한 학급이 같은 과목을 하루에 나눠서 또 듣는다
const GAP = 4 // 학급 시간표 가운데가 빈다
const LOAD = 0.5 // 교사 수업이 하루에 몰린다 (하루 시수의 제곱)

/** 학급 한 줄이나 교사 한 줄이 보기 좋지 않은 정도 */
export function rowCost(grid: Grid, resource: string, closed: ReadonlySet<number>): number {
  const row = grid.rows.get(resource)
  if (!row || resource[0] === 'r') return 0
  let cost = 0
  for (let day = 0; day < SLOTS; day += PERIODS) {
    let load = 0
    let empty = 0
    const cards: number[] = []
    for (let s = day; s < day + PERIODS; s++) {
      const c = row[s]!
      if (c === -1) {
        if (!closed.has(s)) empty++
        continue
      }
      load++
      if (resource[0] !== 'g') continue
      cost += empty * GAP
      empty = 0
      if (cards.at(-1) === c) continue
      const subject = grid.cards[c]!.lesson.subjectId
      if (cards.some((x) => grid.cards[x]!.lesson.subjectId === subject)) cost += SAME_SUBJECT
      cards.push(c)
    }
    if (resource[0] === 't') cost += load * load * LOAD
  }
  return cost
}

const CHUNK = 200

export function* solve(
  plan: Plan,
  homeRooms: HomeRooms,
  { fresh, seed, placeSteps = 200_000, polishSteps = 120_000 }: SolveOptions,
): Generator<Progress, Plan> {
  const start = fresh
    ? {
        ...plan,
        placed: Object.fromEntries(
          Object.entries(plan.placed).filter(([id]) => plan.fixed.includes(id)),
        ),
      }
    : plan
  const grid = new Grid(start, homeRooms)
  const closed = new Set(plan.closed)
  const next = random(seed)
  const { cards } = grid
  const count = cards.length

  // ---------- 1. 모두 넣기 ----------
  /** 자주 빠진 수업일수록 먼저 넣고 나중에 뺀다 */
  const weight = cards.map((c, i) => c.size * c.size + grid.resources[i]!.length)
  const tabu = cards.map(() => new Map<number, number>())
  const waiting = new Set(grid.unplaced().filter((c) => grid.starts[c]!.length > 0))
  let hours = grid.unplaced().reduce((n, c) => n + cards[c]!.size, 0)
  let best = [...grid.at]
  let bestHours = hours
  let round: number[] = []

  for (let step = 0; step < placeSteps && waiting.size > 0; step++) {
    if (step % CHUNK === 0)
      yield { phase: 'place', done: step / placeSteps, left: grid.unplaced().length }
    // 한 바퀴에 한 번씩 넣어 본다. 서로 밀어내는 수업끼리만 다투다 나머지를 못 넣는 일을 막는다
    if (!round.length) round = [...waiting].sort((a, b) => weight[a]! - weight[b]!)
    const card = round.pop()!

    let to = -1
    let bestScore = Infinity
    let evict: number[] = []
    for (const s of grid.starts[card]!) {
      const hits = grid.hits(card, s)
      if (hits.some((c) => grid.fixed[c])) continue
      const stale = (tabu[card]!.get(s) ?? -1) > step
      let score = next() + (stale ? 1000 : 0)
      for (const c of hits) score += 10 + weight[c]!
      // 같은 과목이 이미 있는 날은 되도록 피한다
      const day = dayOf(s) * PERIODS
      const { subjectId, groupIds } = cards[card]!.lesson
      for (const g of groupIds) {
        const row = grid.rows.get(`g${g}`)!
        for (let p = day; p < day + PERIODS; p++)
          if (row[p] !== -1 && cards[row[p]!]!.lesson.subjectId === subjectId) score += 2
      }
      if (score < bestScore) {
        bestScore = score
        to = s
        evict = hits
      }
    }
    if (to === -1) {
      // 고정한 수업에 막혀 들어갈 곳이 없다
      waiting.delete(card)
      continue
    }
    for (const c of evict) {
      tabu[c]!.set(grid.at[c]!, step + 10 + Math.floor(next() * 20))
      grid.take(c)
      hours += cards[c]!.size
      waiting.add(c)
      weight[c]! += 1
    }
    grid.put(card, to)
    hours -= cards[card]!.size
    waiting.delete(card)
    if (hours < bestHours) {
      bestHours = hours
      best = [...grid.at]
    }
  }
  // 끝까지 다 넣지 못했으면 가장 많이 넣었던 때로 돌아간다
  if (hours > bestHours) {
    grid.at.forEach((s, c) => s !== -1 && grid.take(c))
    best.forEach((s, c) => s !== -1 && grid.put(c, s))
  }

  // ---------- 2. 다듬기 ----------
  const left = grid.unplaced().length
  if (fresh && count > 0) {
    for (let step = 0; step < polishSteps; step++) {
      if (step % CHUNK === 0) yield { phase: 'polish', done: step / polishSteps, left }
      const card = Math.floor(next() * count)
      const starts = grid.starts[card]!
      if (grid.at[card] === -1 || grid.fixed[card] || !starts.length) continue
      const to = starts[Math.floor(next() * starts.length)]!
      if (to === grid.at[card]) continue
      const touched = new Set(grid.resources[card])
      for (const c of grid.hits(card, to)) grid.resources[c]!.forEach((r) => touched.add(r))
      const cost = () => {
        let n = 0
        for (const r of touched) n += rowCost(grid, r, closed)
        return n
      }
      const before = cost()
      const undo = grid.swap(card, to)
      if (!undo) continue
      const worse = cost() - before
      const heat = 2 * (1 - step / polishSteps) + 0.01
      if (worse > 0 && next() >= Math.exp(-worse / heat)) grid.undo(undo)
    }
  }
  return grid.toPlan()
}

/** 화면이 멈추지 않게 조금씩 나눠 돌린다. signal로 중간에 그만둘 수 있다. */
export async function runSolve(
  steps: Generator<Progress, Plan>,
  onProgress: (p: Progress) => void,
  signal: AbortSignal,
): Promise<Plan | null> {
  for (;;) {
    const until = performance.now() + 25
    while (performance.now() < until) {
      const r = steps.next()
      if (r.done) return r.value
      onProgress(r.value)
    }
    await new Promise((done) => setTimeout(done))
    if (signal.aborted) return null
  }
}
