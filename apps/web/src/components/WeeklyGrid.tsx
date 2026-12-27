import { AFTERSCHOOL_BLOCKS, BLOCK_NUMBERS, blockOf } from '@timecode/api'
import { cn } from '@timecode/ui'
import {
  currentPeriod,
  periodLabel,
  toBlocks,
  toSlots,
  type Block,
  type GridDay,
  type GridLesson,
  type Now,
  type Period,
} from '../timetable-grid'
import type { TimetableTarget } from '../timetable-targets'
import { hasCell } from '../cell-changes'
import { shortSubject } from '../subject-names'
import { weekdayLabel } from '../weekly-date'

type Lunch = { after: number; start: string; end: string } | null
type Props = {
  caption: string
  target: TimetableTarget
  days: GridDay[]
  periods: Period[]
  lunch: Lunch
  now: Now
  /** 마지막으로 본 뒤 바뀐 칸 (cellKey) */
  unread?: ReadonlySet<string>
  onSelect: (date: string, block: Block) => void
}

function LessonText({
  lesson,
  target,
  isNow,
}: {
  lesson: GridLesson
  target: TimetableTarget
  isNow: boolean
}) {
  const { change, status } = lesson
  const isGroup = target === 'groups'
  const cancelled = status === 'cancelled'
  const subject = lesson.subject || '과목 미등록'
  const title = cancelled ? '휴강' : isGroup ? subject : lesson.group
  const short = shortSubject(title)
  // 방과후 강좌는 교실로 찾아가야 해서 교실을 먼저 보여 준다
  const detail = isGroup
    ? blockOf(lesson.period)
      ? [lesson.room, lesson.teacher]
      : [lesson.teacher]
    : [subject, target === 'teachers' ? lesson.room : lesson.teacher]

  return (
    <div className="flex min-w-0 flex-col gap-0.5 md:gap-[3px]">
      <p
        className={cn(
          // 좁은 칸에서 네 글자 과목이 한 줄에 들어가게 한다
          isGroup && short.length > 3 ? 'text-xs' : 'text-[13px]',
          'leading-[1.4] font-medium wrap-anywhere md:text-sm md:leading-[1.3] md:font-bold',
          cancelled ? 'text-cancel-fg' : change ? 'text-changed-fg' : isNow && 'text-brand-600',
          isNow && !change && isGroup && 'md:text-fg',
        )}
      >
        {short === title ? (
          title
        ) : (
          <>
            <span aria-hidden="true" className="md:hidden">
              {short}
            </span>
            <span className="sr-only md:not-sr-only">{title}</span>
          </>
        )}
        {isNow && (
          <span className="sr-only text-xs font-normal text-brand-600 md:not-sr-only md:ml-1.5">
            지금
          </span>
        )}
        {change && !cancelled && <span className="sr-only"> 변경</span>}
      </p>
      {!cancelled && detail.some(Boolean) && (
        <p className="text-[11px] leading-[1.3] wrap-anywhere text-fg-secondary">
          {detail.filter(Boolean).map((text, index) => (
            <span key={index} className={index > 0 ? 'hidden md:inline' : undefined}>
              {index > 0 && ' · '}
              {text}
            </span>
          ))}
        </p>
      )}
      {change?.from && (
        <p className="hidden text-[11px] leading-[1.3] wrap-anywhere text-fg-muted md:block">
          <span className="sr-only">원래 </span>
          <s>{change.from}</s>
        </p>
      )}
    </div>
  )
}

