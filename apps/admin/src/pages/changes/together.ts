import type { BoardRead, CellRef } from '@timecode/api'
import { findCell, hasLesson, refKey, type BoardIndex } from '../../timetable/board'
import { applySwap, clashWith, whyNotSwap } from '../../timetable/swap'
import { runFits, targetsOf } from './cellChange'

export type Pair = { source: CellRef; target: CellRef }
export type Together = { ok: true; groups: number[]; pairs: Pair[] } | { ok: false; reason: string }

/** /changes/swap-batch 가 한 번에 받는 수 */
const MAX_PAIRS = 20
const no = (reason: string): Together => ({ ok: false, reason })

/**
 * 여러 반의 같은 교시를 한 번에 맞바꾼다. sources 와 start 는 고른 반의 칸이고, 다른 반도 같은 교시끼리 바꾼다.
 * 바꾼 뒤 교사·교실이 겹치는 반이 있으면 그 반까지 넣어 다시 본다. 예: 1-1과 1-2가 같은 두 교사를
 * 1·2교시에 엇갈려 듣고 있으면 한 반만은 못 바꾸지만 두 반을 함께 바꾸면 된다.
 */
export function togetherSwap(
  board: BoardRead,
  ix: BoardIndex,
  sources: CellRef[],
  start: CellRef,
  extra: number[] = [],
): Together {
  const unfit = runFits(sources, start)
  if (unfit) return no(unfit)
  const targets = targetsOf(sources, start)
  const groups = [start.group_id, ...extra]

  // 겹치는 반이 새로 나올 때마다 하나 이상 늘어나므로 반 수만큼만 돈다
  for (;;) {
    const pairs: Pair[] = []
    for (const group_id of groups)
      for (const [i, s] of sources.entries()) {
        const a = { ...s, group_id }
        const b = { ...targets[i]!, group_id }
        const [here, there] = [findCell(board, a), findCell(board, b)]
        const mine = group_id === start.group_id
        // 다른 반은 두 칸이 모두 비었거나 같은 수업이면 바꿀 것이 없다
        if (!mine && !hasLesson(here) && !hasLesson(there)) continue
        if (!mine && isSame(here, there)) continue
        const pair = hasLesson(here) ? { source: a, target: b } : { source: b, target: a }
        const reason = whyNotSwap(board, pair.source, pair.target)
        if (reason) return no(mine ? reason : `${ix.groupCode(group_id)}: ${reason}`)
        pairs.push(pair)
      }
    if (pairs.length > MAX_PAIRS) return no('함께 바꿔야 하는 수업이 너무 많아요')

    const after = pairs.reduce((b, p) => applySwap(b, p.source, p.target), board)
    const added = new Set<number>()
    for (const at of pairs.flatMap((p) => [p.source, p.target])) {
      const cell = findCell(after, at)
      if (!hasLesson(cell)) continue
      for (const { other, reason } of clashWith(after, ix, cell, at)) {
        if (groups.includes(other.group_id)) return no(reason)
        added.add(other.group_id)
      }
    }
    if (added.size === 0) {
      const changed = [...new Set(pairs.map((p) => p.source.group_id))].sort((a, b) => a - b)
      return { ok: true, groups: changed, pairs }
    }
    groups.push(...added)
  }
}

type Cell = ReturnType<typeof findCell>
const isSame = (a: Cell, b: Cell) =>
  hasLesson(a) &&
  hasLesson(b) &&
  a.subject_id === b.subject_id &&
  a.room_id === b.room_id &&
  String(a.teacher_ids) === String(b.teacher_ids)

/** 다른 반까지 함께 바꿔야 되는 칸들 (refKey → 결과). 되는 것만 담는다 */
export function togetherWeek(
  board: BoardRead,
  ix: BoardIndex,
  sources: CellRef[],
  starts: CellRef[],
  extra: number[] = [],
) {
  const found = new Map<string, Extract<Together, { ok: true }>>()
  for (const start of starts) {
    const result = togetherSwap(board, ix, sources, start, extra)
    if (result.ok) found.set(refKey(start), result)
  }
  return found
}
