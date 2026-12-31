import { useMemo } from 'react'
import { Link } from 'react-router'
import { Page } from '../layout/Page'
import { dayName, mondayOf, nextSchoolDay, today } from '../schedule/dates'
import { useBoard } from '../schedule/queries'
import { findDay, indexBoard } from '../timetable/board'
import { LoadError } from '../timetable/States'
import { dayChanges } from './dayChanges'

const TASKS = [
  { to: '/changes', label: '수업 바꾸기', hint: '교체 · 휴강 · 교실 변경' },
  { to: '/changes/teacher', label: '선생님이 빠지는 날', hint: '대신할 선생님 찾기' },
  { to: '/timetable', label: '전체 시간표 보기', hint: '교사 · 학반 · 특별실 한 주 (3단 보기)' },
  { to: '/timetable/print', label: '인쇄', hint: '학반 · 교사 시간표' },
]
/** 이보다 많으면 나머지는 시간표 변경 화면에서 본다 */
const MAX_ROWS = 8

const longDate = (d: string) =>
  `${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일 ${dayName(d)}요일`

/** 로그인하면 처음 나오는 화면: 할 일 4개와 오늘 바뀐 수업 (TCF-71) */
export function HomePage() {
  const now = today()
  return (
    <div className="mx-auto max-w-[960px]">
      <Page title={longDate(now)}>
        <div className="grid gap-x-16 gap-y-10 pt-2 md:grid-cols-2">
          <section>
            <h2 className="pb-2.5 text-[15px] font-bold">무엇을 할까요?</h2>
            <ul className="border-t border-line-strong">
              {TASKS.map((t) => (
                <li key={t.to} className="border-b border-line">
                  <Link
                    to={t.to}
                    className="flex items-center justify-between gap-4 py-4 hover:bg-subtle"
                  >
                    <span className="flex flex-col gap-0.5">
                      <span className="text-[17px] font-medium">{t.label}</span>
                      <span className="text-[13px] text-fg-secondary">{t.hint}</span>
                    </span>
                    <span aria-hidden className="pr-1 text-lg text-fg-muted">
                      ›
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          {/* 주말에는 다음 월요일 것을 미리 보여 준다 */}
          <Changes date={nextSchoolDay(now)} isToday={nextSchoolDay(now) === now} />
        </div>
      </Page>
    </div>
  )
}

function Changes({ date, isToday }: { date: string; isToday: boolean }) {
  const query = useBoard(mondayOf(date))
  const board = query.data
  const day = board && findDay(board, date)
  const rows = useMemo(
    () => (board && day ? dayChanges(board, indexBoard(board), day) : []),
    [board, day],
  )
  const when = isToday ? '오늘' : longDate(date)
  const rest = rows.length - MAX_ROWS

  return (
    <section>
      <h2 className="pb-2.5 text-[15px] font-bold">
        {when} 바뀐 수업{rows.length > 0 && ` ${rows.length}건`}
      </h2>
      <div className="border-t border-line-strong">
        {query.isError ? (
          <LoadError error={query.error} onRetry={() => query.refetch()} />
        ) : !board ? (
          <div role="status" aria-label="불러오는 중" className="flex flex-col gap-3 py-4">
            {[0, 1].map((i) => (
              <div key={i} className="h-10 animate-pulse rounded-md bg-subtle" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <p className="py-4 text-sm text-fg-secondary">
            {day?.day_off ? '수업이 없는 날이에요.' : '바뀐 수업이 없어요.'}
          </p>
        ) : (
          <ul>
            {rows.slice(0, MAX_ROWS).map((r) => (
              <li key={r.key} className="flex gap-4 border-b border-line py-3.5">
                <span className="w-24 shrink-0 border-l-2 border-changed pl-3 text-[15px] leading-[1.4] break-keep">
                  {r.who}
                  <span className="block text-[13px] text-fg-secondary">{r.when}</span>
                </span>
                <span className="min-w-0 text-[15px] leading-[1.4] font-medium">
                  {r.now}
                  {r.before && (
                    <span className="block text-[13px] font-normal text-fg-secondary">
                      {r.before}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
        {rest > 0 && (
          <Link
            to={`/changes?date=${date}`}
            className="inline-block py-3.5 text-sm text-brand-500 hover:underline"
          >
            {rest}건 더 보기
          </Link>
        )}
      </div>
    </section>
  )
}
