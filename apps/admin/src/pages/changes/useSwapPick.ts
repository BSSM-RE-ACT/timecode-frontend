import { useMemo } from 'react'
import { useQueries, type UseQueryResult } from '@tanstack/react-query'
import type { BoardRead, CellRef, SwapCandidates } from '@timecode/api'
import { addDays, mondayOf, timeNow, today } from '../../schedule/dates'
import { ApiError } from '../../schedule/http'
import { boardQuery, usePeriods } from '../../schedule/queries'
import { showSnackbar } from '../../schedule/snackbarStore'
import { useUndo } from '../../schedule/useUndo'
import { candidatesQuery, errorText, useSwap, useValidation } from '../../timetable/api'
import { findCell, indexBoard, refKey, type BoardIndex } from '../../timetable/board'
import {
  applySwap,
  checkWeek,
  mergeChecks,
  toChanges,
  toStep,
  whyNotMovable,
  type SwapCheck,
} from '../../timetable/swap'
import { PERIODS } from '../../timetable/week'
import { brokenRun, lessonRun, lessonsAt, targetsOf } from './cellChange'
import { findOptions, optionCrossesLunch, previewOf, suggest, type Kind } from './options'

/** 표에서 고른 것. 첫 칸을 누르면 생기고, 바꿀 칸을 누르면 target 이 찬다 */
export type Pick = {
  cell: CellRef
  target: CellRef | null
  /** 고를 때 그 칸들에 있던 수업. 그 사이 달라졌으면 선택을 푼다 */
  seen: Map<string, string>
  /** 이어진 수업을 한 번에 바꿀지 */
  together: boolean
  /** 같은 교시를 함께 바꾸려고 직접 고른 다른 반 */
  extra: number[]
  memo: string
  /** 고른 수업의 주 다음으로 몇 주를 더 볼지 */
  ahead: number
}

export const pickOf = (board: BoardRead, cell: CellRef): Pick => ({
  cell,
  target: null,
  seen: lessonsAt(board, [cell]),
  together: true,
  extra: [],
  memo: '',
  ahead: 1,
})

const NONE: CellRef[] = []

export const STALE = '그 사이 시간표가 바뀌어 새로 불러왔어요. 다시 골라 주세요.'
export const isStale = (e: Error) =>
  e instanceof ApiError && e.status === 409 && !e.conflicts.length

/** 고른 수업의 주와 다음 주. 아직 안 지난 앞 주가 있으면 그 주도 */
export function weeksOf(day: string, ahead: number, now: string): string[] {
  const week = mondayOf(day)
  const before = addDays(week, -7)
  const after = Array.from({ length: ahead + 1 }, (_, i) => addDays(week, i * 7))
  return before >= mondayOf(now) ? [before, ...after] : after
}

export const mergeBoards = (results: UseQueryResult<BoardRead>[]) => ({
  boards: results.map((r) => r.data),
  failed: results.some((r) => r.isError),
})
export const mergeAnswers = (results: UseQueryResult<SwapCandidates>[]) => ({
  data: results.map((r) => r.data),
  pending: results.some((r) => r.isPending),
})

/** 한 수업의 칸별 결과. 서버의 답(answers)이 온 주만 들어 있다 */
export function weekChecks(
  board: BoardRead,
  index: BoardIndex,
  source: CellRef,
  weeks: string[],
  answers: (SwapCandidates | undefined)[],
): Map<string, SwapCheck> {
  const local = [...checkWeek(board, index, source)]
  return new Map(
    weeks.flatMap((week, w) => {
      const server = answers[w]
      if (!server) return []
      const inWeek = local.filter(([key]) => {
        const date = key.slice(0, 10)
        return date >= week && date < addDays(week, 7)
      })
      return [...mergeChecks(new Map(inWeek), server)]
    }),
  )
}

type Period = { number: number; start_time: string }
/** 이미 시작한 교시인지. periods 는 오늘의 교시표 */
export function pastCheck(periods: Period[] | undefined): (at: CellRef) => boolean {
  const [day, time] = [today(), timeNow()]
  const started = new Set(periods?.filter((p) => p.start_time <= time).map((p) => p.number))
  return (at) => at.date < day || (at.date === day && started.has(at.period_number))
}