function BlockCell({
  block,
  date,
  isUnread,
  onSelect,
  target,
  isToday,
  isNow,
}: {
  block: Block
  date: string
  isUnread: boolean
  onSelect: Props['onSelect']
  target: TimetableTarget
  isToday: boolean
  isNow: boolean
}) {
  const isGroup = target === 'groups'
  // 방과후 묶음은 표에서 한 줄이다
  const hours = blockOf(block.start) ? 1 : block.end - block.start + 1
  const cancelled = block.lessons.every(({ status }) => status === 'cancelled')
  const changed = !cancelled && block.lessons.some(({ change }) => change)
  const framed = cancelled || changed || isNow

  return (
    <td
      rowSpan={hours}
      className={cn(
        'relative border-b border-line p-0 align-top',
        isGroup
          ? 'border-l border-l-line/60 md:border-l-0'
          : 'text-center md:border-l md:text-left',
        !isGroup && isToday && 'bg-subtle',
        isGroup && hours > 1 && !framed && 'bg-subtle md:bg-transparent',
      )}
    >
      {framed && (
        <span
          aria-hidden="true"
          className={cn(
            'absolute inset-0.5 rounded-cell',
            cancelled
              ? 'bg-cancel-bg'
              : changed
                ? 'border border-changed bg-changed-bg'
                : 'border border-brand-500 bg-brand-50',
          )}
        />
      )}
      <div
        className={cn(
          'relative flex flex-col gap-1.5 py-2 md:py-3 md:pr-2.5',
          isGroup ? 'pr-0.5 pl-1.5 md:pl-3.5' : 'px-1 md:pl-3.5',
        )}
      >
        {block.lessons.map((lesson, index) => (
          <LessonText key={index} lesson={lesson} target={target} isNow={isNow} />
        ))}
        {hours > 1 && (
          <p className="sr-only text-[11px] leading-[1.3] text-fg-muted md:not-sr-only">
            {hours}시간 연속
          </p>
        )}
      </div>
      {hours > 1 && !framed && (
        <span
          aria-hidden="true"
          className="absolute inset-x-0 top-[72%] text-center font-mono text-[13px] font-medium text-fg-muted md:hidden"
        >
          =
        </span>
      )}
      {isUnread && (
        <span className="absolute right-1.5 bottom-1.5 md:top-1.5 md:bottom-auto size-1.5 rounded-full bg-brand-500">
          <span className="sr-only">새로 바뀜</span>
        </span>
      )}
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`${weekdayLabel(date)}요일 ${periodLabel(block)} 자세히`}
        onClick={() => onSelect(date, block)}
        className="absolute inset-0.5 cursor-pointer rounded-cell hover:bg-fg/3 focus-visible:-outline-offset-2!"
      />
    </td>
  )
}

