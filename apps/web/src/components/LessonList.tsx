import { dayLabel } from '../ask'
import type { LessonDay } from '../lesson-days'

const statusText = { normal: '', changed: '변경', cancelled: '휴강', event: '행사' }

export function LessonList({ days }: { days: LessonDay[] }) {
  if (!days.some((day) => day.lessons.length)) {
    return (
      <p role="status" className="py-12 text-center text-sm text-fg-secondary">
        선택한 주에 등록된 수업이 없어요.
      </p>
    )
  }
  return (
    <div className="mt-5 border-t border-line">
      {days.map(({ date, lessons }) => (
        <section key={date} className="border-b border-line py-4 md:grid md:grid-cols-[8rem_1fr]">
          <h2 className="mb-2 text-sm font-semibold md:mt-3">
            <time dateTime={date}>{dayLabel(date)}</time>
          </h2>
          {lessons.length === 0 ? (
            <p className="text-sm text-fg-secondary md:py-3">수업 없음</p>
          ) : (
            <ul className="divide-y divide-line">
              {lessons.map((item, index) => (
                <li key={index} className="flex items-center gap-3 py-3 text-sm">
                  <span className="w-12 shrink-0 text-fg-secondary">{item.period}교시</span>
                  <div className="min-w-0 flex-1 wrap-anywhere md:flex md:items-center md:justify-between md:gap-4">
                    <span className="font-semibold">{item.subject || '과목 미등록'}</span>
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
                      {statusText[item.status]}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  )
}
