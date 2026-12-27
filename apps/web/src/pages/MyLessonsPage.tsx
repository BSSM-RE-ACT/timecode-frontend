import { useEffect } from 'react'
import { Link, Navigate } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMe } from '../auth'
import { WeekNavigation } from '../components/WeekNavigation'
import { TimetableStatus, WeeklyQueryStatus } from '../components/WeeklyQueryStatus'
import { LessonList } from '../components/LessonList'
import { fetchMyLessons } from '../lesson-days'
import { visibleDays } from '../timetable-grid'
import { retryWeeklyRequest, WeeklyRequestError } from '../timetable-targets'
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
  const status = lessons.error instanceof WeeklyRequestError ? lessons.error.status : null
  useEffect(() => {
    if (status === 401) void qc.invalidateQueries({ queryKey: ['me'] })
  }, [qc, status])
  if (me.isPending || me.isError)
    return <WeeklyQueryStatus label="내 계정" error={me.error} onRetry={() => void me.refetch()} />
  if (!me.data) return <Navigate to="/teacher/login" replace />
  return (
    <section className="mx-auto mt-4 w-full max-w-3xl md:mt-0">
      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center md:justify-between">
        <h1 className="text-xl font-bold md:text-2xl">내 수업 시간표</h1>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            to={`/compare?${new URLSearchParams({ type: 'teachers', a: 'me', week })}`}
            className="flex min-h-11 items-center gap-1 rounded-md px-2 text-[13px] text-fg-secondary hover:bg-subtle md:min-h-8 md:border md:border-line-strong md:px-2.5"
          >
            <span aria-hidden="true">⇄</span> 비교
          </Link>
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
        <LessonList days={visibleDays(lessons.data)} />
      )}
    </section>
  )
}
