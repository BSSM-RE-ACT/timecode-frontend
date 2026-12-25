import { useQuery } from '@tanstack/react-query'
import { WeeklyQueryStatus } from './WeeklyQueryStatus'
import {
  WeeklyRequestError,
  retryWeeklyRequest,
  targetLabels,
  type TimetableTarget,
} from '../timetable-targets'

type TimetableCell = { status: 'normal' | 'changed' | 'cancelled' | 'event' }
type TimetableDay = { date: string; cells: TimetableCell[] }

function isTimetableCell(value: unknown): value is TimetableCell {
  return (
    typeof value === 'object' &&
    value !== null &&
    'status' in value &&
    (value.status === 'normal' ||
      value.status === 'changed' ||
      value.status === 'cancelled' ||
      value.status === 'event')
  )
}

function isTimetableDay(value: unknown): value is TimetableDay {
  return (
    typeof value === 'object' &&
    value !== null &&
    'date' in value &&
    typeof value.date === 'string' &&
    'cells' in value &&
    Array.isArray(value.cells) &&
    value.cells.every(isTimetableCell)
  )
}

async function fetchTimetable(
  target: TimetableTarget,
  targetId: number,
  week: string,
  signal: AbortSignal,
): Promise<TimetableDay[]> {
  const params = new URLSearchParams({ week })
  const label = targetLabels[target].name
  const response = await fetch(`/api/timetable/${target}/${targetId}?${params}`, { signal })
  if (!response.ok) {
    throw new WeeklyRequestError(response.status)
  }

  const data: unknown = await response.json()
  if (
    typeof data !== 'object' ||
    data === null ||
    !('days' in data) ||
    !Array.isArray(data.days) ||
    !data.days.every(isTimetableDay)
  ) {
    throw new Error(`${label} 시간표의 응답 형식이 올바르지 않아요.`)
  }

  return data.days
}

type Props = { target: TimetableTarget; targetId: number; week: string }

export function WeeklyTimetable({ target, targetId, week }: Props) {
  const {
    data: days,
    isPending,
    isError,
    error,
    refetch,
  } = useQuery({
    retry: retryWeeklyRequest,
    queryKey: ['weekly-timetable', target, targetId, week],
    queryFn: ({ signal }) => fetchTimetable(target, targetId, week, signal),
  })

  const cells = days?.flatMap(({ cells }) => cells) ?? []
  const lessons = cells.filter(({ status }) => status === 'normal' || status === 'changed').length
  const changed = cells.filter(({ status }) => status === 'changed').length
  const cancelled = cells.filter(({ status }) => status === 'cancelled').length
  return (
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
  )
}