export function WeeklyGrid({
  caption,
  target,
  days,
  periods,
  lunch,
  now,
  unread,
  onSelect,
}: Props) {
  const isGroup = target === 'groups'
  const columns = days.map(({ date, lessons, holiday }) => ({
    date,
    holiday: lessons.length === 0 ? holiday : undefined,
    // 선생님·교실 표는 빈 시간을 찾기 쉽도록 교시마다 칸을 나눈다
    blocks: isGroup ? toBlocks(lessons, lunch?.after ?? null) : toSlots(lessons),
  }))
  const hasAfterschool = days.some(({ lessons }) => lessons.some(({ period }) => blockOf(period)))
  const rows = [
    ...Array.from({ length: 7 }, (_, index) => index + 1),
    ...(hasAfterschool ? BLOCK_NUMBERS.map((block) => AFTERSCHOOL_BLOCKS[block][0]) : []),
  ]
  const nowPeriod = currentPeriod(periods, now.time)?.number
  // 휴일은 하루를 한 칸으로 묶는다. 학급 표는 점심 줄에서 한 번 끊는다
  const splitAfter = isGroup && lunch ? rows.indexOf(lunch.after) + 1 : 0

  return (
    <table className="mt-4 w-full table-fixed border-separate border-spacing-0 text-left md:mt-5">
      <caption className="sr-only">{caption}</caption>
      <colgroup>
        <col className={isGroup ? 'w-[22px] md:w-14' : 'w-[22px] md:w-[72px]'} />
      </colgroup>
      <thead>
        <tr>
          <th
            scope="col"
            className={cn(
              'border-b border-line-strong p-0',
              !isGroup && 'md:border-t md:border-t-line',
            )}
          >
            <span className="sr-only">교시</span>
          </th>
          {days.map(({ date }) => {
            const isToday = date === now.date
            return (
              <th
                key={date}
                scope="col"
                aria-current={isToday ? 'date' : undefined}
                className={cn(
                  'relative border-b border-line-strong px-0 pt-1 pb-0.5 text-center font-normal md:py-3 md:pl-3.5 md:text-left',
                  isGroup
                    ? 'border-l border-l-line/60 md:border-l-0'
                    : 'md:border-t md:border-l md:border-t-line md:border-l-line',
                  !isGroup && isToday && 'md:bg-subtle',
                )}
              >
                <time
                  dateTime={date}
                  className={cn(
                    'flex flex-col items-center md:flex-row md:gap-1.5',
                    isToday && 'text-brand-600',
                  )}
                >
                  <span
                    className={cn(
                      'text-xs leading-[1.4] md:text-sm md:leading-[1.35]',
                      !isToday && 'text-fg-muted md:text-fg-secondary',
                    )}
                  >
                    {weekdayLabel(date)}
                  </span>
                  <span className="font-mono text-[13px] leading-[1.3] font-medium">
                    {Number(date.slice(8))}
                  </span>
                  {isToday && <span className="sr-only text-xs md:not-sr-only">오늘</span>}
                </time>
                {isToday && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-px h-0.5 bg-brand-500"
                  />
                )}
              </th>
            )
          })}
        </tr>
      </thead>
      <tbody>
        {rows.map((period, row) => {
          const time = periods.find(({ number }) => number === period)
          const afterschool = blockOf(period)
          return [
            <tr key={period}>
              <th
                scope="row"
                className="h-[60px] border-b border-line p-0 pt-2 align-top font-mono font-normal md:h-[70px] md:pt-3"
              >
                <span className="block pl-1 text-[11px] leading-[1.3] text-fg-muted md:pl-0 md:text-[13px] md:font-medium md:text-fg">
                  {afterschool ? (
                    <span className="-ml-1 block font-sans text-[10px] md:ml-0 md:text-[13px]">
                      방과
                      <wbr />후{afterschool}
                    </span>
                  ) : (
                    <>
                      {period}
                      <span className={isGroup ? 'sr-only' : 'sr-only font-sans md:not-sr-only'}>
                        교시
                      </span>
                    </>
                  )}
                </span>
                {time && (
                  <span className="mt-0.5 hidden text-[11px] leading-[1.3] text-fg-muted md:block">
                    {time.start}
                  </span>
                )}
              </th>
              {columns.map(({ date, blocks, holiday }) => {
                if (holiday) {
                  if (row !== 0 && row !== splitAfter) return null
                  return (
                    <td
                      key={date}
                      rowSpan={row === 0 && splitAfter ? splitAfter : rows.length - row}
                      className={cn(
                        'border-b border-line bg-subtle px-1 pt-2 text-center align-top text-xs leading-[1.4] font-medium wrap-anywhere text-fg-secondary md:pt-3 md:text-sm',
                        isGroup ? 'border-l border-l-line/60 md:border-l-0' : 'md:border-l',
                      )}
                    >
                      {row === 0 ? holiday : <span className="sr-only">{holiday}</span>}
                    </td>
                  )
                }
                const block = blocks.find(({ start, end }) => start <= period && period <= end)
                const isToday = date === now.date
                if (!block)
                  return (
                    <td
                      key={date}
                      className={cn(
                        'border-b border-line p-0',
                        isGroup ? 'border-l border-l-line/60 md:border-l-0' : 'md:border-l',
                        !isGroup && isToday && 'bg-subtle',
                      )}
                    />
                  )
                if (block.start !== period) return null
                return (
                  <BlockCell
                    key={date}
                    block={block}
                    date={date}
                    isUnread={hasCell(block, date, unread)}
                    onSelect={onSelect}
                    target={target}
                    isToday={isToday}
                    isNow={
                      isToday &&
                      nowPeriod !== undefined &&
                      block.start <= nowPeriod &&
                      nowPeriod <= block.end
                    }
                  />
                )
              })}
            </tr>,
            isGroup && lunch?.after === period && (
              <tr key="lunch">
                <td
                  colSpan={days.length + 1}
                  className="h-[18px] border-b border-line p-0 text-xs text-fg-muted md:h-7 md:pl-[70px]"
                >
                  <span className="sr-only md:not-sr-only">
                    점심 {lunch.start} – {lunch.end}
                  </span>
                </td>
              </tr>
            ),
          ]
        })}
      </tbody>
    </table>
  )
}
