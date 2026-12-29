import { useMemo } from 'react'
import { useQueries } from '@tanstack/react-query'
import type { BoardRead, CellRef } from '@timecode/api'
import { addDays, mondayOf, today } from '../../schedule/dates'
import { boardQuery, usePeriods } from '../../schedule/queries'
import { showSnackbar } from '../../schedule/snackbarStore'
import { useUndo } from '../../schedule/useUndo'
import { candidatesQuery, errorText, useSwap, useValidation } from '../../timetable/api'
import { findDay, hasLesson, indexBoard } from '../../timetable/board'
import { toChanges, toStep, whyNotMovable } from '../../timetable/swap'
import { classesOf, PERIODS } from '../../timetable/week'
import { pairsOf, planKey, planMoves } from './moveDay'
import { isStale, mergeAnswers, mergeBoards, pastCheck, STALE, weekChecks } from './useSwapPick'

/** 누구의 수업을 옮기는지. 한 반 또는 한 선생님 */
export type Who = { kind: 'group' | 'teacher'; id: number | null }

type Input = {
  who: Who
  date: string
  /** 옮길 교시. null 이면 그날 전부 */
  periods: number[] | null
  /** 그 주 뒤로 볼 주의 수 */
  ahead: number
  /** 고른 추천 (planKey). 없으면 첫째 */
  chosen: string | null
  /** 추천 수 */
  count: number
  memo: string
}

/** 한 반이나 한 선생님이 하루에 못 하게 된 수업들을 다른 날로 옮기는 방법을 찾고 저장한다 */
export function useMoveDay(input: Input, onSaved: () => void) {
  const { who, date, periods, ahead, chosen, count, memo } = input
  const { kind, id } = who
  const weeks = useMemo(() => {
    if (!date) return []
    // 지난 날의 수업도 앞으로의 날로 옮긴다
    const from = mondayOf(date < today() ? today() : date)
    const after = Array.from({ length: ahead + 1 }, (_, i) => addDays(from, i * 7))
    return [...new Set([mondayOf(date), ...after])]
  }, [date, ahead])
  const { boards, failed } = useQueries({ queries: weeks.map(boardQuery), combine: mergeBoards })
  const board: BoardRead | undefined = useMemo(() => {
    const got = boards.filter((b) => b !== undefined)
    const mine = got.find((b) => b.days.some((d) => d.date === date))
    return mine && { ...mine, days: got.flatMap((b) => b.days) }
  }, [boards, date])
  const index = useMemo(() => board && indexBoard(board), [board])

  /** 그날의 교시마다 수업이 있는 칸과, 옮길 수 없으면 그 이유. 합반이면 한 교시에 여러 칸 */
  const slots = useMemo(() => {
    const classes = new Set(board && classesOf(board).map((g) => g.id))
    const cells = (board && findDay(board, date)?.cells) ?? []
    const mine = cells.filter(
      (c) =>
        classes.has(c.group_id) &&
        (kind === 'group' ? c.group_id === id : !!id && c.teacher_ids.includes(id)) &&
        (c.status === 'event' || hasLesson(c)),
    )
    return PERIODS.map((period) => {
      const here = mine.filter((c) => c.period_number === period)
      const reasons = here.map((c) => whyNotMovable(c)).filter((r) => r !== null)
      return {
        period,
        refs: here.map((c): CellRef => ({ date, period_number: period, group_id: c.group_id })),
        blocked: here.length ? (reasons[0] ?? null) : '수업이 없어요',
      }
    })
  }, [board, date, kind, id])
  const sources = useMemo(
    () =>
      slots
        .filter((s) => !s.blocked && (!periods || periods.includes(s.period)))
        .flatMap((s) => s.refs),
    [slots, periods],
  )
  const asked = sources.flatMap((s) => weeks.map((week) => ({ s, week })))
  const { data: answers, pending } = useQueries({
    queries: asked.map(({ s, week }) => candidatesQuery(s, week)),
    combine: mergeAnswers,
  })
  const { data: todayPeriods } = usePeriods(today(), true)
  const loading = sources.length > 0 && (pending || boards.some((b) => !b))
  const plans = useMemo(() => {
    if (!board || !index || loading) return []
    const checks = sources.map((s, i) =>
      weekChecks(board, index, s, weeks, answers.slice(i * weeks.length)),
    )
    return planMoves({
      board,
      sources,
      checks,
      absent: kind === 'teacher' ? id : null,
      passed: pastCheck(todayPeriods),
      count,
    })
  }, [board, index, loading, sources, weeks, answers, todayPeriods, count, kind, id])

  const plan = plans.find((p) => planKey(p) === chosen) ?? plans[0] ?? null
  const changes = useMemo(
    () =>
      board && plan
        ? pairsOf(plan).flatMap((p) => toChanges(board, p.source, p.target, crypto.randomUUID()))
        : null,
    [board, plan],
  )
  const validation = useValidation(changes)
  const { undo } = useUndo()
  const swap = useSwap(() => {
    showSnackbar('수업을 옮겼어요', { label: '되돌리기', run: () => undo.mutate(undefined) })
    onSaved()
  })
  return {
    board,
    index,
    failed: failed || (!pending && answers.some((a) => !a)),
    slots,
    sources,
    loading,
    plans,
    plan,
    validation,
    canSave: !!plan && !validation.isFetching && !!validation.data?.ok,
    saving: swap.isPending,
    error: swap.error ? (isStale(swap.error) ? STALE : errorText(swap.error)) : null,
    resetError: swap.reset,
    save: () =>
      board &&
      plan &&
      swap.mutate({
        swaps: pairsOf(plan).map((p) => toStep(board, p.source, p.target)),
        memo: memo.trim() || null,
      }),
  }
}
