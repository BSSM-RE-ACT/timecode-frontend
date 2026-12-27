import { useMemo } from 'react'
import { Button, cn } from '@timecode/ui'
import { TABS } from '../layout/nav'
import { Page } from '../layout/Page'
import { dayName } from '../schedule/dates'
import { useBoard } from '../schedule/queries'
import { useWeekHours } from './api'
import { hasLesson } from './board'
import { hoursCsv, summarizeHours, type HoursRow } from './hours'
import { LoadError, Skeleton } from './States'
import { TipLayer } from './TipLayer'
import { blockOf, type BoardRead, type HoursRead } from '@timecode/api'
import { useWeek } from './useWeek'
import { WeekNav } from './WeekNav'

/** 요일별 총시수와 교사별 주간 시수 (TCF-11) */
export function HoursPage() {
  const [week, setWeek] = useWeek()
  const days = useWeekHours(week)
  const subjects = useTeacherSubjects(useBoard(week).data)
  const failed = days.find((d) => d.isError)
  const loaded = days.flatMap((d) => (d.data ? [d.data] : []))
  const ready = loaded.length === days.length

  return (
    <Page
      title="시수 통계"
      description="교사별 주간 시수와 보강 — 보강을 공평하게 나누기 위한 화면"
      tabs={TABS.timetable}
      actions={
        <>
          <Button
            size="sm"
            variant="secondary"
            disabled={!ready}
            onClick={() => download(`시수_${week}.csv`, hoursCsv(summarizeHours(loaded).teachers))}
          >
            CSV
          </Button>
          <WeekNav week={week} onChange={setWeek} />
        </>
      }
    >
      {failed ? (
        <LoadError
          error={failed.error}
          onRetry={() => days.forEach((d) => d.isError && d.refetch())}
        />
      ) : ready ? (
        <Charts days={loaded} subjects={subjects} />
      ) : (
        <Skeleton />
      )}
      <TipLayer />
    </Page>
  )
}

