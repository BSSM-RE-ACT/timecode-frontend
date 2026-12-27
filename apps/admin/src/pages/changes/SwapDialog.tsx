import { useMemo, useState } from 'react'
import { useQueries } from '@tanstack/react-query'
import type { BoardRead, CellRef } from '@timecode/api'
import { cn } from '@timecode/ui'
import { addDays, dayName, mondayOf, shortDate, weekday } from '../../schedule/dates'
import { useBoard } from '../../schedule/queries'
import { showSnackbar } from '../../schedule/snackbarStore'
import { useUndo } from '../../schedule/useUndo'
import { candidatesQuery, errorText, useSwap, useValidation } from '../../timetable/api'
import { findCell, findDay, indexBoard, refKey, sameRef } from '../../timetable/board'
import { checkWeek, mergeChecks, toChanges, toStep } from '../../timetable/swap'
import { classesOf, PERIODS, slotLabel } from '../../timetable/week'
import { WeekNav } from '../../timetable/WeekNav'
import { brokenRun, checkRun, lessonRun, runSteps } from './cellChange'
import { CheckLine } from './CheckLine'
import { ChangeDialog, InfoRows, MemoInput, TogetherCheck } from './ChangeDialog'
import { hasLesson } from './changeForm'
import { IdSelect } from './fields'
import { periodRange } from './text'
import { togetherSwap, togetherWeek } from './together'

type Props = {
  board: BoardRead
  cell: CellRef
  /** 수업이동으로 시간표에서 먼저 고른 칸 */
  initialTarget?: CellRef
  onClose: () => void
}

