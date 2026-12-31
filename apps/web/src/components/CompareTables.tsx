import { blockOf, periodName } from '@timecode/api'
import { useState } from 'react'
import { cn } from '@timecode/ui'
import type { CompareDay, CompareSlot } from '../compare'
import type { GridLesson, Period } from '../timetable-grid'
import { weekdayLabel } from '../weekly-date'

export type CompareKind = 'groups' | 'teachers'
type Names = { a: string; b: string }

const freeText = { groups: '둘 다 비어요', teachers: '둘 다 수업 없음' }

function DayHead({ day, today }: { day: CompareDay; today: string }) {
  const { date, holiday } = day
  return (
    <time
      dateTime={date}
      aria-current={date === today ? 'date' : undefined}
      className={cn('text-[13px] font-medium', date === today && 'text-brand-500')}
    >
      {weekdayLabel(date)}{' '}
      <span className={cn('font-mono text-[11px] font-normal', date !== today && 'text-fg-muted')}>
        {Number(date.slice(8))}
      </span>
      {date === today && <span className="sr-only"> 오늘</span>}
      {holiday && (
        <span className="ml-1.5 text-xs font-normal wrap-anywhere text-fg-secondary">
          {holiday}
        </span>
      )}
    </time>
  )
}

/** 비교 화면의 칸 (Figma CompareCell) */
function CompareCell({
  lessons,
  kind,
  same = false,
  hover = false,
}: {
  lessons: GridLesson[]
  kind: CompareKind
  same?: boolean
  hover?: boolean
}) {
  if (lessons.length === 0)
    return (
      <div
        className={cn(
          'h-full min-h-[52px] rounded-cell md:min-h-[58px]',
          hover && 'outline-2 -outline-offset-2 outline-brand-500',
          kind === 'groups' && 'border border-dashed border-line',
        )}
      >
        <span className="sr-only">수업 없음</span>
      </div>
    )

  const cancelled = lessons.every(({ status }) => status === 'cancelled')
  const changed = !cancelled && lessons.some(({ change }) => change)
  return (
    <div
      className={cn(
        'flex h-full min-h-[52px] flex-col justify-center gap-1.5 rounded-cell border px-2 py-1.5 text-left leading-[1.3] md:min-h-[58px]',
        cancelled ? 'bg-cancel-bg' : changed ? 'bg-changed-bg' : 'bg-subtle',
        same ? 'border-brand-500' : changed ? 'border-changed' : 'border-transparent',
        hover && 'outline-2 -outline-offset-2 outline-brand-500',
      )}
    >
      {lessons.map((lesson, index) => (
        <div key={index}>
          <p
            className={cn(
              'text-sm font-bold wrap-anywhere',
              cancelled ? 'text-cancel-fg' : changed && 'text-changed-fg',
            )}
          >
            {lesson.status === 'cancelled' ? '휴강' : lesson.subject || '과목 미등록'}
          </p>
          <p
            className={cn(
              'text-[11px] wrap-anywhere',
              changed ? 'text-changed-fg' : 'text-fg-secondary',
            )}
          >
            {[
              kind === 'groups' ? lesson.teacher : lesson.group,
              lesson.change && lesson.status !== 'cancelled' && '변경',
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
      ))}
      {same && <span className="sr-only">같은 수업</span>}
    </div>
  )
}

function FreeCell({ children }: { children: string }) {
  return (
    <div className="flex h-full min-h-[52px] items-center justify-center rounded-cell bg-brand-50 px-1 text-center text-xs text-brand-600">
      {children}
    </div>
  )
}

/** 좁은 칸의 교시. 방과후는 '방1', '방2' */
function PeriodNumber({ period }: { period: number }) {
  const block = blockOf(period)
  return (
    <>
      <span aria-hidden="true" className="whitespace-nowrap">
        {block ? `방${block}` : period}
      </span>
      <span className="sr-only">{periodName(period)}</span>
    </>
  )
}

/** 모바일: 하루씩 나란히 */
export function CompareDayTable({
  day,
  kind,
  names,
}: {
  day: CompareDay
  kind: CompareKind
  names: Names
}) {
  return (
    <table className="w-full table-fixed border-separate border-spacing-x-0.5 border-spacing-y-1.5">
      <caption className="sr-only">
        {weekdayLabel(day.date)}요일 {names.a}, {names.b} 시간표 비교
      </caption>
      <colgroup>
        <col className="w-9" />
      </colgroup>
      <thead>
        <tr className="text-left text-xs leading-[1.4] text-fg-muted">
          <th scope="col" className="font-normal">
            <span className="sr-only">교시</span>
          </th>
          <th scope="col" className="pl-[9px] font-normal wrap-anywhere">
            {names.a}
          </th>
          <th scope="col" className="pl-[9px] font-normal wrap-anywhere">
            {names.b}
          </th>
        </tr>
      </thead>
      <tbody>
        {day.slots.map(({ period, a, b, same, free }) => (
          <tr key={period} className="h-[52px]">
            <th scope="row" className="font-mono text-[13px] font-medium text-fg-secondary">
              <PeriodNumber period={period} />
            </th>
            {free ? (
              <td colSpan={2} className="h-[inherit] p-0">
                <FreeCell>{freeText[kind]}</FreeCell>
              </td>
            ) : (
              [a, b].map((lessons, index) => (
                <td key={index} className="h-[inherit] p-0">
                  <CompareCell lessons={lessons} kind={kind} same={same} />
                </td>
              ))
            )}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** PC, 학급: 표 두 개를 나란히. 한쪽 칸에 마우스를 올리면 다른 표의 같은 시간도 표시한다 */
export function CompareGroupTables({
  days,
  names,
  labels,
  today,
}: {
  days: CompareDay[]
  names: Names
  labels: Names
  today: string
}) {
  const [hover, setHover] = useState('')
  const rows = Array.from({ length: Math.max(...days.map(({ slots }) => slots.length)) })

  return (
    <div className="grid grid-cols-2 gap-12" onMouseLeave={() => setHover('')}>
      {(['a', 'b'] as const).map((side) => (
        <div key={side}>
          <h2 className="flex items-baseline gap-2 pb-1.5">
            <span className="text-xs text-fg-muted">{labels[side]}</span>
            <span className="text-[17px] leading-[1.4] font-bold tracking-[-0.01em]">
              {names[side]}
            </span>
          </h2>
          <table className="w-full table-fixed border-separate border-spacing-1">
            <caption className="sr-only">{names[side]} 시간표</caption>
            <colgroup>
              <col className="w-8" />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">
                  <span className="sr-only">교시</span>
                </th>
                {days.map((day) => (
                  <th key={day.date} scope="col" className="h-8 p-0 pl-[9px] text-left">
                    <DayHead day={day} today={today} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((_, index) => (
                <tr key={index} className="h-[58px]">
                  <th
                    scope="row"
                    className="text-left font-mono text-[13px] font-medium text-fg-muted"
                  >
                    <PeriodNumber period={index + 1} />
                  </th>
                  {days.map(({ date, off, slots }) => {
                    const slot = slots[index]
                    if (!slot) return <td key={date} />
                    const key = `${date}:${index}`
                    return (
                      <td key={date} className="h-[inherit] p-0" onMouseEnter={() => setHover(key)}>
                        <GroupSlot slot={slot} side={side} off={off} hover={hover === key} />
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  )
}

function GroupSlot({
  slot,
  side,
  off,
  hover,
}: {
  slot: CompareSlot
  side: 'a' | 'b'
  off: boolean
  hover: boolean
}) {
  if (slot.free && !off && slot[side].length === 0) return <FreeCell>{freeText.groups}</FreeCell>
  return <CompareCell lessons={slot[side]} kind="groups" same={slot.same} hover={hover} />
}

/** PC, 선생님: 요일마다 두 사람을 붙여 놓은 표 하나 */
export function CompareTeacherTable({
  days,
  names,
  periods,
  today,
}: {
  days: CompareDay[]
  names: Names
  periods: Period[]
  today: string
}) {
  const rows = Array.from({ length: Math.max(...days.map(({ slots }) => slots.length)) })
  return (
    <table className="w-full table-fixed border-separate border-spacing-x-0.5 border-spacing-y-1 text-left">
      <caption className="sr-only">
        {names.a}, {names.b} 시간표 비교
      </caption>
      <colgroup>
        <col className="w-16" />
      </colgroup>
      <thead>
        <tr>
          <th rowSpan={2} scope="col">
            <span className="sr-only">교시</span>
          </th>
          {days.map((day) => (
            <th key={day.date} colSpan={2} scope="colgroup" className="pl-[9px]">
              <DayHead day={day} today={today} />
            </th>
          ))}
        </tr>
        <tr className="text-xs text-fg-muted">
          {days.flatMap(({ date }) =>
            (['a', 'b'] as const).map((side) => (
              <th
                key={date + side}
                scope="col"
                className="border-b border-line pb-1.5 pl-[9px] font-normal wrap-anywhere"
              >
                {names[side]}
              </th>
            )),
          )}
        </tr>
      </thead>
      <tbody>
        {rows.map((_, index) => {
          const period = periods.find(({ number }) => number === index + 1)
          return (
            <tr key={index} className="h-[58px]">
              <th scope="row" className="align-top text-[13px] leading-[1.4] font-medium">
                {periodName(index + 1)}
                {period && (
                  <span className="block font-mono text-[11px] font-normal text-fg-muted">
                    {period.start}
                  </span>
                )}
              </th>
              {days.map(({ date, off, slots }) => {
                const slot = slots[index]
                if (!slot) return <td key={date} colSpan={2} />
                if (slot.free && !off)
                  return (
                    <td key={date} colSpan={2} className="h-[inherit] p-0">
                      <FreeCell>{freeText.teachers}</FreeCell>
                    </td>
                  )
                return [slot.a, slot.b].map((lessons, side) => (
                  <td key={`${date}${side}`} className="h-[inherit] p-0">
                    <CompareCell lessons={lessons} kind="teachers" />
                  </td>
                ))
              })}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
