import type { BoardRead, CellRef } from '@timecode/api'
import { findCell, hasLesson, refKey, type BoardIndex } from '../../timetable/board'
import { checkSwap, clashWith, whyNotSwap, type SwapCheck } from '../../timetable/swap'
import { brokenRun, checkRun, runFits, targetsOf } from './cellChange'
import { togetherSwap, type Pair } from './together'

/**
 * 고른 수업을 그 칸으로 보내는 방법. 앞에 있을수록 바뀌는 수업이 적어 먼저 고른다.
 * swap 맞바꾸기 / move 빈 시간으로 / chain 세 수업 돌리기 / together 다른 반도 함께
 */
export type Kind = 'swap' | 'move' | 'chain' | 'together'
export type Option = {
  ok: true
  kind: Kind
  /** 고른 수업이 놓일 첫 칸 */
  start: CellRef
  /** 저장할 때 차례로 맞바꿀 칸들 */
  pairs: Pair[]
  /** 세 수업 돌리기에서 원래 수업이 옮겨 갈 첫 칸 */
  via?: CellRef
}
export type Blocked = { ok: false; reason: string }

const RANK: Record<Kind, number> = { swap: 0, move: 0, chain: 1, together: 2 }

type Input = {
  board: BoardRead
  ix: BoardIndex
  /** 고른 수업. 이어진 수업이면 여러 칸 */
  sources: CellRef[]
  /** 보여 줄 칸 모두 (같은 반) */
  cells: CellRef[]
  /** sources 마다 서버가 알려 준 칸별 결과. 교사 출장처럼 화면이 모르는 것이 들어 있다 */
  answers: (Map<string, SwapCheck> | undefined)[]
  /** 같은 교시를 함께 바꾸려고 직접 고른 다른 반 */
  extra?: number[]
}

/** 고른 수업과 바꿀 수 있는 칸을 모두 찾는다 (refKey → 방법, 안 되면 이유) */
export function findOptions({ board, ix, sources, cells, answers, extra = [] }: Input) {
  const starts = new Map<string, Option | Blocked>()
  const chain = extra.length ? null : chainFinder(board, ix, sources, cells, answers)
  for (const start of cells) starts.set(refKey(start), best(start))

  function best(start: CellRef): Option | Blocked {
    const direct = checkRun(board, ix, sources, start, answers)
    const pairs = targetsOf(sources, start).map((target, i) => ({ source: sources[i]!, target }))
    if (direct.ok && !extra.length) return { ok: true, kind: direct.kind, start, pairs }
    const via = chain?.(start)
    if (via) return via
    const wide = togetherSwap(board, ix, sources, start, extra)
    // 이 반만으로 되는데 막혔다면 교사 출장처럼 서버만 아는 이유라 함께 바꿔도 안 된다
    if (wide.ok && (extra.length || wide.groups.length > 1))
      return { ok: true, kind: 'together', start, pairs: wide.pairs }
    if (extra.length && !wide.ok) return wide
    return { ok: false, reason: direct.ok ? '바꿀 수 없는 칸이에요' : direct.reason }
  }

  // 이어진 수업은 그 칸이 첫 칸이 아니어도 된다. 7교시를 누르면 6~7교시에 놓는 식
  const result = new Map<string, Option | Blocked>()
  for (const cell of cells) {
    let found = starts.get(refKey(cell))!
    for (let i = 1; i < sources.length; i++) {
      const other = starts.get(refKey({ ...cell, period_number: cell.period_number - i }))
      if (other?.ok && (!found.ok || RANK[other.kind] < RANK[found.kind])) found = other
    }
    result.set(refKey(cell), found)
  }
  return result
}

/**
 * 고른 수업(A)을 T로, T의 수업을 V로, V의 수업을 A 자리로 돌린다. A와 T를 바로 못 바꾸는 것은
 * 대개 T의 교사가 A 시간에 다른 반 수업이 있어서라, 그 수업만 다른 시간(V)으로 보내면 풀린다.
 */
function chainFinder(
  board: BoardRead,
  ix: BoardIndex,
  sources: CellRef[],
  cells: CellRef[],
  answers: Input['answers'],
) {
  const memo = <T>(run: (a: CellRef, b: CellRef) => T) => {
    const seen = new Map<string, T>()
    return (a: CellRef, b: CellRef) => {
      const key = `${refKey(a)}>${refKey(b)}`
      if (!seen.has(key)) seen.set(key, run(a, b))
      return seen.get(key)!
    }
  }
  /** a의 수업을 b 시간에 두어도 다른 반과 안 겹치는지. 빈 칸은 늘 된다 */
  const fits = memo((a, b) => {
    const lesson = findCell(board, a)
    return !hasLesson(lesson) || clashWith(board, ix, lesson, b).length === 0
  })
  const free = memo((a, b) =>
    hasLesson(findCell(board, a))
      ? !whyNotSwap(board, a, b)
      : !hasLesson(findCell(board, b)) || !whyNotSwap(board, b, a),
  )
  /** 화면으로는 되는데 서버가 안 된다고 한 칸 (교사 출장, 그날 없는 교시) */
  const refused = memo((source, at) => {
    const answer = answers[sources.indexOf(source)]?.get(refKey(at))
    return !!answer && !answer.ok && checkSwap(board, ix, source, at).ok
  })
  const usable = cells.filter(
    (at) =>
      !runFits(sources, at) &&
      targetsOf(sources, at).every((t, i) => free(sources[i]!, t) && !refused(sources[i]!, t)),
  )
  // 이어진 수업을 나누지 않는 칸을 먼저 쓴다
  const vias = usable
    .filter((v) => targetsOf(sources, v).every((t, i) => fits(t, sources[i]!)))
    .map((at) => ({ at, broken: brokenRun(board, at, sources.length) > 0 }))
    .sort((a, b) => Number(a.broken) - Number(b.broken))
  const usableKeys = new Set(usable.map(refKey))

  return (start: CellRef): Option | null => {
    if (!usableKeys.has(refKey(start))) return null
    const targets = targetsOf(sources, start)
    if (!targets.every((t, i) => fits(sources[i]!, t))) return null
    const works = vias.filter(
      ({ at }) =>
        (at.date !== start.date ||
          Math.abs(at.period_number - start.period_number) >= sources.length) &&
        targetsOf(sources, at).every((v, i) => free(targets[i]!, v) && fits(targets[i]!, v)),
    )
    const near = (v: CellRef) => v.date === start.date || v.date === sources[0]!.date
    const via = (works.find((v) => !v.broken && near(v.at)) ?? works[0])?.at
    if (!via) return null
    const away = targetsOf(sources, via).flatMap((v, i) => {
      const t = targets[i]!
      if (hasLesson(findCell(board, t))) return [{ source: t, target: v }]
      return hasLesson(findCell(board, v)) ? [{ source: v, target: t }] : []
    })
    const mine = targets.map((target, i) => ({ source: sources[i]!, target }))
    return { ok: true, kind: 'chain', start, via, pairs: [...away, ...mine] }
  }
}