/** 수업교체: 왼쪽이 대상시간표, 오른쪽이 교체시간표. 아래 주간표에서 바로 골라도 된다 */
export function SwapDialog({ board, cell: ref, initialTarget, onClose }: Props) {
  const run = lessonRun(board, ref)
  const [together, setTogether] = useState(true)
  const sources = useMemo(() => (together ? lessonRun(board, ref) : [ref]), [board, ref, together])
  const [date, setDate] = useState(initialTarget?.date ?? ref.date)
  const [period, setPeriod] = useState<number | null>(initialTarget?.period_number ?? null)
  /** 같은 교시를 함께 바꾸려고 직접 고른 다른 반 */
  const [extra, setExtra] = useState<number[]>([])
  const [memo, setMemo] = useState('')

  const week = mondayOf(date)
  const other = useBoard(date)
  const sameWeek = week === mondayOf(ref.date)
  /** 교체할 날이 다른 주면 두 주를 이어 붙여 한 시간표로 다룬다 */
  const all = useMemo(
    () =>
      sameWeek ? board : other.data && { ...board, days: [...board.days, ...other.data.days] },
    [sameWeek, board, other.data],
  )
  const index = useMemo(() => all && indexBoard(all), [all])

  // 교사 출장·빈 칸 고정은 서버만 안다. 답은 수업이 있는 주의 칸만 온다
  const candidates = useQueries({ queries: sources.map((s) => candidatesQuery(s)) })
  const answers =
    !all || !index
      ? []
      : sources.map((s, i) => {
          const server = candidates[i]?.data
          return server && mergeChecks(checkWeek(board, index, s), server)
        })
  /** 다른 반까지 함께 바꾸면 되는 칸 */
  const wider = useMemo(() => {
    if (!all || !index) return null
    const starts = [0, 1, 2, 3, 4].flatMap((i) =>
      PERIODS.map((n) => ({
        date: addDays(week, i),
        period_number: n,
        group_id: ref.group_id,
      })),
    )
    return togetherWeek(all, index, sources, starts, extra)
  }, [all, index, sources, week, ref.group_id, extra])
  /** 이 반만 바꿀 수 있으면 그렇게 하고, 다른 반과 겹치면 그 반도 함께 바꾸는 방법을 찾는다 */
  const check = (start: CellRef) => {
    if (!all || !index) return null
    if (extra.length)
      return wider?.get(refKey(start)) ?? togetherSwap(all, index, sources, start, extra)
    const alone = checkRun(all, index, sources, start, answers)
    if (alone.ok) return alone
    const found = wider?.get(refKey(start))
    // 이 반만으로 되는데 막혔다면 교사 출장처럼 서버만 아는 이유라 함께 바꿔도 안 된다
    return found && found.groups.length > 1 ? found : alone
  }

  const start = period ? { date, period_number: period, group_id: ref.group_id } : null
  const result = start && check(start)
  const ok = !!result?.ok
  /** 함께 바꿀 다른 반까지 담은 결과. 이 반만 바꾸면 null */
  const joint = result?.ok && 'pairs' in result ? result : null
  const mates = joint?.groups.filter((id) => id !== ref.group_id) ?? []
  const isJoint = !!joint
  const steps = useMemo(() => {
    if (!all || !ok || !period) return null
    const at = { date, period_number: period, group_id: ref.group_id }
    const found = isJoint && wider?.get(refKey(at))
    return found
      ? found.pairs.map((p) => toStep(all, p.source, p.target))
      : runSteps(all, sources, at)
  }, [all, ok, isJoint, wider, period, sources, date, ref.group_id])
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
    onClose()
  })

  const text = (at: CellRef) => {
    const c = all && findCell(all, at)
    return index && hasLesson(c) ? index.lessonText(c) : '빈 시간'
  }
  const broken = all && ok && start ? brokenRun(all, start, sources.length) : 0
  const code = (id: number) => index?.groupCode(id) ?? ''
  const grade = board.groups.find((g) => g.id === ref.group_id)?.grade
  const others = classesOf(board).filter((g) => g.grade === grade && g.id !== ref.group_id)
  const targets = start && sources.map((_, i) => ({ ...start, period_number: period! + i }))

  return (
    <ChangeDialog
      wide
      title="수업교체"
      onClose={onClose}
      onSubmit={() => steps && swap.mutate({ swaps: steps, memo: memo.trim() || null })}
      disabled={!steps || validation.isFetching || !validation.data?.ok}
      pending={swap.isPending}
      error={swap.error ? errorText(swap.error) : null}
      status={steps && <CheckLine {...validation} />}
    >
      <div className="flex flex-col gap-5 sm:flex-row sm:gap-8">
        <InfoRows
          title="대상시간표"
          rows={[
            ['반', index?.groupCode(ref.group_id)],
            ['일자', shortDate(ref.date)],
            ['교시', periodRange(sources)],
            ['과목정보', text(ref)],
          ]}
        />
        <InfoRows
          title="교체시간표"
          rows={[
            ['반', index?.groupCode(ref.group_id)],
            [
              '일자',
              <input
                key="date"
                type="date"
                required
                aria-label="교체할 일자"
                className="h-9 w-full rounded-md border border-line-strong bg-surface px-3 text-sm"
                value={date}
                onChange={(e) => {
                  if (!e.target.value) return
                  setDate(e.target.value)
                  setPeriod(null)
                }}
              />,
            ],
            [
              '교시',
              <span key="period" className="block [&_select]:h-9">
                <IdSelect
                  placeholder="교시 선택"
                  value={period}
                  disabled={!all || weekday(date) > 5}
                  onChange={setPeriod}
                  options={PERIODS.map((n) => {
                    const c = check({ date, period_number: n, group_id: ref.group_id })
                    return { value: n, label: `${n}교시`, disabled: !c?.ok }
                  })}
                />
              </span>,
            ],
            ['과목정보', targets ? [...new Set(targets.map(text))].join(' / ') : '-'],
          ]}
        />
      </div>
      <TogetherCheck
        count={run.length}
        checked={together}
        onChange={(v) => {
          setTogether(v)
          setPeriod(null)
        }}
      />

      {others.length > 0 && (
        <div role="group" aria-label="함께 바꿀 반" className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[13px] text-fg-muted">함께 바꿀 반</span>
          {others.map((g) => {
            const picked = extra.includes(g.id)
            const needed = !picked && mates.includes(g.id)
            return (
              <button
                key={g.id}
                type="button"
                aria-pressed={picked || needed}
                disabled={needed}
                title={needed ? '교사나 교실이 겹쳐서 꼭 함께 바꿔야 해요' : undefined}
                className={cn(
                  'h-8 rounded-md border px-2.5 text-[13px] font-medium',
                  picked || needed
                    ? 'border-fg bg-fg text-white'
                    : 'border-line-strong text-fg-secondary hover:bg-subtle',
                )}
                onClick={() =>
                  setExtra(picked ? extra.filter((id) => id !== g.id) : [...extra, g.id])
                }
              >
                {g.code}
              </button>
            )
          })}
        </div>
      )}

      <section className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[13px] text-fg-muted">
            {candidates.some((c) => c.isPending)
              ? '바꿀 수 있는 시간을 찾고 있어요…'
              : '테두리가 있는 칸을 누르면 바로 골라져요. +가 붙은 칸은 그 반도 함께 바꿔요.'}
          </p>
          <WeekNav
            week={week}
            onChange={(w) => {
              setDate(addDays(w, Math.min(weekday(date), 5) - 1))
              setPeriod(null)
            }}
          />
        </div>
        {!all || !index ? (
          <p className="py-10 text-center text-sm text-fg-muted">
            {other.isError ? '시간표를 불러오지 못했어요.' : '불러오는 중…'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] table-fixed border-separate border-spacing-1 text-xs">
              <colgroup>
                <col className="w-6" />
              </colgroup>
              <thead>
                <tr className="text-fg-secondary">
                  <th aria-label="교시" />
                  {[0, 1, 2, 3, 4].map((i) => (
                    <th key={i} scope="col" className="font-medium">
                      {dayName(addDays(week, i))}{' '}
                      <span className="font-mono font-normal text-fg-muted">
                        {Number(addDays(week, i).slice(8))}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {PERIODS.map((n) => (
                  <tr key={n}>
                    <th scope="row" className="font-mono font-normal text-fg-muted">
                      {n}
                    </th>
                    {[0, 1, 2, 3, 4].map((i) => {
                      const at = {
                        date: addDays(week, i),
                        period_number: n,
                        group_id: ref.group_id,
                      }
                      const mine = sources.some((s) => sameRef(s, at))
                      const picked = !!targets?.some((t) => sameRef(t, at))
                      const c = mine ? null : check(at)
                      const lesson = findCell(all, at)
                      const more =
                        c?.ok && 'groups' in c
                          ? c.groups.filter((id) => id !== ref.group_id && !extra.includes(id))
                          : []
                      const codes = more.map(code).join(', ')
                      const label = `${shortDate(at.date)} ${n}교시 ${text(at)}${codes && ` · ${codes} 함께`}`
                      return (
                        <td key={refKey(at)} className="p-0">
                          <button
                            type="button"
                            disabled={!c?.ok}
                            aria-pressed={picked}
                            aria-label={label}
                            title={mine ? '지금 고른 수업' : c && !c.ok ? c.reason : label}
                            onClick={() => {
                              setDate(at.date)
                              setPeriod(n)
                            }}
                            className={cn(
                              'flex h-10 w-full flex-col justify-center rounded-cell px-1.5 text-left leading-[1.3]',
                              mine ? 'bg-fg text-white' : picked ? 'bg-brand-50' : 'bg-subtle',
                              picked && 'outline-2 outline-brand-500',
                              !picked &&
                                c?.ok &&
                                'outline-1 outline-brand-500 outline-dashed hover:bg-brand-50',
                              !mine && !picked && !c?.ok && 'opacity-40',
                            )}
                          >
                            {hasLesson(lesson) ? (
                              <>
                                <span className="flex justify-between gap-1 font-medium">
                                  <span className="truncate">
                                    {index.subjectName(lesson.subject_id)}
                                  </span>
                                  {codes && (
                                    <span className="shrink-0 text-[10px] text-brand-600">
                                      +{more.length > 1 ? `${more.length}반` : codes}
                                    </span>
                                  )}
                                </span>
                                <span className="truncate text-[11px]">
                                  {lesson.teacher_ids.map(index.teacherName).join(', ')}
                                </span>
                              </>
                            ) : (
                              <span className="text-fg-muted">
                                {findDay(all, at.date)?.day_off
                                  ? '휴일'
                                  : lesson?.status === 'event'
                                    ? '행사'
                                    : ''}
                              </span>
                            )}
                          </button>
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {result && !result.ok && (
        <p role="alert" className="text-sm text-cancel-fg">
          {result.reason}
        </p>
      )}
      {joint && mates.length > 0 && (
        <div className="text-sm">
          <p className="font-medium">{mates.map(code).join(', ')}도 같은 교시끼리 함께 바꿔요.</p>
          <ul className="mt-1 text-[13px] text-fg-secondary">
            {joint.pairs
              .filter((p) => p.source.group_id !== ref.group_id)
              .map((p) => (
                <li key={refKey(p.source)}>
                  {code(p.source.group_id)} · {slotLabel(p.source.date, p.source.period_number)}{' '}
                  {text(p.source)} ↔ {slotLabel(p.target.date, p.target.period_number)}{' '}
                  {text(p.target)}
                </li>
              ))}
          </ul>
        </div>
      )}
      {broken > 0 && (
        <p className="text-sm text-changed-fg">
          교체할 시간은 {broken}시간 이어진 수업의 일부라 수업이 나뉘어요.
        </p>
      )}
      <MemoInput value={memo} onChange={setMemo} />
    </ChangeDialog>
  )
}
