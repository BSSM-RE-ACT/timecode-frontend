import { useState } from 'react'
import { Link } from 'react-router'
import { blockOf, periodName } from '@timecode/api'
import { Button, cn } from '@timecode/ui'
import { hasCell } from '../cell-changes'
import { LessonDetail } from '../components/LessonDetail'
import { StateMessage } from '../components/StateMessage'
import { TimetableStatus } from '../components/WeeklyQueryStatus'
import { formatClass, type StudentClass } from '../student-preferences'
import {
  currentPeriod,
  findLunch,
  joinNames,
  periodLabel,
  toBlocks,
  toSlots,
  type Block,
  type GridDay,
  type Period,
} from '../timetable-grid'
import { useAfterschool } from '../use-afterschool'
import { useNow } from '../use-now'
import { useClassGroup, usePeriods, useWeekTimetable } from '../use-timetable'
import type { UnreadChanges } from '../use-unread-changes'
import { addDays, currentWeekStart, fullDateLabel, shortDateLabel } from '../weekly-date'

type Props = {
  selectedClass: StudentClass
  unread: UnreadChanges
  onOpenSettings: () => void
}

const hasLessons = ({ lessons }: GridDay) => lessons.length > 0

function LessonRow({
  block,
  period,
  isNow,
  isUnread,
  onSelect,
}: {
  block: Block
  period: Period | undefined
  isNow: boolean
  isUnread: boolean
  onSelect: () => void
}) {
  const cancelled = block.lessons.every(({ status }) => status === 'cancelled')
  const changed = block.lessons.some(({ change }) => change)
  const from = [...new Set(block.lessons.map(({ change }) => change?.from))]
    .filter(Boolean)
    .join(', ')
  const teacher = cancelled ? '' : joinNames(block, 'teacher')

  return (
    <li
      className={cn(
        'relative border-b border-line md:py-4',
        changed && 'md:rounded-cell md:border',
        cancelled
          ? 'bg-cancel-bg md:border-cancel-fg/40'
          : changed && 'bg-changed-bg md:border-changed',
      )}
    >
      <div
        className={cn(
          'flex min-h-[65px] items-center gap-4 px-3 py-2 md:min-h-0 md:gap-6 md:py-0',
          changed ? 'md:px-4' : 'md:px-0',
        )}
      >
        <div className="flex w-10 shrink-0 flex-col gap-0.5 md:w-16">
          <span className="text-sm leading-[1.5] text-fg-secondary md:text-[13px] md:font-medium">
            {periodLabel(block)}
          </span>
          {period && (
            <span className="font-mono text-[11px] leading-[1.3] text-fg-muted">
              {period.start}
            </span>
          )}
        </div>
        <div
          className={cn(
            'flex min-w-0 flex-1 flex-col gap-0.5 md:flex-row md:flex-wrap md:items-center md:gap-x-3',
            cancelled ? 'text-cancel-fg' : changed && 'text-changed-fg',
          )}
        >
          <span className="text-sm leading-[1.3] font-bold wrap-anywhere md:text-[17px]">
            {cancelled ? '휴강' : joinNames(block, 'subject') || '과목 미등록'}
          </span>
          <span
            className={cn(
              'text-[11px] leading-[1.3] wrap-anywhere md:text-sm',
              !changed && 'text-fg-secondary',
            )}
          >
            {[teacher, changed && !cancelled && '변경'].filter(Boolean).join(' · ')}
            {from && (
              <>
                {(teacher || !cancelled) && ' · '}
                <span className="sr-only">원래 </span>
                <s>{from}</s>
              </>
            )}
          </span>
        </div>
        {isUnread && (
          <span className="size-1.5 shrink-0 rounded-full bg-brand-500">
            <span className="sr-only">새로 바뀜</span>
          </span>
        )}
        {isNow && (
          <span className="shrink-0 rounded bg-brand-500 px-1.5 py-px text-xs leading-[1.4] text-white">
            지금
          </span>
        )}
      </div>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`${periodLabel(block)} 자세히`}
        onClick={onSelect}
        className="absolute inset-0 cursor-pointer rounded-cell hover:bg-fg/3 focus-visible:-outline-offset-2!"
      />
    </li>
  )
}

function NextDay({
  day,
  today,
  lunchAfter,
}: {
  day: GridDay
  today: string
  lunchAfter: number | null
}) {
  return (
    <section className="mt-6 lg:mt-0">
      <h2 className="border-b border-line pb-3 text-[17px] leading-[1.4] font-bold tracking-[-0.01em]">
        {day.date === addDays(today, 1) ? '내일' : '다음 수업일'} · {shortDateLabel(day.date)}
      </h2>
      <ul>
        {toBlocks(day.lessons, lunchAfter).map((block) => {
          const cancelled = block.lessons.every(({ status }) => status === 'cancelled')
          const changed = block.lessons.some(({ change }) => change)
          return (
            <li
              key={block.start}
              className="flex items-center gap-4 border-b border-line py-2 pl-3 text-sm leading-[1.5] lg:pl-0"
            >
              <span className="w-9 shrink-0 font-mono text-[13px] text-fg-muted">
                <span aria-hidden="true">
                  {blockOf(block.start)
                    ? `방${blockOf(block.start)}`
                    : block.start === block.end
                      ? block.start
                      : `${block.start}–${block.end}`}
                </span>
                <span className="sr-only">{periodLabel(block)}</span>
              </span>
              <span className="min-w-0 wrap-anywhere">
                {cancelled ? '휴강' : joinNames(block, 'subject') || '과목 미등록'}
              </span>
              {changed && !cancelled && (
                <span className="ml-auto shrink-0 text-xs text-changed-fg">변경</span>
              )}
            </li>
          )
        })}
      </ul>
      <Link
        to={`/weekly?week=${weekOf(day.date)}`}
        className="mt-1 inline-flex min-h-11 items-center text-[13px] font-medium text-fg-secondary hover:underline"
      >
        주간 시간표 보기 <span aria-hidden="true">&nbsp;→</span>
      </Link>
    </section>
  )
}

