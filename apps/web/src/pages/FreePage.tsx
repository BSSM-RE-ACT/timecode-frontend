import { useEffect, useState } from 'react'
import { Navigate } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { periodName } from '@timecode/api'
import { cn } from '@timecode/ui'
import { useMe } from '../auth'
import { DayTabs } from '../components/DayTabs'
import { StateMessage } from '../components/StateMessage'
import { TimetableStatus, WeeklyQueryStatus } from '../components/WeeklyQueryStatus'
import { WeekNavigation } from '../components/WeekNavigation'
import { fetchFree, firstPeriod, type FreeKind } from '../free'
import { retryWeeklyRequest, WeeklyRequestError } from '../timetable-targets'
import { useNow } from '../use-now'
import { usePeriods } from '../use-timetable'
import { useWeek } from '../use-week'
import { addDays, shortDateLabel } from '../weekly-date'

const KINDS: { value: FreeKind; label: string; empty: string }[] = [
  { value: 'teachers', label: '공강 선생님', empty: '이 교시에 공강인 선생님이 없어요.' },
  { value: 'rooms', label: '빈 특별실', empty: '이 교시에 빈 특별실이 없어요.' },
]

/** 교직원용 빈 시간 찾기 (Figma WEB/M 공강·교실 현황). 조회 전용이다 */
export function FreePage() {
  const me = useMe({ always: true })
  const qc = useQueryClient()
  const now = useNow()
  const { week, currentWeek, setWeek } = useWeek()
  const [kind, setKind] = useState<FreeKind>('teachers')
  const [weekday, setWeekday] = useState<number | null>(null)
  const [picked, setPicked] = useState<number | null>(null)

  const dates = [0, 1, 2, 3, 4].map((index) => addDays(week, index))
  const date = dates[weekday ?? Math.max(dates.indexOf(now.date), 0)]!
  const times = usePeriods(date, !!me.data)
  const free = useQuery({
    queryKey: ['free', kind, date],
    enabled: !!me.data && !me.isError,
    queryFn: ({ signal }) => fetchFree(kind, date, signal),
    retry: retryWeeklyRequest,
    gcTime: 0,
  })
  const isSignedOut = free.error instanceof WeeklyRequestError && free.error.status === 401
  useEffect(() => {
    if (isSignedOut) void qc.invalidateQueries({ queryKey: ['me'] })
  }, [isSignedOut, qc])

  if (me.isPending || me.isError)
    return <WeeklyQueryStatus label="내 계정" error={me.error} onRetry={() => void me.refetch()} />
  if (!me.data) return <Navigate to="/teacher/login" replace />

  const periods = free.data?.periods ?? []
  const wanted = picked ?? firstPeriod(times, date === now.date ? now.time : null)
  const current = periods.find(({ number }) => number === wanted) ?? periods[0]
  const time = times.find(({ number }) => number === current?.number)

  return (
    <section className="mx-auto mt-4 w-full max-w-3xl md:mt-0">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h1 className="text-xl font-bold md:text-2xl">빈 시간 찾기</h1>
        <WeekNavigation week={week} currentWeek={currentWeek} onChange={setWeek} />
      </div>

      <div role="group" aria-label="찾을 대상" className="mt-2 flex gap-2">
        {KINDS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={kind === value}
            onClick={() => setKind(value)}
            className={cn(
              'min-h-11 flex-1 cursor-pointer rounded-md border text-sm md:min-h-10 md:flex-none md:px-4',
              kind === value
                ? 'border-brand-500 bg-brand-50 font-medium text-brand-600'
                : 'border-line-strong hover:bg-subtle',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-2">
        <DayTabs
          dates={dates}
          selected={date}
          today={now.date}
          onSelect={(next) => setWeekday(dates.indexOf(next))}
        />
      </div>

      {free.isPending || free.isError ? (
        <TimetableStatus shape="list" error={free.error} onRetry={() => void free.refetch()} />
      ) : !current ? (
        <StateMessage
          mark
          className="mt-4"
          title={free.data.dayOff ? '수업이 없는 날이에요' : '이날의 교시표가 없어요'}
        />
      ) : (
        <>
          <div role="group" aria-label="교시" className="mt-4 flex flex-wrap gap-1.5">
            {periods
              // 방과후 두 교시는 한 묶음이라 첫 교시만 보여 준다
              .filter(({ number }) => number !== 9 && number !== 11)
              .map(({ number }) => (
                <button
                  key={number}
                  type="button"
                  aria-pressed={number === current.number}
                  aria-label={periodName(number)}
                  onClick={() => setPicked(number)}
                  className={cn(
                    'min-h-11 min-w-10 flex-1 cursor-pointer rounded-md border px-1 font-mono text-sm whitespace-nowrap',
                    number === current.number
                      ? 'border-fg bg-fg text-surface'
                      : 'border-line-strong hover:bg-subtle',
                  )}
                >
                  {number > 7 ? periodName(number) : number}
                </button>
              ))}
          </div>
          <h2 className="mt-4 border-b border-line pb-3 font-mono text-xs leading-[1.3] font-normal text-fg-muted">
            {shortDateLabel(date)} · {periodName(current.number)}
            {time && ` · ${time.start}`} · {current.rows.length}
            {kind === 'teachers' ? '명' : '곳'}
          </h2>
          {current.rows.length === 0 ? (
            <p role="status" className="py-12 text-center text-sm text-fg-secondary">
              {KINDS.find(({ value }) => value === kind)!.empty}
            </p>
          ) : (
            <ul>
              {current.rows.map(({ id, name, detail }) => (
                <li
                  key={id}
                  className="flex min-h-12 items-center justify-between gap-4 border-b border-line text-sm"
                >
                  <span className="font-medium">{name}</span>
                  <span className="text-right text-xs text-fg-secondary">{detail}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  )
}
