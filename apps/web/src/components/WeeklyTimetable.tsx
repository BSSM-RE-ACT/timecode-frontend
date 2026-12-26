import { useEffect, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { cn } from '@timecode/ui'
import { readLessonDays } from '../lesson-days'
import { saveLastWeek } from '../offline-timetable'
import {
  changedBlocks,
  countHours,
  findLunch,
  nowLessons,
  readGridDays,
  readPeriods,
  visibleDays,
  weekSummary,
} from '../timetable-grid'
import {
  WeeklyRequestError,
  retryWeeklyRequest,
  targetLabels,
  type TimetableTarget,
} from '../timetable-targets'
import { useNow } from '../use-now'
import { useWeek } from '../use-week'
import { ChangedLessons, NowBar, NowCard, WeekStats } from './WeeklyAside'
import { WeeklyGrid } from './WeeklyGrid'
import { WeeklyQueryStatus } from './WeeklyQueryStatus'
import { WeekNavigation } from './WeekNavigation'

async function fetchJson(
  path: string,
  params: Record<string, string> | string[][],
  signal: AbortSignal,
) {
  const response = await fetch(`${path}?${new URLSearchParams(params)}`, { signal })
  if (!response.ok) throw new WeeklyRequestError(response.status)
  return response.json()
}

async function fetchTimetable(
  target: TimetableTarget,
  targetId: number,
  courseIds: number[],
  week: string,
  signal: AbortSignal,
) {
  const data = courseIds.length
    ? await fetchJson(
        '/api/timetable/custom',
        [...[targetId, ...courseIds].map((id) => ['groups', String(id)]), ['week', week]],
        signal,
      )
    : await fetchJson(`/api/timetable/${target}/${targetId}`, { week }, signal)
  // 기기에 저장하는 값(lessonDays)에는 교사 이름이 없고, 화면에만 쓰는 값(gridDays)에는 있다
  return { lessonDays: readLessonDays(data, week), gridDays: readGridDays(data) }
}

type Props = {
  title: ReactNode
  /** 오프라인 화면에 저장할 이름 */
  label: string
  target: TimetableTarget
  targetId: number | null
  /** 조회할 대상이 아직 없을 때 표 대신 보여 줄 내용 */
  children: ReactNode
  /** 함께 볼 방과후 강좌. 아직 확인 중이면 null */
  courseIds?: number[] | null
  /** 표 바로 아래 */
  footer?: ReactNode
}

const NO_COURSES: number[] = []

export function WeeklyTimetable({
  title,
  label,
  target,
  targetId,
  children,
  courseIds = NO_COURSES,
  footer,
}: Props) {
  const { week, currentWeek, setWeek } = useWeek()
  const now = useNow()
  const isThisWeek = week === currentWeek
  const isGroup = target === 'groups'

  const { data, dataUpdatedAt, isPending, isError, error, refetch } = useQuery({
    retry: retryWeeklyRequest,
    queryKey: ['weekly-timetable', target, targetId, week, courseIds],
    queryFn: ({ signal }) => fetchTimetable(target, targetId!, courseIds!, week, signal),
    enabled: targetId !== null && courseIds !== null,
  })
  // 단축 수업 날에는 교시 시각이 다르다. 이번 주에는 오늘의 시각을 보여 준다.
  const periodDate = isThisWeek ? now.date : week
  // 교시 시각을 받지 못해도 시각만 빼고 시간표는 보여 준다
  const { data: periods = [] } = useQuery({
    retry: retryWeeklyRequest,
    queryKey: ['periods', periodDate],
    queryFn: async ({ signal }) =>
      readPeriods(await fetchJson('/api/periods', { date: periodDate }, signal)),
    enabled: targetId !== null,
  })

  const lessonDays = isError ? undefined : data?.lessonDays
  useEffect(() => {
    if (lessonDays) saveLastWeek({ label, week, updatedAt: dataUpdatedAt, days: lessonDays })
  }, [label, week, dataUpdatedAt, lessonDays])

  const days = isError || !data ? null : visibleDays(data.gridDays)
  const isEmpty = days?.every(({ lessons }) => lessons.length === 0)
  const lunch = findLunch(periods)
  const lunchAfter = lunch?.after ?? null
  const changed = days ? changedBlocks(days, lunchAfter) : []
  const nowInfo = isGroup && days ? nowLessons(days, periods, lunchAfter, now) : null
  const changedTitle = isThisWeek ? '이번 주 바뀐 수업' : '바뀐 수업'

  return (
    <section className="mt-4 md:mt-0 lg:grid lg:grid-cols-[minmax(0,1fr)_280px] lg:gap-10">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <div
            className={cn(
              'flex min-w-0 flex-1 flex-col',
              isGroup && 'md:flex-row md:flex-wrap md:items-baseline md:gap-x-2.5',
            )}
          >
            {title}
            {days && !isEmpty && (
              <p
                className={cn(
                  'text-xs leading-[1.5] text-fg-secondary md:text-sm',
                  isGroup && 'hidden md:block',
                )}
              >
                {weekSummary(target, days, changed.length, isThisWeek)}
              </p>
            )}
          </div>
          <WeekNavigation week={week} currentWeek={currentWeek} onChange={setWeek} compact />
        </div>

        {targetId === null ? (
          children
        ) : days ? (
          isEmpty ? (
            <p role="status" className="py-12 text-center text-sm text-fg-secondary">
              선택한 주에 등록된 시간표가 없어요.
            </p>
          ) : (
            <>
              {nowInfo && <NowBar {...nowInfo} />}
              <WeeklyGrid
                caption={`${label} 주간 시간표`}
                target={target}
                days={days}
                periods={periods}
                lunch={lunch}
                now={now}
              />
            </>
          )
        ) : (
          (isPending || isError) && (
            <div className="mt-4 max-w-lg rounded-lg border border-line bg-subtle px-4 py-3">
              <WeeklyQueryStatus
                label={targetLabels[target].name + ' 시간표'}
                error={error}
                onRetry={() => void refetch()}
              />
            </div>
          )
        )}
        {days && footer}
      </div>

      {days && !isEmpty && (
        <aside className="mt-8 flex flex-col gap-6 lg:mt-0 lg:pt-2">
          {nowInfo && <NowCard {...nowInfo} />}
          {!isGroup && (
            <WeekStats
              title={isThisWeek ? '이번 주' : '이 주'}
              hours={countHours(days)}
              changed={changed.length}
            />
          )}
          <ChangedLessons blocks={changed} target={target} title={changedTitle} />
        </aside>
      )}
    </section>
  )
}
