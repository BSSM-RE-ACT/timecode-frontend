import { blockOf, periodName } from '@timecode/api'
import { dayLabel } from '../ask'
import { cn } from '@timecode/ui'
import type { Lesson } from '../lesson-days'
import type { GridLesson } from '../timetable-grid'

const statusText = { normal: '', changed: '변경', cancelled: '휴강', event: '행사' }

type Item = Lesson & Partial<Pick<GridLesson, 'change'>>

/** 방과후 두 교시는 한 묶음이라 한 번만 보여 준다 */
function isRepeat(item: Item, lessons: Item[]) {
  const block = blockOf(item.period)
  return (
    block !== null &&
    lessons.some(
      (other) =>
        other.period < item.period &&
        blockOf(other.period) === block &&
        JSON.stringify({ ...other, period: 0 }) === JSON.stringify({ ...item, period: 0 }),
    )
  )
}

export function LessonList({
  days,
}: {
  days: { date: string; lessons: Item[]; holiday?: string }[]
}) {
  if (!days.some((day) => day.lessons.length)) {
    return (
      <p role="status" className="py-12 text-center text-sm text-fg-secondary">
        선택한 주에 등록된 수업이 없어요.
      </p>
    )
  }
  return (
    <div className="mt-5 border-t border-line">
      {days.map(({ date, lessons, holiday }) => (
        <section key={date} className="border-b border-line py-4 md:grid md:grid-cols-[8rem_1fr]">
          <h2 className="mb-2 text-sm font-semibold md:mt-3">
            <time dateTime={date}>{dayLabel(date)}</time>
          </h2>
          {lessons.length === 0 ? (
            <p className="text-sm text-fg-secondary md:py-3">{holiday ?? '수업 없음'}</p>
          ) : (
            <ul className="divide-y divide-line">
              {lessons
                .filter((item) => !isRepeat(item, lessons))
                .map((item, index) => {
                  const highlighted = item.change && item.status !== 'cancelled'
                  return (
                    <li
                      key={index}
                      className={cn(
                        '-mx-2 flex items-center gap-3 px-2 py-3 text-sm',
                        highlighted && 'bg-changed-bg',
                      )}
                    >
                      <span className="w-12 shrink-0 text-fg-secondary">
                        {periodName(item.period)}
                      </span>
                      <div className="min-w-0 flex-1 wrap-anywhere md:flex md:items-center md:justify-between md:gap-4">
                        <span className={cn('font-semibold', highlighted && 'text-changed-fg')}>
                          {item.subject || '과목 미등록'}
                          {item.change?.from && item.change.from !== item.subject && (
                            <s className="ml-2 text-[13px] font-normal">
                              <span className="sr-only">원래 </span>
                              {item.change.from}
                            </s>
                          )}
                        </span>
                        <p className="mt-1 text-[13px] text-fg-secondary md:mt-0">
                          {[item.group, item.room].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                      {item.status !== 'normal' && (
                        <span
                          className={
                            item.status === 'changed'
                              ? 'shrink-0 rounded bg-changed-bg px-2 py-1 text-xs text-changed-fg'
                              : 'shrink-0 text-xs text-fg-secondary'
                          }
                        >
                          {item.subject === '행사' ? '변경' : statusText[item.status]}
                        </span>
                      )}
                    </li>
                  )
                })}
            </ul>
          )}
        </section>
      ))}
    </div>
  )
}