/** 고른 수업과 바꿀 수 있는 칸을 여러 주에서 모두 찾고, 바꿀 칸까지 고르면 저장한다 */
export function useSwapPick(
  pick: Pick | null,
  onSaved: () => void,
  /** 그 사이 시간표가 바뀌어 거절됐을 때. 바꿀 칸을 다시 고르게 한다 */
  onStale: () => void,
) {
  const ref = pick?.cell ?? null
  const together = pick?.together ?? true
  const extra = pick?.extra
  const target = pick?.target ?? null
  const ahead = pick?.ahead ?? 1

  const weeks = useMemo(() => (ref ? weeksOf(ref.date, ahead, today()) : []), [ref, ahead])
  const { boards, failed } = useQueries({ queries: weeks.map(boardQuery), combine: mergeBoards })
  /** 여러 주를 이어 붙여 한 시간표로 다룬다. 아직 못 받은 주는 빠진다 */
  const all: BoardRead | undefined = useMemo(() => {
    const got = boards.filter((b) => b !== undefined)
    const mine = got.find((b) => b.days.some((d) => d.date === ref?.date))
    return mine && { ...mine, days: got.flatMap((b) => b.days) }
  }, [boards, ref])
  const index = useMemo(() => all && indexBoard(all), [all])

  const run = useMemo(() => (all && ref ? lessonRun(all, ref) : NONE), [all, ref])
  const sources = useMemo(() => (together || !ref ? run : [ref]), [run, ref, together])
  const blocked = all && ref ? whyNotMovable(findCell(all, ref)) : null
  const movable = !!all && !!ref && !blocked

  /** 보여 줄 날. 앞으로의 수업을 고르면 지난 날은 뺀다 */
  const days = useMemo(() => {
    const now = today()
    return (all?.days ?? []).filter((d) => !ref || ref.date < now || d.date >= now)
  }, [all, ref])

  // 교사 출장·빈 칸 고정·그날 교시표는 서버만 안다
  const asked = movable ? sources.flatMap((s) => weeks.map((week) => ({ s, week }))) : []
  const { data: answers, pending } = useQueries({
    queries: asked.map(({ s, week }) => candidatesQuery(s, week)),
    combine: mergeAnswers,
  })
  const options = useMemo(() => {
    if (!all || !index || !ref || !movable) return null
    const mine = new Set(sources.map(refKey))
    const cells = days
      .flatMap((d) =>
        PERIODS.map((n) => ({ date: d.date, period_number: n, group_id: ref.group_id })),
      )
      .filter((c) => !mine.has(refKey(c)))
    const merged = sources.map((s, i) =>
      weekChecks(all, index, s, weeks, answers.slice(i * weeks.length)),
    )
    return findOptions({ board: all, ix: index, sources, cells, answers: merged, extra })
  }, [all, index, ref, movable, sources, days, weeks, answers, extra])

  const result = target && options?.get(refKey(target))
  const option = result?.ok ? result : null
  const { data: periods } = usePeriods(today(), !!ref)
  /** 오늘 이미 시작한 교시는 권하지 않는다. 지난 수업을 고쳐 적는 중이면 그대로 권한다 */
  const passed = useMemo(() => {
    const isPast = pastCheck(periods)
    return sources.some(isPast) ? () => false : isPast
  }, [periods, sources])
  const best = useMemo(
    () => (all && options ? suggest(all, sources, options, passed) : []),
    [all, options, sources, passed],
  )
  const preview = useMemo(
    () => (all && option ? previewOf(all, option.pairs) : null),
    [all, option],
  )
  const steps = useMemo(
    () => (all && option ? option.pairs.map((p) => toStep(all, p.source, p.target)) : null),
    [all, option],
  )
  const changes = useMemo(() => {
    if (!all || !option) return null
    let now = all
    // 돌려 바꾸기는 같은 칸이 두 번 바뀌므로 앞 단계의 결과 위에서 만든다
    return option.pairs.flatMap((p) => {
      const made = toChanges(now, p.source, p.target, crypto.randomUUID())
      now = applySwap(now, p.source, p.target)
      return made
    })
  }, [all, option])
  const validation = useValidation(changes)
  const { undo } = useUndo()
  const swap = useSwap(
    () => {
      showSnackbar('수업을 교체했어요', { label: '되돌리기', run: () => undo.mutate(undefined) })
      onSaved()
    },
    (e) => e instanceof ApiError && e.status === 409 && onStale(),
  )

  /** 방법마다 바꿀 수 있는 칸 수 */
  const counts: Record<Kind, number> = { swap: 0, move: 0, chain: 0, together: 0 }
  for (const o of options?.values() ?? []) if (o.ok) counts[o.kind]++

  return {
    board: all,
    index,
    days,
    weeks,
    failed,
    /** 못 바꾸는 수업이면 그 이유 */
    blocked,
    movable,
    loading: movable && (pending || boards.some((b) => !b)),
    /** 고른 칸과 이어진 전체 시간 수 */
    runLength: run.length,
    sources,
    options,
    counts,
    /** 먼저 권할 칸 */
    best,
    result,
    option,
    /** 저장하면 될 시간표 */
    preview,
    lunch: !!option && optionCrossesLunch(option, sources),
    targets: option ? targetsOf(sources, option.start) : NONE,
    /** 세 수업 돌리기에서 원래 수업이 옮겨 갈 칸 */
    vias: option?.via ? targetsOf(sources, option.via) : NONE,
    /** 함께 바뀌는 다른 반의 칸 */
    others: option?.pairs.filter((p) => p.source.group_id !== ref?.group_id) ?? [],
    broken: all && option ? brokenRun(all, option.start, sources.length) : 0,
    validation,
    canSave: !!steps && !validation.isFetching && !!validation.data?.ok,
    saving: swap.isPending,
    error: swap.error ? (isStale(swap.error) ? STALE : errorText(swap.error)) : null,
    resetError: swap.reset,
    save: () => steps && swap.mutate({ swaps: steps, memo: pick?.memo.trim() || null }),
  }
}

export type SwapPick = ReturnType<typeof useSwapPick>
