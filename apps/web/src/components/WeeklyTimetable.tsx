import { useEffect } from 'react'
import { saveLastWeek } from '../offline-timetable'
import { readLessonDays, type LessonDay } from '../lesson-days'
import { useQuery } from '@tanstack/react-query'
import { LessonList } from './LessonList'
import { WeeklyQueryStatus } from './WeeklyQueryStatus'
import {
  WeeklyRequestError,
  retryWeeklyRequest,
  targetLabels,
  type TimetableTarget,
} from '../timetable-targets'

async function fetchTimetable(
  target: TimetableTarget,
  targetId: number,
  week: string,
  signal: AbortSignal,
): Promise<LessonDay[]> {
  const params = new URLSearchParams({ week })
  const response = await fetch(`/api/timetable/${target}/${targetId}?${params}`, { signal })
  if (!response.ok) {
    throw new WeeklyRequestError(response.status)
  }

  return readLessonDays(await response.json(), week)
}

type Props = { label: string; target: TimetableTarget; targetId: number; week: string }

export function WeeklyTimetable({ label, target, targetId, week }: Props) {
  const {
    data: days,
    dataUpdatedAt,
    isPending,
    isError,
    error,
    refetch,
  } = useQuery({
    retry: retryWeeklyRequest,
    queryKey: ['weekly-timetable', target, targetId, week],
    queryFn: ({ signal }) => fetchTimetable(target, targetId, week, signal),
  })

  useEffect(() => {
    if (days && !isError) saveLastWeek({ label, week, updatedAt: dataUpdatedAt, days })
  }, [label, week, dataUpdatedAt, days, isError])

  const cells = days?.flatMap(({ lessons }) => lessons) ?? []
  const lessons = cells.filter(({ status }) => status === 'normal' || status === 'changed').length
  const changed = cells.filter(({ status }) => status === 'changed').length
  const cancelled = cells.filter(({ status }) => status === 'cancelled').length
  return (
    <>
      <section
        aria-labelledby="weekly-summary-title"
        className="mt-4 max-w-lg rounded-lg border border-line bg-subtle px-4 py-3"
      >
        <h2 id="weekly-summary-title" className="text-sm font-semibold">
          주간 요약
        </h2>
        {isPending || isError ? (
          <WeeklyQueryStatus
            label={targetLabels[target].name + ' 시간표'}
            error={error}
            onRetry={() => void refetch()}
          />
        ) : (
          <p className="mt-1 text-sm text-fg-secondary" role="status">
            {cells.length === 0
              ? '선택한 주에 등록된 시간표가 없어요.'
              : `수업 ${lessons}교시 · 변경 ${changed}건 · 휴강 ${cancelled}건`}
          </p>
        )}
      </section>
      {/* 주간 그리드(TCF-6)가 나오기 전까지 수업을 날짜별 목록으로 보여 준다 */}
      {days && !isError && cells.length > 0 && <LessonList days={days} />}
    </>
  )
}
