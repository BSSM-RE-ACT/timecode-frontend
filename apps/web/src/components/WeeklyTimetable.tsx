import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { AlertBanner, cn } from '@timecode/ui'
import { useMe } from '../auth'
import { useCellChanges } from '../cell-changes'
import { saveLastWeek } from '../offline-timetable'
import {
  changedBlocks,
  countHours,
  findLunch,
  nowLessons,
  periodLabel,
  visibleDays,
  weekSummary,
  type Block,
} from '../timetable-grid'
import type { TimetableTarget } from '../timetable-targets'
import { useNow } from '../use-now'
import { usePeriods, useWeekTimetable } from '../use-timetable'
import type { UnreadChanges } from '../use-unread-changes'
import { useWeek } from '../use-week'
import { addDays } from '../weekly-date'
import { LessonDetail } from './LessonDetail'
import { StateMessage } from './StateMessage'
import { ChangedLessons, NowBar, NowCard, WeekStats } from './WeeklyAside'
import { WeeklyGrid } from './WeeklyGrid'
import { TimetableStatus } from './WeeklyQueryStatus'
import { WeekNavigation } from './WeekNavigation'

type Props = {
  title: ReactNode
  /** 오프라인 화면에 저장할 이름 */
  label: string
  target: TimetableTarget
  targetId: number | null
  /** 우리 반에서 마지막으로 본 뒤 바뀐 수업 */
  unread?: UnreadChanges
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
  unread,
  children,
  courseIds = NO_COURSES,
  footer,
}: Props) {
  const { week, currentWeek, setWeek } = useWeek()
  const now = useNow()
  const isThisWeek = week === currentWeek
  const isGroup = target === 'groups'

  const { data, dataUpdatedAt, isPending, isError, error, refetch } = useWeekTimetable(
    target,
    targetId,
    week,
    courseIds,
  )
  // 단축 수업 날에는 교시 시각이 다르다. 이번 주에는 오늘의 시각을 보여 준다.
  const periods = usePeriods(isThisWeek ? now.date : week, targetId !== null)
  // 변경 사유는 로그인한 교직원에게만 온다
  const isStaff = !!useMe().data
  const { data: changes } = useCellChanges(target, targetId, week, addDays(week, 6), isStaff)
  const [selected, setSelected] = useState<{ date: string; block: Block } | null>(null)

  const lessonDays = isError ? undefined : data?.lessonDays
  useEffect(() => {
    if (lessonDays) saveLastWeek({ label, week, updatedAt: dataUpdatedAt, days: lessonDays })
  }, [label, week, dataUpdatedAt, lessonDays])

  // 새로 바뀐 칸이 화면에 나오면 그 주는 확인한 것으로 적는다
  const hasUnread = unread?.hasUnread && !!lessonDays
  useEffect(() => {
    if (hasUnread) unread?.markSeen(week)
  }, [hasUnread, unread, week])

  const days = isError || !data ? null : visibleDays(data.gridDays)
  const isEmpty = days?.every(({ lessons }) => lessons.length === 0)
  const lunch = findLunch(periods)
  const lunchAfter = lunch?.after ?? null
  const changed = days ? changedBlocks(days, lunchAfter) : []
  const nowInfo = isGroup && days ? nowLessons(days, periods, lunchAfter, now) : null
  const todayChanged = isGroup ? changed.filter(({ date }) => date === now.date) : []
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
          <div className="flex items-center gap-1 md:gap-2">
            {target !== 'rooms' && targetId !== null && (
              <Link
                to={`/compare?${new URLSearchParams({ type: target, a: String(targetId), week })}`}
                className="flex min-h-11 shrink-0 items-center gap-1 rounded-md px-2 text-[13px] text-fg-secondary hover:bg-subtle md:min-h-8 md:border md:border-line-strong md:px-2.5"
              >
                <span aria-hidden="true">⇄</span> 비교
              </Link>
            )}
            <WeekNavigation week={week} currentWeek={currentWeek} onChange={setWeek} compact />
          </div>
        </div>

        {targetId === null ? (
          children
        ) : days ? (
          isEmpty ? (
            <StateMessage mark className="mt-4" title="이 주에는 수업이 없어요" />
          ) : (
            <>
              {todayChanged.length > 0 && (
                <AlertBanner
                  tone="changed"
                  label="변경"
                  className="mt-4 md:hidden"
                  action={
                    <Link to="/today" className="-my-3 flex min-h-11 items-center px-1">
                      보기
                    </Link>
                  }
                >
                  {todayChanged.length === 1
                    ? `오늘 ${periodLabel(todayChanged[0]!)} 수업이 바뀌었어요`
                    : `오늘 바뀐 수업이 ${todayChanged.length}건 있어요`}
                </AlertBanner>
              )}
              {nowInfo && <NowBar {...nowInfo} />}
              <WeeklyGrid
                caption={`${label} 주간 시간표`}
                target={target}
                days={days}
                periods={periods}
                lunch={lunch}
                now={now}
                unread={unread?.cells}
                onSelect={(date, block) => setSelected({ date, block })}
              />
            </>
          )
        ) : (
          (isPending || isError) && <TimetableStatus error={error} onRetry={() => void refetch()} />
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
          <ChangedLessons blocks={changed} target={target} title={changedTitle} cells={changes} />
        </aside>
      )}

      {selected && (
        <LessonDetail
          {...selected}
          target={target}
          targetId={targetId}
          periods={periods}
          onClose={() => setSelected(null)}
        />
      )}
    </section>
  )
}