const weekOf = (date: string) =>
  date < addDays(currentWeekStart(), 7) ? currentWeekStart() : addDays(currentWeekStart(), 7)

/** 오늘 시간표 (Figma WEB/M 오늘, WEB/D 오늘) */
export function TodayPage({ selectedClass, unread, onOpenSettings }: Props) {
  const now = useNow()
  const week = currentWeekStart()
  const classGroup = useClassGroup(selectedClass)
  const groupId = classGroup.group?.id ?? null
  const { courseIds } = useAfterschool(week)
  const timetable = useWeekTimetable('groups', groupId, week, courseIds)
  const days = timetable.isError ? undefined : timetable.data?.gridDays
  const periods = usePeriods(now.date, groupId !== null)
  const [selected, setSelected] = useState<Block | null>(null)

  const laterThisWeek = days?.find((day) => day.date > now.date && hasLessons(day))
  // 금요일이나 주말에는 다음 주 첫 수업일을 보여 준다
  const nextWeek = useWeekTimetable(
    'groups',
    days && !laterThisWeek ? groupId : null,
    addDays(week, 7),
    courseIds,
  )
  const nextDay = laterThisWeek ?? nextWeek.data?.gridDays.find(hasLessons)

  const lunchAfter = findLunch(periods)?.after ?? null
  const todayInfo = days?.find(({ date }) => date === now.date)
  const slots = toSlots(todayInfo?.lessons ?? [])
  const nowPeriod = currentPeriod(periods, now.time)
  const current = slots.find(
    ({ start, end }) => nowPeriod && start <= nowPeriod.number && nowPeriod.number <= end,
  )
  // 방과후 강좌를 고르지 않았으면 정규 수업이 끝날 때가 끝이다
  const lastEnd = periods.find(({ number }) => number === slots.at(-1)?.end)?.end
  const isOver = lastEnd !== undefined && now.time >= lastEnd
  const subtitle =
    nowPeriod && current
      ? `지금 ${periodName(nowPeriod.number)} ${
          current.lessons.every(({ status }) => status === 'cancelled')
            ? '휴강'
            : joinNames(current, 'subject') || '과목 미등록'
        } · ${nowPeriod.end}에 끝나요`
      : slots.length > 0 && isOver
        ? '오늘 수업이 모두 끝났어요'
        : ''

  const query = groupId === null ? classGroup : timetable
  const isMissing = !!classGroup.data && !classGroup.group

  return (
    <div className="mt-2 lg:mt-3 lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-16">
      <section>
        <div className="pb-5 md:pb-6">
          <p className="hidden text-[13px] font-medium text-fg-muted md:mb-1.5 md:block">
            {formatClass(selectedClass)}
          </p>
          <h1 className="text-xl leading-[1.4] font-bold tracking-[-0.01em] md:text-[40px] md:leading-[1.2] md:tracking-normal">
            <time dateTime={now.date}>{fullDateLabel(now.date)}</time>
          </h1>
          {subtitle && (
            <p className="mt-1.5 hidden text-base text-fg-secondary md:block">{subtitle}</p>
          )}
        </div>

        {isMissing ? (
          <StateMessage title="선택한 반이 학급 목록에 없어요">
            <Button variant="secondary" className="min-h-11 md:min-h-10" onClick={onOpenSettings}>
              반 바꾸기
            </Button>
          </StateMessage>
        ) : !days ? (
          <TimetableStatus shape="list" error={query.error} onRetry={() => void query.refetch()} />
        ) : slots.length === 0 ? (
          <StateMessage
            mark
            className="md:min-h-[320px]"
            title="오늘은 수업이 없어요"
            description={todayInfo?.holiday}
          />
        ) : (
          <ul className="border-t border-line md:border-t-0">
            {slots.map((block) => (
              <LessonRow
                key={block.start}
                block={block}
                period={periods.find(({ number }) => number === block.start)}
                isNow={block === current}
                isUnread={hasCell(block, now.date, unread.cells)}
                onSelect={() => setSelected(block)}
              />
            ))}
          </ul>
        )}
      </section>

      {days && nextDay && <NextDay day={nextDay} today={now.date} lunchAfter={lunchAfter} />}

      {selected && (
        <LessonDetail
          date={now.date}
          block={selected}
          target="groups"
          targetId={groupId}
          periods={periods}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  )
}
