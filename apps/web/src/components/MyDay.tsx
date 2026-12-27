import { cn } from '@timecode/ui'
import {
  currentPeriod,
  daySlots,
  isCancelled,
  joinNames,
  periodLabel,
  type Block,
  type GridDay,
  type Now,
  type Period,
} from '../timetable-grid'
import { shortDateLabel } from '../weekly-date'
import { StateMessage } from './StateMessage'

type Props = {
  day: GridDay
  periods: Period[]
  now: Now
  onSelect: (block: Block) => void
}

/** 모바일: 하루 수업과 공강 (Figma WEB/M 교사 내 수업) */
export function MyDay({ day, periods, now, onSelect }: Props) {
  if (day.lessons.length === 0)
    return (
      <StateMessage mark className="mt-4" title="수업이 없는 날이에요" description={day.holiday} />
    )

  const slots = daySlots(day.lessons)
  const busy = slots.filter((slot) => slot.lessons.length > 0 && !isCancelled(slot)).length
  const nowPeriod = day.date === now.date ? currentPeriod(periods, now.time)?.number : undefined

  return (
    <>
      <h2 className="py-3 text-lg leading-[1.4] font-bold">
        <span className="sr-only">{shortDateLabel(day.date)} </span>
        수업 {busy} · 공강 {slots.length - busy}
      </h2>
      <ul className="border-t border-line">
        {slots.map((slot) => {
          const isNow = nowPeriod !== undefined && slot.start <= nowPeriod && nowPeriod <= slot.end
          const start = periods.find(({ number }) => number === slot.start)?.start
          const cancelled = slot.lessons.length > 0 && isCancelled(slot)
          const changed = !cancelled && slot.lessons.some(({ change }) => change)
          return (
            <li
              key={slot.start}
              className={cn(
                'relative flex items-center gap-4 border-b border-line px-2',
                slot.lessons.length ? 'min-h-[60px] py-2' : 'min-h-11',
                cancelled ? 'bg-cancel-bg' : changed && 'bg-changed-bg',
              )}
            >
              <span className="w-12 shrink-0 text-sm leading-[1.4] text-fg-secondary">
                {periodLabel(slot)}
                {start && (
                  <span className="block font-mono text-[11px] text-fg-muted">{start}</span>
                )}
              </span>
              {slot.lessons.length === 0 ? (
                <span className="text-sm text-fg-muted">공강</span>
              ) : (
                <span
                  className={cn(
                    'min-w-0 flex-1 wrap-anywhere',
                    cancelled ? 'text-cancel-fg' : changed && 'text-changed-fg',
                  )}
                >
                  <span className="block text-sm leading-[1.5] font-medium">
                    {[joinNames(slot, 'group'), joinNames(slot, 'subject') || '과목 미등록'].join(
                      ' ',
                    )}
                  </span>
                  <span className="block text-xs leading-[1.4]">
                    {[joinNames(slot, 'room'), cancelled ? '휴강' : changed && '변경']
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
              )}
              {isNow && (
                <span className="ml-auto shrink-0 rounded bg-brand-500 px-1.5 py-px text-xs leading-[1.4] text-white">
                  지금
                </span>
              )}
              {slot.lessons.length > 0 && (
                <button
                  type="button"
                  aria-haspopup="dialog"
                  aria-label={`${periodLabel(slot)} 자세히`}
                  onClick={() => onSelect(slot)}
                  className="absolute inset-0 cursor-pointer hover:bg-fg/3 focus-visible:-outline-offset-2!"
                />
              )}
            </li>
          )
        })}
      </ul>
    </>
  )
}
