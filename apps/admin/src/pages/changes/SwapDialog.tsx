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
import { checkWeek, mergeChecks, toChanges } from '../../timetable/swap'
import { PERIODS } from '../../timetable/week'
import { WeekNav } from '../../timetable/WeekNav'
import { brokenRun, checkRun, lessonRun, runSteps } from './cellChange'
import { CheckLine } from './CheckLine'
import { ChangeDialog, InfoRows, MemoInput, TogetherCheck } from './ChangeDialog'
import { hasLesson } from './changeForm'
import { IdSelect } from './fields'
import { periodRange } from './text'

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
  const check = (start: CellRef) =>
    all && index ? checkRun(all, index, sources, start, answers) : null

  const start = period ? { date, period_number: period, group_id: ref.group_id } : null
  const result = start && check(start)
  const ok = !!result?.ok
  const steps = useMemo(
    () =>
      all && ok && period
        ? runSteps(all, sources, { date, period_number: period, group_id: ref.group_id })
        : null,
    [all, ok, period, sources, date, ref.group_id],
  )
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

      <section className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[13px] text-fg-muted">
            {candidates.some((c) => c.isPending)
              ? '바꿀 수 있는 시간을 찾고 있어요…'
              : '테두리가 있는 칸을 누르면 바로 골라져요.'}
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
                      const label = `${shortDate(at.date)} ${n}교시 ${text(at)}`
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
                                <span className="truncate font-medium">
                                  {index.subjectName(lesson.subject_id)}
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
      {broken > 0 && (
        <p className="text-sm text-changed-fg">
          교체할 시간은 {broken}시간 이어진 수업의 일부라 수업이 나뉘어요.
        </p>
      )}
      <MemoInput value={memo} onChange={setMemo} />
    </ChangeDialog>
  )
}