function Charts({ days, subjects }: { days: HoursRead[]; subjects: Map<number, string> }) {
  const { byDay, teachers, average } = summarizeHours(days)
  const maxDay = Math.max(...byDay.map((d) => d.total), 1)
  const maxTeacher = Math.max(...teachers.map((t) => t.total), 1)

  return (
    <div className="grid gap-10 xl:grid-cols-[360px_1fr] xl:gap-12">
      <section className="flex flex-col gap-4">
        <SectionHead title="요일별 총시수" />
        <ol className="flex h-[280px] items-end justify-around border-b border-line-strong">
          {byDay.map((d) => (
            <li
              key={d.date}
              tabIndex={0}
              data-tip={`${dayName(d.date)}요일\n정규 ${d.regular}\n보강 ${d.substituted}`}
              className="flex h-full w-9 flex-col items-center justify-end gap-[2px]"
            >
              <span className="pb-1 font-mono text-[13px] text-fg-secondary">{d.total}</span>
              <span
                className="w-full shrink-0 rounded-t-[3px] bg-chart-substitute"
                style={{ height: `${(d.substituted / maxDay) * 85}%` }}
              />
              <span
                className={cn('w-full shrink-0 bg-chart', !d.substituted && 'rounded-t-[3px]')}
                style={{ height: `${(d.regular / maxDay) * 85}%` }}
              />
            </li>
          ))}
        </ol>
        <div className="flex justify-around text-[13px] text-fg-secondary" aria-hidden>
          {byDay.map((d) => (
            <span key={d.date} className="w-9 text-center">
              {dayName(d.date)}
            </span>
          ))}
        </div>
      </section>

      <section className="flex min-w-0 flex-col gap-4">
        <SectionHead title="교사별 주간 시수" note="적은 순" />
        {teachers.length === 0 ? (
          <p className="border-y border-line py-16 text-center text-sm text-fg-muted">
            이번 주에는 수업이 없어요.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-line-strong text-xs text-fg-muted">
                  <th className="w-[132px] py-2 text-left font-normal">교사</th>
                  <th aria-label="시수 막대" />
                  <th className="w-14 py-2 text-right font-normal">정규</th>
                  <th className="w-14 py-2 text-right font-normal">보강</th>
                  <th className="w-14 py-2 text-right font-normal">합계</th>
                  <th className="w-16 py-2 text-right font-normal">방과후</th>
                  <th className="w-20" aria-label="보강 후보" />
                </tr>
              </thead>
              <tbody>
                {teachers.map((t) => (
                  <tr key={t.id} className="border-b border-line">
                    <th
                      scope="row"
                      className="py-3 text-left font-normal whitespace-nowrap text-fg"
                    >
                      {t.name}
                      <span className="ml-1.5 text-xs text-fg-muted">{subjects.get(t.id)}</span>
                    </th>
                    <td className="py-3">
                      <Bar row={t} max={maxTeacher} average={average} />
                    </td>
                    <td className="text-right font-mono text-[13px] text-fg-secondary">
                      {t.regular}
                    </td>
                    <td className="text-right font-mono text-[13px] text-fg-secondary">
                      {t.substituted}
                    </td>
                    <td className="text-right font-mono text-[13px] font-medium text-fg">
                      {t.total}
                    </td>
                    <td className="text-right font-mono text-[13px] text-fg-secondary">
                      {t.afterschool}
                    </td>
                    <td className="text-right text-[13px] font-medium text-brand-500">
                      {!t.onlyAfterschool && t.total < average && '보강 후보'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-xs text-fg-muted">
          세로선 = 교사 평균 <span className="font-mono">{average.toFixed(1)}</span>. 평균보다 적은
          교사에게 ‘보강 후보’ 표시. 방과후 시수는 합계와 평균에 넣지 않아요.
        </p>
      </section>
    </div>
  )
}

function Bar({ row, max, average }: { row: HoursRow; max: number; average: number }) {
  const width = (n: number) => `${(n / max) * 100}%`
  const on = row.substitutedOn.map((d) => `${dayName(d.date)} ${d.count}`).join(', ')
  return (
    <div
      data-tip={`${row.name}\n정규 ${row.regular}\n보강 ${row.substituted}${on && ` (${on})`}`}
      className="relative flex h-4 gap-[2px]"
    >
      <span
        className={cn('bg-chart', !row.substituted && 'rounded-r-[3px]')}
        style={{ width: width(row.regular) }}
      />
      <span
        className="rounded-r-[3px] bg-chart-substitute"
        style={{ width: width(row.substituted) }}
      />
      <span
        aria-hidden
        className="absolute -inset-y-0.5 w-px bg-fg-secondary"
        style={{ left: width(average) }}
      />
    </div>
  )
}

function SectionHead({ title, note }: { title: string; note?: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <h2 className="text-[17px] leading-[1.4] font-bold tracking-[-0.01em] text-fg">
        {title}
        {note && <span className="ml-2.5 text-xs font-normal text-fg-muted">{note}</span>}
      </h2>
      <p className="flex gap-4 text-xs text-fg-secondary">
        <span className="flex items-center gap-1.5">
          <i className="size-2.5 rounded-[2px] bg-chart" />
          정규 수업
        </span>
        <span className="flex items-center gap-1.5">
          <i className="size-2.5 rounded-[2px] bg-chart-substitute" />
          보강
        </span>
      </p>
    </div>
  )
}

/** 시수 API에는 과목이 없어서, 그 주에 가장 많이 가르친 과목을 보여 준다 */
function useTeacherSubjects(board: BoardRead | undefined) {
  return useMemo(() => {
    const counts = new Map<number, Map<number, number>>()
    for (const day of board?.days ?? [])
      for (const c of day.cells) {
        if (!hasLesson(c) || c.subject_id === null || blockOf(c.period_number)) continue
        for (const id of c.teacher_ids) {
          const m = counts.get(id) ?? new Map<number, number>()
          m.set(c.subject_id, (m.get(c.subject_id) ?? 0) + 1)
          counts.set(id, m)
        }
      }
    const names = new Map(board?.subjects.map((s) => [s.id, s.name]))
    return new Map(
      [...counts].map(([id, m]) => {
        const top = [...m].sort((a, b) => b[1] - a[1])[0]!
        return [id, names.get(top[0]) ?? '']
      }),
    )
  }, [board])
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}
