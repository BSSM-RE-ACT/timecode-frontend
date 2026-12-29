import { useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMe } from '../auth'
import { WeekNavigation } from '../components/WeekNavigation'
import { TimetableStatus, WeeklyQueryStatus } from '../components/WeeklyQueryStatus'
import { CompareLink } from '../components/CompareLink'
import { DayTabs } from '../components/DayTabs'
import { HomeroomTimetable } from '../components/HomeroomTimetable'
import { LessonDetail } from '../components/LessonDetail'
import { MyDay } from '../components/MyDay'
import { WeeklyGrid } from '../components/WeeklyGrid'
import { fetchMyLessons } from '../lesson-days'
import { cn } from '@timecode/ui'
import {
  changedBlocks,
  findLunch,
  visibleDays,
  weekSummary,
  type Block,
  isCancelled,
} from '../timetable-grid'
import { retryWeeklyRequest, WeeklyRequestError } from '../timetable-targets'
import { useNow } from '../use-now'
import { usePeriods } from '../use-timetable'
import { useWeek } from '../use-week'

export function MyLessonsPage() {
  const me = useMe({ always: true })
  const { week, currentWeek, setWeek } = useWeek()
  const qc = useQueryClient()
  const lessons = useQuery({
    queryKey: ['my-lessons', me.data?.id, week],
    enabled: !!me.data && !me.isError,
    queryFn: ({ signal }) => fetchMyLessons(week, signal),
    retry: retryWeeklyRequest,
    gcTime: 0,
    staleTime: 0,
  })
  const now = useNow()
  const isThisWeek = week === currentWeek
  const [pickedDay, setPickedDay] = useState<string | null>(null)
  const [selected, setSelected] = useState<{ date: string; block: Block } | null>(null)
  const days = lessons.data && !lessons.isError ? visibleDays(lessons.data.days) : []
  const homeroom = lessons.data?.homeroom
  const day =
    days.find(({ date }) => date === pickedDay) ??
    days.find(({ date }) => date === now.date) ??
    days[0]
  // 단축 수업 날에는 교시 시각이 다르다. 모바일은 고른 날, PC 표는 오늘(다른 주는 월요일)의 시각
  const dayPeriods = usePeriods(day?.date ?? week, !!day)
  const weekPeriods = usePeriods(isThisWeek ? now.date : week, !!day)
  const lunch = findLunch(weekPeriods)
  const changed = changedBlocks(days, lunch?.after ?? null)
  const status = lessons.error instanceof WeeklyRequestError ? lessons.error.status : null
  useEffect(() => {
    if (status === 401) void qc.invalidateQueries({ queryKey: ['me'] })
  }, [qc, status])
  if (me.isPending || me.isError)
    return <WeeklyQueryStatus label="내 계정" error={me.error} onRetry={() => void me.refetch()} />
  if (!me.data) return <Navigate to="/teacher/login" replace />
  return (
    <section className="mt-4 w-full md:mt-0">
      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center md:justify-between">
        <div>
          <h1 className="text-xl font-bold md:text-2xl">내 수업 시간표</h1>
          {day && (
            <p className="mt-0.5 hidden text-sm text-fg-secondary md:block">
              {weekSummary(
                'teachers',
                days,
                changed.length,
                isThisWeek,
                changed.filter(isCancelled).length,
              )}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-2">
            <Link
              to="/free"
              className="flex min-h-11 items-center text-[13px] font-medium md:min-h-8 md:font-normal md:text-fg-secondary"
            >
              <span className="flex h-8 items-center rounded-md border border-line-strong px-2.5 hover:bg-subtle">
                빈 시간 찾기
              </span>
            </Link>
            <CompareLink kind="teachers" id="me" week={week} />
          </div>
          <WeekNavigation week={week} currentWeek={currentWeek} onChange={setWeek} />
        </div>
      </div>
      {status === 403 || status === 409 ? (
        <p role="alert" className="mt-6 text-sm text-fg-secondary">
          {status === 403 ? '연결된 교사 정보가 없어요.' : '교사 정보가 중복으로 연결돼 있어요.'}{' '}
          교무부에 확인해 주세요.
        </p>
      ) : lessons.isPending || lessons.isError ? (
        <TimetableStatus
          shape="list"
          error={lessons.error}
          onRetry={() => void lessons.refetch()}
        />
      ) : (
        day && (
          <div
            className={cn(
              // 담임은 내 수업과 반 시간표를 나란히 본다
              homeroom && 'flex flex-col gap-8 xl:grid xl:grid-cols-2 xl:gap-8 md:mt-5',
            )}
          >
            <div className="min-w-0">
              {homeroom && (
                <h2 className="hidden text-lg leading-[1.4] font-bold md:block">내 수업</h2>
              )}
              <div className="mt-2 md:hidden">
                <DayTabs
                  dates={days.map(({ date }) => date)}
                  selected={day.date}
                  today={now.date}
                  onSelect={setPickedDay}
                />
                <MyDay
                  day={day}
                  periods={dayPeriods}
                  now={now}
                  onSelect={(block) => setSelected({ date: day.date, block })}
                />
              </div>
              <div className="hidden md:block">
                <WeeklyGrid
                  caption="내 수업 주간 시간표"
                  target="teachers"
                  days={days}
                  periods={weekPeriods}
                  lunch={lunch}
                  now={now}
                  onSelect={(date, block) => setSelected({ date, block })}
                />
              </div>
            </div>
            {homeroom && (
              <HomeroomTimetable
                homeroom={homeroom}
                week={week}
                date={day.date}
                dayPeriods={dayPeriods}
                weekPeriods={weekPeriods}
                now={now}
              />
            )}
          </div>
        )
      )}
      {selected && (
        <LessonDetail
          {...selected}
          target="teachers"
          targetId={null}
          periods={selected.date === day?.date ? dayPeriods : weekPeriods}
          onClose={() => setSelected(null)}
        />
      )}
    </section>
  )
}
