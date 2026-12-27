import { useMemo } from 'react'
import { useQueries } from '@tanstack/react-query'
import type { BoardRead, CellRef } from '@timecode/api'
import { addDays, mondayOf } from '../../schedule/dates'
import { useBoard } from '../../schedule/queries'
import { showSnackbar } from '../../schedule/snackbarStore'
import { useUndo } from '../../schedule/useUndo'
import { candidatesQuery, errorText, useSwap, useValidation } from '../../timetable/api'
import { findCell, indexBoard, refKey } from '../../timetable/board'
import {
  checkWeek,
  mergeChecks,
  toChanges,
  toStep,
  whyNotMovable,
  type SwapCheck,
} from '../../timetable/swap'
import { PERIODS } from '../../timetable/week'
import { brokenRun, checkRun, lessonRun, runSteps, targetsOf } from './cellChange'
import { togetherSwap, togetherWeek, type Together } from './together'

/** 표에서 고른 것. 첫 칸을 누르면 생기고, 바꿀 칸을 누르면 target 이 찬다 */
export type Pick = {
  cell: CellRef
  target: CellRef | null
  /** 이어진 수업을 한 번에 바꿀지 */
  together: boolean
  /** 같은 교시를 함께 바꾸려고 직접 고른 다른 반 */
  extra: number[]
  memo: string
}

export const pickOf = (cell: CellRef): Pick => ({
  cell,
  target: null,
  together: true,
  extra: [],
  memo: '',
})

const NONE: CellRef[] = []

/** 고른 수업을 어느 칸과 바꿀 수 있는지 보고, 바꿀 칸까지 고르면 저장한다. date 는 지금 보는 날 */
export function useSwapPick(pick: Pick | null, date: string, onSaved: () => void) {
  const ref = pick?.cell ?? null
  const together = pick?.together ?? true
  const extra = pick?.extra ?? NO_GROUPS
  const target = pick?.target ?? null
  const week = mondayOf(date)
  const mine = useBoard(ref?.date ?? date).data
  const seen = useBoard(date).data
  const sameWeek = !ref || mondayOf(ref.date) === week

  /** 보는 주가 고른 수업의 주와 다르면 두 주를 이어 붙여 한 시간표로 다룬다 */
  const all: BoardRead | undefined = useMemo(
    () => (sameWeek ? mine : mine && seen && { ...mine, days: [...mine.days, ...seen.days] }),
    [sameWeek, mine, seen],
  )
  const index = useMemo(() => all && indexBoard(all), [all])
  const run = mine && ref ? lessonRun(mine, ref) : NONE
  const sources = useMemo(
    () => (mine && ref ? (together ? lessonRun(mine, ref) : [ref]) : NONE),
    [mine, ref, together],
  )
  const blocked = mine && ref ? whyNotMovable(findCell(mine, ref)) : null
  const movable = !!mine && !!ref && !blocked

  // 교사 출장·빈 칸 고정은 서버만 안다. 답은 수업이 있는 주의 칸만 온다
  const candidates = useQueries({
    queries: (movable ? sources : NONE).map((s) => candidatesQuery(s)),
  })
  const answers =
    !mine || !index || !movable
      ? []
      : sources.map((s, i) => {
          const server = candidates[i]?.data
          return server && mergeChecks(checkWeek(mine, index, s), server)
        })
  /** 다른 반까지 함께 바꾸면 되는 칸 */
  const wider = useMemo(() => {
    if (!all || !index || !ref || !movable) return null
    const starts = [0, 1, 2, 3, 4].flatMap((i) =>
      PERIODS.map((n) => ({ date: addDays(week, i), period_number: n, group_id: ref.group_id })),
    )
    return togetherWeek(all, index, sources, starts, extra)
  }, [all, index, ref, movable, sources, week, extra])
  /** 이 반만 바꿀 수 있으면 그렇게 하고, 다른 반과 겹치면 그 반도 함께 바꾸는 방법을 찾는다 */
  const check = (start: CellRef): SwapCheck | Together | null => {
    if (!all || !index || !movable) return null
    if (extra.length)
      return wider?.get(refKey(start)) ?? togetherSwap(all, index, sources, start, extra)
    const alone = checkRun(all, index, sources, start, answers)
    if (alone.ok) return alone
    const found = wider?.get(refKey(start))
    // 이 반만으로 되는데 막혔다면 교사 출장처럼 서버만 아는 이유라 함께 바꿔도 안 된다
    return found && found.groups.length > 1 ? found : alone
  }

  const result = target && check(target)
  const ok = !!result?.ok
  /** 함께 바꿀 다른 반까지 담은 결과. 이 반만 바꾸면 null */
  const joint = result?.ok && 'pairs' in result ? result : null
  const isJoint = !!joint
  const steps = useMemo(() => {
    if (!all || !ok || !target) return null
    const found = isJoint && wider?.get(refKey(target))
    return found
      ? found.pairs.map((p) => toStep(all, p.source, p.target))
      : runSteps(all, sources, target)
  }, [all, ok, isJoint, wider, target, sources])
  const changes = useMemo(
    () =>
      steps && all
        ? steps.flatMap((s) => toChanges(all, s.source, s.target, crypto.randomUUID()))
        : null,
    [steps, all],
  )
  const validation = useValidation(changes)
  const { undo } = useUndo()
  const swap = useSwap(() => {
    showSnackbar('수업을 교체했어요', { label: '되돌리기', run: () => undo.mutate(undefined) })
    onSaved()
  })

  return {
    board: all,
    index,
    /** 못 바꾸는 수업이면 그 이유 */
    blocked,
    movable,
    loading: candidates.some((c) => c.isPending),
    /** 고른 칸과 이어진 전체 시간 수 */
    runLength: run.length,
    sources,
    targets: target ? targetsOf(sources, target) : NONE,
    check,
    result,
    pairs: joint?.pairs.filter((p) => p.source.group_id !== ref?.group_id) ?? [],
    broken: all && ok && target ? brokenRun(all, target, sources.length) : 0,
    validation,
    canSave: !!steps && !validation.isFetching && !!validation.data?.ok,
    saving: swap.isPending,
    error: swap.error ? errorText(swap.error) : null,
    resetError: swap.reset,
    save: () => steps && swap.mutate({ swaps: steps, memo: pick?.memo.trim() || null }),
  }
}

const NO_GROUPS: number[] = []

export type SwapPick = ReturnType<typeof useSwapPick>
